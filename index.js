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
import { cacheMessage, flushPending } from './lib/cache.js';
import { handleRevokeUpdates } from './lib/antidelete.js';
import { handleStatusAutoView } from './lib/statusAutoview.js';
import { registerSelf, learnOwnerAlias } from './lib/security.js';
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

// Save buffered cache entries before the process stops (systemctl restart / Ctrl+C)
for (const sig of ['SIGTERM', 'SIGINT']) {
    process.on(sig, async () => {
        await flushPending();
        process.exit(0);
    });
}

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
    if (usePairingCode && !state.creds.registered && !state.creds.me) {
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

            registerSelf(sock.user); // the bot account itself counts as the owner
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
            learnOwnerAlias(sock, msg); // map the owner's LID <-> phone number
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
        await handleRevokeUpdates(sock, update);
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
