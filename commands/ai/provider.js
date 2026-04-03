// ─── commands/ai/provider.js ──────────────────────────────────────────────────
import Settings, { getSettings } from '../../models/Settings.js';
import { isOwner } from '../../lib/security.js';
import config from '../../config.js';

export async function aiProviderCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant || jid;

    if (!isOwner(senderId)) {
        return sock.sendMessage(jid, { text: '❌ Only the bot owner can change the AI provider.' });
    }

    const choice = args[0]?.toLowerCase();
    if (choice !== 'gemini' && choice !== 'openai') {
        return sock.sendMessage(jid, { text: `⚠️ Usage: *${config.prefix}aiprovider gemini|openai*` });
    }

    const settings = await getSettings();
    settings.aiProvider = choice;
    await settings.save();

    await sock.sendMessage(jid, { text: `✅ AI provider switched to *${choice.toUpperCase()}*.` });
}

/** Command to set API keys dynamically */
export async function setApiCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant || jid;

    if (!isOwner(senderId)) {
        return sock.sendMessage(jid, { text: '❌ Only the bot owner can update API keys.' });
    }

    let type = args[0]?.toLowerCase();
    let key = args[1];

    if (type && !key) {
        if (type.startsWith('gemini')) {
            key = type.replace('gemini', '');
            type = 'gemini';
        } else if (type.startsWith('openai')) {
            key = type.replace('openai', '');
            type = 'openai';
        }
    }

    if (!type || !key || (type !== 'gemini' && type !== 'openai') || key.length < 5) {
        return sock.sendMessage(jid, {
            text: `⚠️ Usage: *${config.prefix}setapi gemini|openai <YOUR_KEY>*\n\n_Example: .setapi gemini AIzaSyB..._`
        });
    }

    const cleanKey = key.trim();

    // Forced direct update with high-certainty logging
    const updateObj = {};
    updateObj[type === 'gemini' ? 'geminiApi' : 'openaiApi'] = cleanKey;

    try {
        const updated = await Settings.findOneAndUpdate(
            { _id: 'global' },
            { $set: updateObj },
            { upsert: true, new: true, setDefaultsOnInsert: true, lean: false }
        );

        console.log(`[DB UPDATE SUCCESS] Set ${type} key (${cleanKey.length} chars). Result:`, !!updated?.[type === 'gemini' ? 'geminiApi' : 'openaiApi']);

        if (!updated) throw new Error('Database update returned null result.');

        // Delete original message for security
        try {
            if (jid.endsWith('@g.us')) {
                await sock.sendMessage(jid, { delete: message.key });
            }
        } catch { }

        await sock.sendMessage(jid, {
            text: `✅ *${type.toUpperCase()}* API key has been updated successfully!\n\n` +
                `*Length:* ${cleanKey.length} chars\n` +
                `*Status:* Persisted to Database 🛡️\n\n` +
                `_Try .ai hi now._`
        });

    } catch (err) {
        console.error('[DB UPDATE ERROR]', err);
        await sock.sendMessage(jid, { text: `❌ Database error: ${err.message}` });
    }
}

export default { aiProviderCommand, setApiCommand };
