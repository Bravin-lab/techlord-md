// ─── lib/cache.js — Message Cache (memory + MongoDB) ─────────────────────────
// Used by anti-delete. Two layers:
//   1. A small, bounded in-memory cache for fast lookups.
//   2. A MongoDB copy (24h TTL) so messages survive restarts and deploys.
import { BufferJSON } from '@whiskeysockets/baileys';
import CachedMessage from '../models/CachedMessage.js';

const MAX_PER_CHAT = 200;          // messages kept in RAM per chat
const MAX_TOTAL = 3000;            // hard cap on messages kept in RAM overall
const TTL_MS = 24 * 60 * 60 * 1000;
const FLUSH_EVERY_MS = 3000;       // how often pending messages are written to MongoDB
const SWEEP_EVERY_MS = 10 * 60 * 1000;
const FLUSH_THRESHOLD = 300;       // flush early during bursts instead of waiting for the timer
const MAX_PENDING = 2000;          // absolute safety cap on the write buffer

/** @type {Map<string, Map<string, { msg: object, ts: number }>>} */
const store = new Map();
let totalCount = 0;

/** @type {Map<string, { jid: string, msgId: string, data: string }>} */
const pending = new Map();

/** @type {Map<string, { data: object, ts: number }>} */
const metadataStore = new Map();

// Content types that are never worth restoring
const IGNORED_KEYS = new Set([
    'protocolMessage', 'senderKeyDistributionMessage', 'messageContextInfo', 'reactionMessage',
]);

/** True if the message has real, restorable content. */
export function isCacheable(message) {
    const jid = message?.key?.remoteJid;
    if (!jid || !message.key.id || jid === 'status@broadcast' || !message.message) return false;
    return Object.keys(message.message).some((k) => !IGNORED_KEYS.has(k));
}

// ── Memory layer ─────────────────────────────────────────────────────────────
function memSet(jid, id, msg) {
    let chat = store.get(jid);
    if (chat) {
        store.delete(jid); // re-insert below so recently active chats sit at the end (LRU)
    } else {
        chat = new Map();
    }
    store.set(jid, chat);

    if (!chat.has(id)) totalCount++;
    chat.set(id, { msg, ts: Date.now() });

    while (chat.size > MAX_PER_CHAT) {
        chat.delete(chat.keys().next().value);
        totalCount--;
    }
    // Global cap: evict from the least recently active chat
    while (totalCount > MAX_TOTAL) {
        const [oldJid, oldChat] = store.entries().next().value;
        const oldestId = oldChat.keys().next().value;
        if (oldestId === undefined) { store.delete(oldJid); continue; }
        oldChat.delete(oldestId);
        totalCount--;
        if (oldChat.size === 0) store.delete(oldJid);
    }
}

function memGet(jid, id) {
    const entry = store.get(jid)?.get(id);
    if (!entry) return null;
    if (Date.now() - entry.ts > TTL_MS) { memDelete(jid, id); return null; }
    return entry.msg;
}

function memDelete(jid, id) {
    const chat = store.get(jid);
    if (chat?.delete(id)) {
        totalCount--;
        if (chat.size === 0) store.delete(jid);
    }
}

/** Remove expired entries and empty chats (runs every 10 minutes). */
export function sweepMemory() {
    const now = Date.now();
    for (const [jid, chat] of store) {
        for (const [id, entry] of chat) {
            if (now - entry.ts > TTL_MS) { chat.delete(id); totalCount--; }
        }
        if (chat.size === 0) store.delete(jid);
    }
    for (const [jid, entry] of metadataStore) {
        if (now - entry.ts > 300000) metadataStore.delete(jid);
    }
}

// ── MongoDB layer ────────────────────────────────────────────────────────────
/** Write buffered messages to MongoDB. Safe to call at any time. */
export async function flushPending() {
    if (pending.size === 0) return;
    const batch = [...pending.values()];
    pending.clear();
    try {
        await CachedMessage.bulkWrite(
            batch.map((d) => ({
                updateOne: {
                    filter: { jid: d.jid, msgId: d.msgId },
                    update: { $setOnInsert: { data: d.data, createdAt: new Date() } }, // jid/msgId come from the filter
                    upsert: true,
                },
            })),
            { ordered: false },
        );
    } catch (err) {
        console.error('[CACHE] MongoDB flush failed:', err?.message || err);
    }
}

// ── Public API ───────────────────────────────────────────────────────────────
/**
 * Save a message to the cache.
 * @param {object} message  Raw Baileys message
 */
export function cacheMessage(message) {
    if (!isCacheable(message)) return;
    const jid = message.key.remoteJid;
    const id = message.key.id;
    memSet(jid, id, message);

    const k = `${jid}|${id}`;
    if (pending.has(k)) return;
    if (pending.size >= MAX_PENDING) return; // MongoDB is down/slow: protect memory
    try {
        pending.set(k, { jid, msgId: id, data: JSON.stringify(message, BufferJSON.replacer) });
    } catch (err) {
        console.error('[CACHE] serialise failed:', err?.message || err);
        return;
    }
    if (pending.size >= FLUSH_THRESHOLD) flushPending().catch(() => {});
}

/**
 * Retrieve a cached message (memory first, then MongoDB).
 * @returns {Promise<object | null>}
 */
export async function getCachedMessage(jid, id) {
    const hit = memGet(jid, id);
    if (hit) return hit;

    // Not flushed yet? it may still be in the write buffer
    const buffered = pending.get(`${jid}|${id}`);
    if (buffered) {
        try { return JSON.parse(buffered.data, BufferJSON.reviver); } catch { /* fall through */ }
    }

    try {
        const doc = await CachedMessage.findOne({ jid, msgId: id }).lean();
        if (!doc) return null;
        const msg = JSON.parse(doc.data, BufferJSON.reviver);
        memSet(jid, id, msg);
        return msg;
    } catch (err) {
        console.error('[CACHE] MongoDB lookup failed:', err?.message || err);
        return null;
    }
}

/** Remove a message from every layer. */
export async function removeCachedMessage(jid, id) {
    memDelete(jid, id);
    pending.delete(`${jid}|${id}`);
    try {
        await CachedMessage.deleteOne({ jid, msgId: id });
    } catch (err) {
        console.error('[CACHE] MongoDB delete failed:', err?.message || err);
    }
}

/**
 * Get group metadata from cache or fetch and cache it.
 */
export async function getMetadata(sock, jid) {
    if (!jid.endsWith('@g.us')) return null;
    const entry = metadataStore.get(jid);
    if (entry && (Date.now() - entry.ts < 300000)) { // 5 min cache
        return entry.data;
    }
    try {
        const data = await sock.groupMetadata(jid);
        metadataStore.set(jid, { data, ts: Date.now() });
        return data;
    } catch (err) {
        console.error(`[METADATA ERROR - ${jid}]`, err);
        return entry?.data || null; // Return stale if fetch fails
    }
}

/** Test/inspection helper. */
export function cacheStats() {
    return { memoryMessages: totalCount, chats: store.size, pendingWrites: pending.size };
}

// Background jobs (unref'd so they never keep the process alive)
setInterval(() => { flushPending().catch(() => {}); }, FLUSH_EVERY_MS).unref();
setInterval(sweepMemory, SWEEP_EVERY_MS).unref();

export default { cacheMessage, getCachedMessage, removeCachedMessage, getMetadata, flushPending, cacheStats };
