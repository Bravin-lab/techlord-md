import test from 'node:test';
import assert from 'node:assert/strict';
import { handleRevokeUpdates } from '../lib/antidelete.js';

const GROUP = '120363000000@g.us';
const AUTHOR = '254711111111@s.whatsapp.net';
const ADMIN = '254722222222@s.whatsapp.net';
const OWNER = '254701912357';

const cachedMsg = (over = {}) => ({ key: { remoteJid: GROUP, id: 'DEL1', participant: AUTHOR, fromMe: false }, message: { conversation: 'secret' }, ...over });
const revoke = (by = AUTHOR, jid = GROUP, id = 'DEL1') => [{
    key: { remoteJid: jid, id, participant: by, fromMe: false },
    update: { message: null, messageStubType: 1, key: { remoteJid: jid, id: 'REVOKE_MSG', participant: by } },
}];

function setup({ groupOn = true, globalOn = false, dest = 'chat', cached = cachedMsg(), forwardFails = false } = {}) {
    const sent = []; const removed = []; let lookups = 0;
    const sock = { sendMessage: async (jid, content) => { if (forwardFails && content.forward) throw new Error('media gone'); sent.push({ jid, content }); } };
    const deps = {
        getGroup: async () => ({ antidelete: groupOn }),
        getSettings: async () => ({ antidelete: globalOn, antideleteDest: dest }),
        getCachedMessage: async () => { lookups++; return cached; },
        removeCachedMessage: async (j, i) => removed.push([j, i]),
        getMetadata: async () => ({ subject: 'My Group' }),
        config: { ownerNumber: `${OWNER},254799999999`, botName: 'TECHLORDS' },
    };
    return { sock, deps, sent, removed, lookups: () => lookups };
}

test('group: restores a message the author deleted (notice + content, same chat)', async () => {
    const t = setup();
    await handleRevokeUpdates(t.sock, revoke(AUTHOR), t.deps);
    assert.equal(t.sent.length, 2);
    assert.ok(t.sent.every((s) => s.jid === GROUP));
    assert.match(t.sent[0].content.text, /Sent by:\* @254711111111/);
    assert.doesNotMatch(t.sent[0].content.text, /Deleted by/);
    assert.equal(t.sent[1].content.forward.message.conversation, 'secret');
    assert.deepEqual(t.removed[0], [GROUP, 'DEL1']);
});

test('group: names the admin when someone else deleted the message', async () => {
    const t = setup();
    await handleRevokeUpdates(t.sock, revoke(ADMIN), t.deps);
    assert.match(t.sent[0].content.text, /Deleted by:\* @254722222222/);
    assert.deepEqual(t.sent[0].content.mentions, [AUTHOR, ADMIN]);
});

test('group: does nothing when anti-delete is off (and ignores the global switch)', async () => {
    const t = setup({ groupOn: false, globalOn: true });
    await handleRevokeUpdates(t.sock, revoke(), t.deps);
    assert.equal(t.sent.length, 0);
});

test('private chat: uses the global switch', async () => {
    const dm = '254733333333@s.whatsapp.net';
    const cached = { key: { remoteJid: dm, id: 'DEL1', fromMe: false }, message: { conversation: 'dm secret' } };
    const on = setup({ globalOn: true, groupOn: false, cached });
    await handleRevokeUpdates(on.sock, revoke(dm, dm), on.deps);
    assert.equal(on.sent.length, 2);
    const off = setup({ globalOn: false, groupOn: true, cached });
    await handleRevokeUpdates(off.sock, revoke(dm, dm), off.deps);
    assert.equal(off.sent.length, 0);
});

test('group events (stub types 20-29) are NOT treated as deletions', async () => {
    const t = setup();
    for (const stub of [20, 21, 22, 24, 27, 28, 29]) {
        await handleRevokeUpdates(t.sock, [{ key: { remoteJid: GROUP, id: 'DEL1' }, update: { messageStubType: stub } }], t.deps);
    }
    assert.equal(t.sent.length, 0);
    assert.equal(t.lookups(), 0, 'should not even look in the cache');
});

test('ordinary updates (delivery/read status) are ignored', async () => {
    const t = setup();
    await handleRevokeUpdates(t.sock, [{ key: { remoteJid: GROUP, id: 'DEL1' }, update: { status: 3 } }], t.deps);
    assert.equal(t.sent.length, 0);
});

test('destination "owner": private copy to the first owner only, with the group name', async () => {
    const t = setup({ dest: 'owner' });
    await handleRevokeUpdates(t.sock, revoke(ADMIN), t.deps);
    assert.equal(t.sent.length, 2);
    assert.ok(t.sent.every((s) => s.jid === `${OWNER}@s.whatsapp.net`), 'must not post in the group');
    assert.match(t.sent[0].content.text, /Group: My Group/);
    assert.match(t.sent[0].content.text, /Deleted by/);
});

test('skips messages from the bot account itself', async () => {
    const t = setup({ cached: cachedMsg({ key: { remoteJid: GROUP, id: 'DEL1', fromMe: true } }) });
    await handleRevokeUpdates(t.sock, revoke(), t.deps);
    assert.equal(t.sent.length, 0);
});

test('cache miss: nothing is sent and nothing crashes', async () => {
    const t = setup({ cached: null });
    await handleRevokeUpdates(t.sock, revoke(), t.deps);
    assert.equal(t.sent.length, 0);
});

test('media that cannot be forwarded: falls back to a text note, still cleans the cache', async () => {
    const t = setup({ forwardFails: true });
    await handleRevokeUpdates(t.sock, revoke(), t.deps);
    assert.equal(t.sent.length, 2);
    assert.match(t.sent[1].content.text, /no longer available/);
    assert.equal(t.removed.length, 1);
});

test('status@broadcast deletions are ignored', async () => {
    const t = setup();
    await handleRevokeUpdates(t.sock, revoke(AUTHOR, 'status@broadcast'), t.deps);
    assert.equal(t.sent.length, 0);
});

test('a failure in one update does not stop the rest of the batch', async () => {
    const t = setup();
    let first = true;
    const realGet = t.deps.getCachedMessage;
    t.deps.getCachedMessage = async (...a) => { if (first) { first = false; throw new Error('boom'); } return realGet(...a); };
    await handleRevokeUpdates(t.sock, [...revoke(AUTHOR, GROUP, 'A'), ...revoke(AUTHOR, GROUP, 'B')], t.deps);
    assert.equal(t.sent.length, 2, 'second update should still be restored');
});
