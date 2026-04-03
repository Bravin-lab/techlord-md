// ─── commands/system/presence.js ─────────────────────────────────────────────
import { getSettings } from '../../models/Settings.js';
import { isOwner } from '../../lib/security.js';
import config from '../../config.js';

/**
 * .alwaysonline on|off
 * on  -> bot advertises available presence periodically
 * off -> bot advertises unavailable presence periodically
 */
export default async function alwaysOnlineCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant || jid;

    if (!isOwner(senderId)) {
        return sock.sendMessage(jid, { text: '❌ Only the bot owner can change online presence mode.' });
    }

    const action = args[0]?.toLowerCase();
    if (action !== 'on' && action !== 'off') {
        const settings = await getSettings();
        const state = settings.alwaysOnline ? 'ON' : 'OFF';
        return sock.sendMessage(jid, {
            text: `⚠️ Usage: *${config.prefix}alwaysonline on* OR *${config.prefix}alwaysonline off*\n\nCurrent: *${state}*`
        });
    }

    const settings = await getSettings();
    settings.alwaysOnline = (action === 'on');
    await settings.save();

    try {
        await sock.sendPresenceUpdate(settings.alwaysOnline ? 'available' : 'unavailable');
    } catch (err) {
        console.error('[PRESENCE TOGGLE ERROR]', err?.message || err);
    }

    return sock.sendMessage(jid, {
        text: `✅ Always-online mode is now *${action.toUpperCase()}*.\n` +
            `${settings.alwaysOnline ? 'Bot will stay visible as online.' : 'Bot will stay hidden (offline presence).'}`
    });
}
