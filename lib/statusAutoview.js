// ─── lib/statusAutoview.js — Silent WhatsApp Status Viewer ─────────────────
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SETTINGS_FILE = path.join(__dirname, 'status-settings.json');

function ensureSettingsFile() {
    if (!fs.existsSync(SETTINGS_FILE)) {
        fs.writeFileSync(SETTINGS_FILE, JSON.stringify({ autoView: true, mode: 'silent', reactEmoji: '👀' }, null, 2));
    }
}

export function loadStatusSettings() {
    try {
        ensureSettingsFile();
        const raw = fs.readFileSync(SETTINGS_FILE, 'utf8');
        const parsed = JSON.parse(raw);
        return {
            autoView: Boolean(parsed?.autoView),
            mode: parsed?.mode === 'react' ? 'react' : 'silent',
            reactEmoji: String(parsed?.reactEmoji || '👀').trim() || '👀',
        };
    } catch (err) {
        console.error('[STATUS SETTINGS] Failed to read settings, using defaults:', err?.message || err);
        return { autoView: true, mode: 'silent', reactEmoji: '👀' };
    }
}

export function saveStatusSettings(settings) {
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings, null, 2));
}

export function setAutoView(state) {
    const settings = loadStatusSettings();
    settings.autoView = Boolean(state);
    saveStatusSettings(settings);
    return settings.autoView;
}

export function setAutoViewMode(mode) {
    const settings = loadStatusSettings();
    settings.mode = mode === 'react' ? 'react' : 'silent';
    saveStatusSettings(settings);
    return settings.mode;
}

export function setAutoViewEmoji(emoji) {
    const settings = loadStatusSettings();
    settings.reactEmoji = String(emoji || '').trim() || '👀';
    saveStatusSettings(settings);
    return settings.reactEmoji;
}

export function randomDelay(min = 4000, max = 12000) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

export async function handleStatusAutoView(sock, messages = []) {
    const settings = loadStatusSettings();
    if (!settings.autoView) return;

    for (const msg of messages) {
        const jid = msg?.key?.remoteJid;
        if (jid !== 'status@broadcast') continue;
        if (msg?.key?.fromMe) continue;

        const participant = msg?.key?.participant || msg?.participant;
        if (!participant) continue;

        const statusKey = {
            remoteJid: 'status@broadcast',
            id: msg?.key?.id,
            participant,
        };

        if (!statusKey.id) continue;

        const delay = randomDelay();
        console.log(`⏳ [STATUS] Waiting ${delay}ms before viewing status from ${participant}`);
        await new Promise((resolve) => setTimeout(resolve, delay));

        const markSilent = async () => {
            try {
                await sock.readMessages([statusKey]);
                console.log(`✅ [STATUS] Silently viewed status from: ${participant}`);
                return;
            } catch (_) {
                // fallback below
            }

            try {
                if (typeof sock.sendReceipt === 'function') {
                    await sock.sendReceipt('status@broadcast', participant, [statusKey.id], 'read');
                    console.log(`✅ [STATUS] Silently viewed via receipt from: ${participant}`);
                }
            } catch (fallbackErr) {
                console.error('[STATUS] Failed to view silently:', fallbackErr?.message || fallbackErr);
            }
        };

        if (settings.mode === 'react') {
            try {
                await sock.sendMessage('status@broadcast', {
                    react: {
                        text: settings.reactEmoji,
                        key: statusKey,
                    },
                }, {
                    statusJidList: [participant],
                });
                console.log(`✅ [STATUS] Viewed with reaction (${settings.reactEmoji}) from: ${participant}`);
                continue;
            } catch (err) {
                console.error('[STATUS] React mode failed, falling back to silent:', err?.message || err);
            }
        }

        await markSilent();
    }
}
