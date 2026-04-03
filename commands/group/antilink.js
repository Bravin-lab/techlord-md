// ─── commands/group/antilink.js ───────────────────────────────────────────────
import { getGroup } from '../../models/Group.js';
import { isGroupAdmin, isBotAdmin } from '../../lib/security.js';

export async function checkLink(sock, message) {
    const jid = message.key.remoteJid;
    if (!jid.endsWith('@g.us')) return;

    const groupData = await getGroup(jid);
    if (!groupData.antilink) return;

    const senderId = message.key.participant;
    const metadata = await sock.groupMetadata(jid);

    // Admins are exempt
    if (isGroupAdmin(metadata, senderId)) return;

    const text = message.message?.conversation || message.message?.extendedTextMessage?.text || '';

    // Basic URL regex (matches http/https)
    const hasLink = /(https?:\/\/[^\s]+)/g.test(text) || /(chat\.whatsapp\.com\/[a-zA-Z0-9]+)/g.test(text);

    if (hasLink) {
        // 1. Delete message
        const botId = sock.user.id.split(':')[0] + '@s.whatsapp.net';
        if (isBotAdmin(metadata, botId)) {
            await sock.sendMessage(jid, { delete: message.key });

            // 2. Warn/Kick logic
            // In a full implementation, this integrates with warn.js
            await sock.sendMessage(jid, {
                text: `⚠️ @${senderId.split('@')[0]} links are not allowed in this group.`,
                mentions: [senderId]
            });
        }
    }
}
