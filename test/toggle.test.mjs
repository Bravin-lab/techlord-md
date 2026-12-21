import test from 'node:test';
import assert from 'node:assert/strict';
process.env.OWNER_NUMBER = '254701912357';
const { default: Settings } = await import('../models/Settings.js');
const { default: Group } = await import('../models/Group.js');
const { default: toggleFeature } = await import('../commands/group/toggle.js');

const state = { antidelete: false, antideleteDest: 'chat', saves: 0, async save() { this.saves++; } };
Settings.findOne = async () => state;
Group.findOneAndUpdate = async () => ({ antidelete: true, async save() {} });

const mkSock = () => { const sent = []; return { sent, sendMessage: async (j, c) => sent.push(c.text), groupMetadata: async () => ({ participants: [] }) }; };
const msg = (jid, who) => ({ key: { remoteJid: jid, participant: jid.endsWith('@g.us') ? who : undefined } });
const OWNER = '254701912357@s.whatsapp.net', RANDOM = '254700000001@s.whatsapp.net';

test('owner can send restored messages privately (.antidelete owner)', async () => {
    const s = mkSock();
    await toggleFeature(s, msg(OWNER, OWNER), ['owner'], 'antidelete');
    assert.equal(state.antideleteDest, 'owner');
    assert.match(s.sent[0], /privately to the owner/);
});

test('non-owner cannot change the destination', async () => {
    const s = mkSock();
    await toggleFeature(s, msg('120363@g.us', RANDOM), ['chat'], 'antidelete');
    assert.equal(state.antideleteDest, 'owner');
    assert.match(s.sent[0], /Only the bot owner/);
});

test('.antidelete chat switches back', async () => {
    const s = mkSock();
    await toggleFeature(s, msg(OWNER, OWNER), ['chat'], 'antidelete');
    assert.equal(state.antideleteDest, 'chat');
});

test('.antidelete status reports global + group + destination', async () => {
    const s = mkSock();
    await toggleFeature(s, msg('120363@g.us', RANDOM), ['status'], 'antidelete');
    assert.match(s.sent[0], /Private chats \(global\): \*OFF\*/);
    assert.match(s.sent[0], /This group: \*ON\*/);
    assert.match(s.sent[0], /same chat/);
});

test('usage text lists the new options, other features unchanged', async () => {
    const a = mkSock(); await toggleFeature(a, msg(OWNER, OWNER), [], 'antidelete');
    assert.match(a.sent[0], /antidelete owner/);
    const b = mkSock(); await toggleFeature(b, msg(OWNER, OWNER), [], 'antilink');
    assert.doesNotMatch(b.sent[0], /owner/);
});

test('.antidelete on in a private chat is still owner-only', async () => {
    const s = mkSock();
    await toggleFeature(s, msg(RANDOM, RANDOM), ['on'], 'antidelete');
    assert.match(s.sent[0], /Only the bot owner/);
});
