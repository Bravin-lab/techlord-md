// ─── index.js — TECHLORDS Bot Entry Point ────────────────────────────────────
import 'dotenv/config';
import {
    default as makeWASocket,
    useMultiFileAuthState,
    fetchLatestBaileysVersion,
    DisconnectReason,
    makeCacheableSignalKeyStore,
    Browsers,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import { Boom } from '@hapi/boom';
import fs from 'fs';
import qrcode from 'qrcode-terminal';

import config from './config.js';
import connectDB from './lib/db.js';
import { handleMessage } from './handler/index.js';
import { getSettings } from './models/Settings.js';
import { getGroup } from './models/Group.js';
import { cacheMessage, getCachedMessage, removeCachedMessage } from './lib/cache.js';
import { handleStatusAutoView } from './lib/statusAutoview.js';
import { initReminderCron } from './commands/utility/reminder.js';

const AUTH_DIR = './auth_info';
if (!fs.existsSync(AUTH_DIR)) fs.mkdirSync(AUTH_DIR);

const ASSETS_DIR = './assets';
if (!fs.existsSync(ASSETS_DIR)) fs.mkdirSync(ASSETS_DIR);

const logger = pino({ level: 'silent' });

const usePairingCode = String(process.env.USE_PAIRING_CODE || 'false').toLowerCase() === 'true';
const pairingNumber = (process.env.PAIRING_NUMBER || '').replace(/[^0-9]/g, '');

// ─── Catch Unhandled Exceptions (prevent Baileys crash) ───────────────────
process.on('uncaughtException', (err) => {
    console.log(`[TECHLORDS] Uncaught Exception: ${err.message}`);
});
process.on('unhandledRejection', (err) => {
    console.log(`[TECHLORDS] Unhandled Rejection: ${err.message}`);
});

// ── Start Bot Function ───────────────────────────────────────────────────────
async function startBot() {
    await connectDB(); // Connect to MongoDB

    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    const { version, isLatest } = await fetchLatestBaileysVersion();
    console.log(`📡 [TECHLORDS] Using Baileys v${version.join('.')} (Latest: ${isLatest})`);

    const sock = makeWASocket({
        version,
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, logger),
        },
        printQRInTerminal: true,
        logger,
        browser: Browsers.macOS('Desktop'),
    });

    let presenceSyncTimer = null;

    const syncPresenceFromSettings = async () => {
        try {
            const settings = await getSettings();
            const presence = settings.alwaysOnline ? 'available' : 'unavailable';
            await sock.sendPresenceUpdate(presence);
        } catch (err) {
            console.error('[PRESENCE SYNC ERROR]', err?.message || err);
        }
    };

    initReminderCron(sock); // Start the reminder scheduler

    sock.ev.on('creds.update', saveCreds);

    // Optional login via pairing code instead of QR.
    if (usePairingCode && !state.creds.registered) {
        if (!pairingNumber) {
            console.log('[TECHLORDS] ⚠️ Pairing mode enabled but PAIRING_NUMBER is missing. Falling back to QR.');
        } else {
            setTimeout(async () => {
                try {
                    const code = await sock.requestPairingCode(pairingNumber);
                    console.log(`\n[TECHLORDS] 🔐 Pairing code: ${code}`);
                    console.log('[TECHLORDS] Open WhatsApp > Linked devices > Link with phone number, then enter this code.\n');
                } catch (err) {
                    console.error('[TECHLORDS] ❌ Failed to generate pairing code:', err?.message || err);
                    console.log('[TECHLORDS] Falling back to QR login...');
                }
            }, 1500);
        }
    }

    // ── Connection Status ───────────────────────────────────────────────────
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) qrcode.generate(qr, { small: true });

        if (connection === 'close') {
            const statusCode = lastDisconnect?.error instanceof Boom ? lastDisconnect.error.output?.statusCode : undefined;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

            if (presenceSyncTimer) {
                clearInterval(presenceSyncTimer);
                presenceSyncTimer = null;
            }

            console.log(`[TECHLORDS] ❌ Connection closed (Code: ${statusCode}). Reconnecting: ${shouldReconnect}`);

            sock.ev.removeAllListeners();
            if (shouldReconnect) {
                setTimeout(startBot, 3000);
            } else {
                console.log('❌ [TECHLORDS] Logged out. Delete AUTH_DIR and restart.');
                process.exit(1);
            }
        } else if (connection === 'open') {
            console.log(`\n✅ [TECHLORDS] Bot is online! | DB Connected: YES\n` +
                `   Creator : ${config.creator}\n` +
                `   Version : v${config.botVersion}\n` +
                `   Prefix  : ${config.prefix}\n`);

            await syncPresenceFromSettings();

            if (presenceSyncTimer) clearInterval(presenceSyncTimer);
            // Keep presence state fresh (WhatsApp can reset it over time).
            presenceSyncTimer = setInterval(syncPresenceFromSettings, 60_000);
        }
    });

    // ── 1. Message Upserts (Normal Commands, Auto-View, Chatbot) ───────────
    sock.ev.on('messages.upsert', async (upsert) => {
        const { messages, type } = upsert;
        if (!messages || messages.length === 0) return;

        // Cache for anti-delete
        for (const msg of messages) {
            cacheMessage(msg);
        }

        // Process commands only for notify
        if (type === 'notify') {
            await handleMessage(sock, messages[0]);
        }

        // Silent auto-view for statuses (no reactions sent).
        await handleStatusAutoView(sock, messages);

    });

    // ── 2. Message Deletions (Anti-Delete) ──────────────────────────────────
    sock.ev.on('messages.update', async (update) => {
        for (const { key, update: msgUpdate } of update) {
            const protocolMsg = msgUpdate?.message?.protocolMessage;
            const protocolType = protocolMsg?.type;
            const hasStub = typeof msgUpdate.messageStubType === 'number';

            // Revoke can arrive as null message, message stub, or protocolMessage REVOKE.
            const isRevoke = (msgUpdate.message === null) ||
                (hasStub && msgUpdate.messageStubType >= 20 && msgUpdate.messageStubType <= 29) ||
                protocolType === 0;

            if (isRevoke) {
                const jid = protocolMsg?.key?.remoteJid || key.remoteJid;
                const isGroup = jid.endsWith('@g.us');

                console.log(`[ANTIDELETE DEBUG] Delete event detected in ${isGroup ? 'group' : 'DM'}: ${jid}`);

                let isEnabled = false;
                try {
                    if (isGroup) {
                        const groupData = await getGroup(jid);
                        isEnabled = groupData?.antidelete;
                        console.log(`[ANTIDELETE DEBUG] Group antidelete setting: ${isEnabled}`);
                    } else {
                        const settings = await getSettings();
                        isEnabled = settings?.antidelete;
                        console.log(`[ANTIDELETE DEBUG] Global antidelete setting: ${isEnabled}`);
                    }
                } catch (e) {
                    console.error(`[ANTIDELETE DEBUG] Error checking settings: ${e?.message || e}`);
                    isEnabled = false;
                }

                if (!isEnabled) {
                    console.log(`[ANTIDELETE DEBUG] Antidelete disabled, skipping restore`);
                    continue;
                }

                const targetId = protocolMsg?.key?.id || key.id;
                const fallbackJid = key.remoteJid;

                console.log(`[ANTIDELETE DEBUG] Looking for cached message. targetId=${targetId}, jid=${jid}, fallbackJid=${fallbackJid}`);

                let cached = getCachedMessage(jid, targetId);
                if (!cached) {
                    console.log(`[ANTIDELETE DEBUG] Not found in primary jid, trying fallback...`);
                }
                // Some providers emit revoke events with remoteJid on wrapper key instead.
                if (!cached && fallbackJid && fallbackJid !== jid) {
                    cached = getCachedMessage(fallbackJid, targetId);
                    if (cached) console.log(`[ANTIDELETE DEBUG] ✅ Found in fallback jid`);
                }

                if (!cached) {
                    console.log(`[ANTIDELETE DEBUG] Message not in cache, cannot restore`);
                    continue;
                }

                console.log(`[ANTIDELETE DEBUG] ✅ Found cached message, restoring...`);

                // Extracts deterministic sender from cache
                const sender = cached.key.participant || cached.key.remoteJid;

                await sock.sendMessage(jid, {
                    text: `⚠️ *DELETED MESSAGE DETECTED* ⚠️\n\n👤 *User:* @${sender.split('@')[0]}\n🕒 *Status:* Restored by TECHLORDS\n\n_Restoring content below..._`,
                    mentions: [sender]
                });

                await sock.sendMessage(jid, { forward: cached });
                removeCachedMessage(jid, targetId);
                if (fallbackJid && fallbackJid !== jid) {
                    removeCachedMessage(fallbackJid, targetId);
                }
            }
        }
    });

    // ── 3. Group Participants (Welcome/Goodbye) ─────────────────────────────
    sock.ev.on('group-participants.update', async (update) => {
        const { id: jid, participants, action } = update;
        try {
            const groupData = await getGroup(jid);
            if (!groupData) return;

            for (const p of participants) {
                if (action === 'add' && groupData.welcome) {
                    const text = groupData.welcomeMsg || `👋 Welcome to the group @${p.split('@')[0]}!`;
                    await sock.sendMessage(jid, { text, mentions: [p] });
                } else if (action === 'remove' && groupData.goodbye) {
                    const text = groupData.goodbyeMsg || `👋 Goodbye @${p.split('@')[0]}, we hardly knew ye.`;
                    await sock.sendMessage(jid, { text, mentions: [p] });
                }
            }
        } catch (err) {
            console.error('[GROUP ERROR]', err);
        }
    });
}

startBot().catch(console.error);
