// ─── commands/group/warn.js ───────────────────────────────────────────────────
import { getGroup } from '../../models/Group.js';
import { getWarning } from '../../models/Warning.js';
import { isGroupAdmin } from '../../lib/security.js';
import { getMetadata } from '../../lib/cache.js';

function getTarget(message) {
    return message.message?.extendedTextMessage?.contextInfo?.mentionedJid?.[0] ||
        message.message?.extendedTextMessage?.contextInfo?.participant;
}

export async function warnCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant;

    const metadata = await getMetadata(sock, jid);
    if (!metadata) return;
    if (!isGroupAdmin(metadata, senderId)) {
        return sock.sendMessage(jid, { text: '❌ Only admins can warn users.' });
    }

    const target = getTarget(message);
    if (!target) return sock.sendMessage(jid, { text: '❌ Tag or reply to a user to warn them.' });

    const reason = args.join(' ') || 'No reason provided';
    const groupData = await getGroup(jid);
    const warnData = await getWarning(jid, target);

    warnData.count += 1;
    warnData.history.push({ reason, timestamp: new Date() });
    await warnData.save();

    const remains = groupData.warnThreshold - warnData.count;

    if (remains <= 0) {
        // Auto-kick action
        await sock.sendMessage(jid, {
            text: `⛔ @${target.split('@')[0]} reached the warn limit (${groupData.warnThreshold}) and will be removed.`,
            mentions: [target]
        });
        // Check if bot is admin first before kicking
        const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
        const isBotAdmin = metadata.participants.find(p => p.id === botId)?.admin;
        if (isBotAdmin) {
            await sock.groupParticipantsUpdate(jid, [target], 'remove');
        }
        // Reset after kick
        warnData.count = 0;
        warnData.history = [];
        await warnData.save();
    } else {
        await sock.sendMessage(jid, {
            text: `⚠️ *WARNING ISSUED*\n👤 User: @${target.split('@')[0]}\n📝 Reason: ${reason}\n📊 Warnings: ${warnData.count}/${groupData.warnThreshold}\n❗ ${remains} more warnings until kick!`,
            mentions: [target]
        });
    }
}

export async function resetWarnCommand(sock, message) {
    const jid = message.key.remoteJid;
    const target = getTarget(message);

    if (!target) return sock.sendMessage(jid, { text: '❌ Tag or reply to a user.' });

    const warnData = await getWarning(jid, target);
    warnData.count = 0;
    warnData.history = [];
    await warnData.save();

    await sock.sendMessage(jid, {
        text: `✅ Warnings reset for @${target.split('@')[0]}.`,
        mentions: [target]
    });
}

export default { warnCommand, resetWarnCommand };
