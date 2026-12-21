import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferJSON } from '@whiskeysockets/baileys';
import CachedMessage, { CACHE_TTL_SECONDS } from '../models/CachedMessage.js';
import { cacheMessage, getCachedMessage, removeCachedMessage, flushPending, isCacheable, cacheStats } from '../lib/cache.js';

// ---- stub the MongoDB layer ----
const db = new Map();
const calls = { bulk: [], deleted: [] };
CachedMessage.bulkWrite = async (ops) => {
    calls.bulk.push(ops);
    for (const { updateOne: u } of ops) db.set(`${u.filter.jid}|${u.filter.msgId}`, u.update.$setOnInsert);
};
CachedMessage.findOne = (q) => ({ lean: async () => db.get(`${q.jid}|${q.msgId}`) || null });
CachedMessage.deleteOne = async (q) => { calls.deleted.push(q); db.delete(`${q.jid}|${q.msgId}`); };

const text = (jid, id, body = 'hi') => ({ key: { remoteJid: jid, id, participant: 'a@s.whatsapp.net' }, message: { conversation: body } });

test('isCacheable: keeps real content, skips protocol/reaction/status', () => {
    assert.equal(isCacheable(text('g@g.us', '1')), true);
    assert.equal(isCacheable({ key: { remoteJid: 'g@g.us', id: '2' }, message: { protocolMessage: {} } }), false);
    assert.equal(isCacheable({ key: { remoteJid: 'g@g.us', id: '3' }, message: { reactionMessage: {} } }), false);
    assert.equal(isCacheable({ key: { remoteJid: 'status@broadcast', id: '4' }, message: { conversation: 'x' } }), false);
    assert.equal(isCacheable({ key: { remoteJid: 'g@g.us', id: '5' } }), false);
});

test('TTL index of 24h exists on createdAt', () => {
    const ttl = CachedMessage.schema.indexes().find(([f]) => f.createdAt === 1);
    assert.ok(ttl, 'createdAt index missing');
    assert.equal(ttl[1].expireAfterSeconds, CACHE_TTL_SECONDS);
    assert.equal(CACHE_TTL_SECONDS, 86400);
});

test('buffered messages are written to MongoDB and Buffers survive the round trip', async () => {
    const m = { key: { remoteJid: 'g@g.us', id: 'IMG1', participant: 'a@s.whatsapp.net' },
        message: { imageMessage: { mediaKey: new Uint8Array([9, 8, 7]), jpegThumbnail: Buffer.from([1, 2, 3]), caption: 'pic' } } };
    cacheMessage(m);
    await flushPending();
    assert.ok(db.has('g@g.us|IMG1'), 'not persisted');
    const revived = JSON.parse(db.get('g@g.us|IMG1').data, BufferJSON.reviver);
    assert.deepEqual([...revived.message.imageMessage.jpegThumbnail], [1, 2, 3]);
    assert.deepEqual([...revived.message.imageMessage.mediaKey], [9, 8, 7]);
    assert.equal(revived.message.imageMessage.caption, 'pic');
});

test('after a "restart" (empty memory) the message is recovered from MongoDB', async () => {
    const doc = { jid: 'g@g.us', msgId: 'OLD1', data: JSON.stringify(text('g@g.us', 'OLD1', 'from before restart'), BufferJSON.replacer) };
    db.set('g@g.us|OLD1', doc);
    const got = await getCachedMessage('g@g.us', 'OLD1');
    assert.equal(got.message.conversation, 'from before restart');
});

test('still retrievable while only in the write buffer', async () => {
    cacheMessage(text('g@g.us', 'FRESH', 'just sent'));
    assert.equal((await getCachedMessage('g@g.us', 'FRESH')).message.conversation, 'just sent');
});

test('removeCachedMessage clears memory, buffer and MongoDB', async () => {
    cacheMessage(text('g@g.us', 'RM1'));
    await flushPending();
    await removeCachedMessage('g@g.us', 'RM1');
    assert.deepEqual(calls.deleted.at(-1), { jid: 'g@g.us', msgId: 'RM1' });
    assert.equal(await getCachedMessage('g@g.us', 'RM1'), null);
});

test('memory stays bounded: per-chat and global caps', async () => {
    for (let c = 0; c < 40; c++) for (let i = 0; i < 100; i++) cacheMessage(text(`c${c}@g.us`, `m${c}_${i}`));
    for (let i = 0; i < 500; i++) cacheMessage(text('big@g.us', `b${i}`));
    const s = cacheStats();
    assert.ok(s.memoryMessages <= 3000, `memory ${s.memoryMessages} > 3000`);
    assert.ok(s.pendingWrites <= 2000, `pending ${s.pendingWrites} > 2000`);
    // oldest of the busy chat was evicted from RAM (but is still recoverable from the DB layer)
    await flushPending();
    assert.ok((await getCachedMessage('big@g.us', 'b0')) !== null);
});

test('MongoDB errors never throw out of the cache', async () => {
    const orig = CachedMessage.findOne;
    CachedMessage.findOne = () => ({ lean: async () => { throw new Error('db down'); } });
    assert.equal(await getCachedMessage('x@g.us', 'nope'), null);
    CachedMessage.findOne = orig;
});
