// ─── models/Settings.js ───────────────────────────────────────────────────────
import mongoose from 'mongoose';

const settingsSchema = new mongoose.Schema({
    _id: { type: String, default: 'global' },
    mode: { type: String, enum: ['public', 'private'], default: 'public' },
    aiProvider: { type: String, enum: ['gemini', 'openai'], default: 'gemini' },
    alwaysOnline: { type: Boolean, default: false },
    reactEmoji: { type: String, default: '❤️' },
    chatbot: { type: Boolean, default: false },
    antidelete: { type: Boolean, default: false },
    antideleteDest: { type: String, enum: ['chat', 'owner'], default: 'chat' },
    geminiApi: { type: String, default: '' },
    openaiApi: { type: String, default: '' },
}, { strict: false });

const Settings = mongoose.models.Settings || mongoose.model('Settings', settingsSchema);

/** Get (or create) the single global settings document */
export async function getSettings() {
    let settings = await Settings.findOne({ _id: 'global' });
    if (!settings) {
        settings = await Settings.create({ _id: 'global' });
    }
    return settings;
}

export default Settings;
