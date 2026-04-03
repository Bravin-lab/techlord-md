// ─── commands/group/admin.js ──────────────────────────────────────────────────
import { isGroupAdmin, isBotAdmin } from '../../lib/security.js';
import { getMetadata } from '../../lib/cache.js';

/** Ensure bot and sender have admin rights */
async function checkPermissions(sock, jid, senderId) {
    const metadata = await getMetadata(sock, jid);
    if (!metadata) return { ok: false };
    const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';

    if (!isGroupAdmin(metadata, senderId)) {
        await sock.sendMessage(jid, { text: '❌ Only group admins can use this command.' });
        return { ok: false };
    }
    if (!isBotAdmin(metadata, botId)) {
        await sock.sendMessage(jid, { text: '⚠️ I need to be an admin to do that!' });
        return { ok: false };
    }
    return { ok: true, metadata };
}

/** Get target JID from mention or reply */
function getTarget(message) {
    const mentioned = message.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0];
    const replied = message.message?.extendedTextMessage?.contextInfo?.participant;
    return mentioned || replied;
}

export async function kickCommand(sock, message) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant;

    const { ok } = await checkPermissions(sock, jid, senderId);
    if (!ok) return;

    const target = getTarget(message);
    if (!target) return sock.sendMessage(jid, { text: '❌ Tag or reply to someone to kick them.' });

    await sock.groupParticipantsUpdate(jid, [target], 'remove');
    await sock.sendMessage(jid, { text: `👢 User @${target.split('@')[0]} was kicked.`, mentions: [target] });
}

export async function promoteCommand(sock, message) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant;

    const { ok } = await checkPermissions(sock, jid, senderId);
    if (!ok) return;

    const target = getTarget(message);
    if (!target) return sock.sendMessage(jid, { text: '❌ Tag or reply to someone to promote them.' });

    await sock.groupParticipantsUpdate(jid, [target], 'promote');
    await sock.sendMessage(jid, { text: `🔼 @${target.split('@')[0]} is now an admin!`, mentions: [target] });
}

export async function demoteCommand(sock, message) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant;

    const { ok } = await checkPermissions(sock, jid, senderId);
    if (!ok) return;

    const target = getTarget(message);
    if (!target) return sock.sendMessage(jid, { text: '❌ Tag or reply to an admin to demote them.' });

    await sock.groupParticipantsUpdate(jid, [target], 'demote');
    await sock.sendMessage(jid, { text: `🔽 @${target.split('@')[0]} is no longer an admin.`, mentions: [target] });
}

export async function tagallCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant;

    const { ok, metadata } = await checkPermissions(sock, jid, senderId);
    if (!ok) return;

    const customText = args.join(' ') || 'Attention everyone!';
    const participants = metadata.participants.map(p => p.id);

    let text = `📢 *TAG ALL*\n\n📝 *Message:* ${customText}\n\n`;
    for (const p of participants) {
        text += `👉 @${p.split('@')[0]}\n`;
    }

    await sock.sendMessage(jid, { text, mentions: participants });
}

export async function muteCommand(sock, message) {
    const jid = message.key.remoteJid;
    const { ok } = await checkPermissions(sock, jid, message.key.participant);
    if (!ok) return;

    await sock.groupSettingUpdate(jid, 'announcement');
    await sock.sendMessage(jid, { text: '🔇 Group is now locked. Only admins can send messages.' });
}

export async function unmuteCommand(sock, message) {
    const jid = message.key.remoteJid;
    const { ok } = await checkPermissions(sock, jid, message.key.participant);
    if (!ok) return;

    await sock.groupSettingUpdate(jid, 'not_announcement');
    await sock.sendMessage(jid, { text: '🔊 Group is unlocked. Everyone can send messages again.' });
}

export default { kickCommand, promoteCommand, demoteCommand, tagallCommand, muteCommand, unmuteCommand };
