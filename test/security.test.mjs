import test from 'node:test';
import assert from 'node:assert/strict';
process.env.OWNER_NUMBER = '254701912357, 254799999999';
const sec = await import('../lib/security.js');
const { isOwner, registerSelf, learnOwnerAlias, normalizeId } = sec;

const OWNER_PN = '254701912357@s.whatsapp.net';
const MY_LID = '98765432101234@lid';

test('normalizeId strips device suffix and server part', () => {
    assert.equal(normalizeId('254701912357:12@s.whatsapp.net'), '254701912357');
    assert.equal(normalizeId('98765432101234:5@lid'), '98765432101234');
    assert.equal(normalizeId(undefined), '');
});

test('owner recognised by phone JID, with or without device suffix, and multiple owners', () => {
    assert.equal(isOwner(OWNER_PN), true);
    assert.equal(isOwner('254701912357:12@s.whatsapp.net'), true);   // old code returned false here
    assert.equal(isOwner('254799999999@s.whatsapp.net'), true);
});

test('REPRODUCES THE BUG: an unknown LID is not the owner (before registration)', () => {
    assert.equal(isOwner(MY_LID), false);
});

test('after the bot registers its own account, its phone AND LID count as owner (message-yourself chat)', () => {
    registerSelf({ id: '254701912357:7@s.whatsapp.net', lid: '98765432101234:7@lid' });
    assert.equal(isOwner(MY_LID), true);
    assert.equal(isOwner('254701912357@s.whatsapp.net'), true);
});

test('strangers are never owners, including other LIDs and near-miss numbers', () => {
    assert.equal(isOwner('254711111111@s.whatsapp.net'), false);
    assert.equal(isOwner('11111111111111@lid'), false);
    assert.equal(isOwner('2547019123570@s.whatsapp.net'), false);
    assert.equal(isOwner(undefined), false);
    assert.equal(isOwner(''), false);
});

test('learns the owner\'s LID from a DM that carries the owner\'s phone number', () => {
    const lid = '55555555555555@lid';
    assert.equal(isOwner(lid), false);
    learnOwnerAlias({ user: null }, { key: { remoteJid: lid, senderPn: OWNER_PN } });
    assert.equal(isOwner(lid), true);
});

test('learns the owner\'s LID inside a group (participant + participantPn)', () => {
    const lid = '66666666666666@lid';
    learnOwnerAlias({}, { key: { remoteJid: '1203@g.us', participant: lid, participantPn: OWNER_PN } });
    assert.equal(isOwner(lid), true);
});

test('a stranger\'s LID with THEIR phone number is not promoted', () => {
    const lid = '77777777777777@lid';
    learnOwnerAlias({}, { key: { remoteJid: lid, senderPn: '254722222222@s.whatsapp.net' } });
    assert.equal(isOwner(lid), false);
});

test('a non-LID jid claiming an owner phone in senderPn is ignored (only @lid ids are aliased)', () => {
    const jid = '254733333333@s.whatsapp.net';
    learnOwnerAlias({}, { key: { remoteJid: jid, senderPn: OWNER_PN } });
    assert.equal(isOwner(jid), false);
});

test('malformed messages never throw', () => {
    assert.doesNotThrow(() => learnOwnerAlias(undefined, undefined));
    assert.doesNotThrow(() => learnOwnerAlias({}, {}));
    assert.doesNotThrow(() => learnOwnerAlias({ user: {} }, { key: {} }));
});

test('end to end: the exact command from your screenshot now works for the owner', async () => {
    const { default: Settings } = await import('../models/Settings.js');
    const { default: toggleFeature } = await import('../commands/group/toggle.js');
    const state = { antidelete: false, antideleteDest: 'chat', async save() {} };
    Settings.findOne = async () => state;
    const sent = [];
    const sock = { sendMessage: async (j, c) => sent.push(c.text) };
    // "Message yourself" chat where WhatsApp used the bot account's LID as the chat id
    await toggleFeature(sock, { key: { remoteJid: MY_LID } }, ['on'], 'antidelete');
    assert.equal(state.antidelete, true);
    assert.match(sent[0], /GLOBAL SYSTEM.*ON/);
    // and a stranger in a private chat is still refused
    await toggleFeature(sock, { key: { remoteJid: '11111111111111@lid' } }, ['off'], 'antidelete');
    assert.equal(state.antidelete, true);
    assert.match(sent[1], /Only the bot owner/);
});
