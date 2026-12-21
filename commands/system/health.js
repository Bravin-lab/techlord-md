// ─── commands/system/health.js ────────────────────────────────────────────────
import config from '../../config.js';
import { isOwner } from '../../lib/security.js';

export async function pingCommand(sock, message) {
    const start = Date.now();
    const jid = message.key.remoteJid;
    await sock.sendMessage(jid, { text: '🏓 Pinging...' });
    const latency = Date.now() - start;
    await sock.sendMessage(jid, { text: `📍 Latency: *${latency}ms*` });
}

export async function aliveCommand(sock, message) {
    const jid = message.key.remoteJid;
    await sock.sendMessage(jid, {
        image: { url: config.startImagePath },
        caption: `🌟 *${config.botName}* is Active and Running!\n\n` +
            `👤 *Creator:* ${config.creator}\n` +
            `📦 *Version:* ${config.botVersion}\n` +
            `🔒 *Mode:* ${config.defaultMode}\n\n` +
            `_Type ${config.prefix}menu to see all commands._`
    });
}

export async function ownerCommand(sock, message) {
    const jid = message.key.remoteJid;
    await sock.sendMessage(jid, {
        text: `👑 *Bot Owner Info*\n\n` +
            `The bot is controlled by: *${config.creator}*\n` +
            `Owner Number: ${config.ownerNumber}`
    });
}

export async function helpCommand(sock, message) {
    const jid = message.key.remoteJid;
    await sock.sendMessage(jid, { text: `❓ Need help? Type *${config.prefix}menu* to see all available commands.` });
}

export async function myIdCommand(sock, message) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant || jid;
    const isBotOwner = isOwner(senderId);

    await sock.sendMessage(jid, {
        text: `👤 *Your ID Info*\n\n` +
            `*JID:* \`${senderId}\`\n` +
            `*Normalized:* \`${senderId.split('@')[0].split(':')[0].replace(/[^0-9]/g, '')}\`\n` +
            (message.key.senderPn || message.key.participantPn ? `*Phone:* \`${message.key.senderPn || message.key.participantPn}\`\n` : '') +
            `*Role:* ${isBotOwner ? '👑 Owner' : '👥 User'}\n\n` +
            `_If you are not recognized as owner, add the Normalized ID to your .env OWNER_NUMBER._`
    });
}

export default { pingCommand, aliveCommand, ownerCommand, helpCommand, myIdCommand };
