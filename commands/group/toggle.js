// ─── commands/group/toggle.js ─────────────────────────────────────────────────
import { getGroup } from '../../models/Group.js';
import { getSettings } from '../../models/Settings.js';
import { isGroupAdmin, isOwner } from '../../lib/security.js';
import config from '../../config.js';

/**
 * Intelligent Toggle Controller
 * Switches between local Group features and Global Owner settings.
 */
export default async function toggleFeature(sock, message, args, featureName) {
    const jid = message.key.remoteJid;
    const isGroup = jid.endsWith('@g.us');
    const senderId = message.key.participant || jid;

    const action = args[0]?.toLowerCase();
    if (action !== 'on' && action !== 'off') {
        return sock.sendMessage(jid, {
            text: `⚠️ Usage: *${config.prefix}${featureName} on* OR *${config.prefix}${featureName} off*`
        });
    }

    const value = (action === 'on');

    // ── 1. Global / Owner-Only Features ──────────────────────────────────────
    const globalFeatures = ['chatbot'];
    const isGlobalOnly = globalFeatures.includes(featureName);
    const isHybrid = (featureName === 'antidelete');

    if (isGlobalOnly || (isHybrid && !isGroup)) {
        if (!isOwner(senderId)) {
            return sock.sendMessage(jid, { text: '❌ Only the bot owner can toggle this global feature.' });
        }

        const settings = await getSettings();
        settings[featureName] = value;
        await settings.save();

        return sock.sendMessage(jid, {
            text: `⚙️ *GLOBAL SYSTEM:* \` ${featureName} \` is now *${action.toUpperCase()}*.`
        });
    }

    // ── 2. Group-Specific Features ───────────────────────────────────────────
    if (!isGroup) {
        return sock.sendMessage(jid, { text: '❌ This command is only for group management.' });
    }

    const metadata = await sock.groupMetadata(jid);
    if (!isGroupAdmin(metadata, senderId) && !isOwner(senderId)) {
        return sock.sendMessage(jid, { text: `❌ Only admins can toggle ${featureName}.` });
    }

    const groupData = await getGroup(jid);
    groupData[featureName] = value;
    await groupData.save();

    await sock.sendMessage(jid, {
        text: `✅ *GROUP SECURITY:* \` ${featureName.toUpperCase()} \` is now *${action.toUpperCase()}*.`
    });
}
