// ─── lib/cache.js — In-Memory Message Cache ──────────────────────────────────
// Stores recent messages so anti-delete can restore them.
// Keeps the last 500 messages per chat, expires after 24 hours.

const MAX_PER_CHAT = 500;
const TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/** @type {Map<string, Map<string, { msg: object, ts: number }>>} */
const store = new Map();

/** @type {Map<string, { data: object, ts: number }>} */
const metadataStore = new Map();

/**
 * Save a message to the cache.
 * @param {object} message  Raw Baileys message
 */
export function cacheMessage(message) {
    const jid = message.key.remoteJid;
    const id = message.key.id;
    if (!jid || !id) return;

    if (!store.has(jid)) store.set(jid, new Map());
    const chat = store.get(jid);

    chat.set(id, { msg: message, ts: Date.now() });

    // Trim if over limit
    if (chat.size > MAX_PER_CHAT) {
        const oldest = [...chat.keys()][0];
        chat.delete(oldest);
    }
}

/**
 * Retrieve a cached message by its ID.
 * @param {string} jid   Chat JID
 * @param {string} id    Message ID
 * @returns {object | null}
 */
export function getCachedMessage(jid, id) {
    const chat = store.get(jid);
    if (!chat) return null;
    const entry = chat.get(id);
    if (!entry) return null;
    if (Date.now() - entry.ts > TTL_MS) { chat.delete(id); return null; }
    return entry.msg;
}

/**
 * Remove a message from the cache.
 */
export function removeCachedMessage(jid, id) {
    store.get(jid)?.delete(id);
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

export default { cacheMessage, getCachedMessage, removeCachedMessage, getMetadata };
