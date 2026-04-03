// ─── commands/group/antispam.js ───────────────────────────────────────────────
import { getGroup } from '../../models/Group.js';
import { isGroupAdmin, isBotAdmin } from '../../lib/security.js';

const userMsgCounts = new Map();

export async function checkSpam(sock, message) {
    const jid = message.key.remoteJid;
    if (!jid.endsWith('@g.us')) return;

    const groupData = await getGroup(jid);
    if (!groupData.antispam) return;

    const senderId = message.key.participant;
    const metadata = await sock.groupMetadata(jid);

    if (isGroupAdmin(metadata, senderId)) return;

    const now = Date.now();
    const entry = userMsgCounts.get(senderId) || { count: 0, firstMsgTime: now };

    if (now - entry.firstMsgTime < 5000) {
        entry.count += 1;
        if (entry.count > 5) {
            const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
            if (isBotAdmin(metadata, botId)) {
                await sock.groupParticipantsUpdate(jid, [senderId], 'remove');
                await sock.sendMessage(jid, { text: `⛔ @${senderId.split('@')[0]} was removed for spamming.`, mentions: [senderId] });
            }
            userMsgCounts.delete(senderId);
            return true; // Indicates spam detected
        }
    } else {
        entry.count = 1;
        entry.firstMsgTime = now;
    }

    userMsgCounts.set(senderId, entry);
    return false;
}
