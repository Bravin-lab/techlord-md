// ─── commands/system/mode.js ──────────────────────────────────────────────────
import { getSettings } from '../../models/Settings.js';
import { isOwner } from '../../lib/security.js';
import config from '../../config.js';

/**
 * .mode public | private
 */
export default async function modeCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant || jid;

    if (!isOwner(senderId)) {
        return sock.sendMessage(jid, { text: '❌ Only the bot owner can change the mode.' });
    }

    const newMode = args[0]?.toLowerCase();
    if (newMode !== 'public' && newMode !== 'private') {
        return sock.sendMessage(jid, {
            text: `⚠️ Usage: *${config.prefix}mode public* OR *${config.prefix}mode private*`,
        });
    }

    const settings = await getSettings();
    settings.mode = newMode;
    await settings.save();

    await sock.sendMessage(jid, { text: `✅ Bot mode successfully changed to *${newMode.toUpperCase()}*.` });
}
