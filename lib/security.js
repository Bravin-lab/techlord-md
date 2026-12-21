// ─── lib/security.js — Rate Limiting & Role Hierarchy ────────────────────────
import config from '../config.js';

// ── Cooldown store ─────────────────────────────────────────────────────────
const cooldowns = new Map();

/** Default cooldowns per command category (ms) */
const COOLDOWN_MAP = {
    play: 30_000,
    video: 30_000,
    fb: 30_000,
    facebook: 30_000,
    tiktok: 30_000,
    ig: 30_000,
    instagram: 30_000,
    reel: 30_000,
    reels: 30_000,
    sticker: 10_000,
    toimg: 10_000,
    vv: 10_000,
    viewonce: 10_000,
    img: 10_000,
    transcribe: 15_000,
    say: 10_000,
    ai: 10_000,
    translate: 5_000,
    summarize: 15_000,
    weather: 10_000,
    joke: 5_000,
    quiz: 5_000,
    truth: 5_000,
    dare: 5_000,
    fact: 5_000,
    quote: 5_000,
};

export function getCooldown(userId, command) {
    const key = `${userId}:${command}`;
    const cd = COOLDOWN_MAP[command] ?? 3_000;
    const last = cooldowns.get(key) ?? 0;
    const remaining = cd - (Date.now() - last);
    return remaining > 0 ? remaining : 0;
}

export function setCooldown(userId, command) {
    cooldowns.set(`${userId}:${command}`, Date.now());
}

// ── Rate limiter (anti-abuse) ──────────────────────────────────────────────
const rateBurst = new Map();
const BURST_LIMIT = 8;
const BURST_WINDOW = 10_000;
const blockedUsers = new Map();

export function isRateLimited(userId) {
    const blockedUntil = blockedUsers.get(userId) ?? 0;
    if (Date.now() < blockedUntil) return true;

    const now = Date.now();
    const entry = rateBurst.get(userId) ?? { count: 0, windowStart: now };

    if (now - entry.windowStart > BURST_WINDOW) {
        rateBurst.set(userId, { count: 1, windowStart: now });
        return false;
    }

    entry.count++;
    rateBurst.set(userId, entry);

    if (entry.count > BURST_LIMIT) {
        blockedUsers.set(userId, now + 60_000);
        return true;
    }
    return false;
}

// ── Role checks ────────────────────────────────────────────────────────────

/**
 * "2547xxx:12@s.whatsapp.net" -> "2547xxx"   |   "9876...:5@lid" -> "9876..."
 * (strips the device suffix, which the old digits-only check wrongly appended).
 */
export function normalizeId(jid) {
    return String(jid || '').split('@')[0].split(':')[0].replace(/[^0-9]/g, '');
}

// Owner identities. WhatsApp now identifies many users by a LID (a long internal id)
// instead of their phone number, so ownership is checked against all known identities:
//   1. numbers listed in OWNER_NUMBER
//   2. the bot account itself (phone + LID) - it is the owner's own WhatsApp
//   3. LIDs learned at runtime from messages that also carry the owner's phone number
const configuredOwners = () => String(config.ownerNumber || '').split(',').map(normalizeId).filter(Boolean);
const selfIds = new Set();
const learnedOwnerIds = new Set();

/** Remember the bot account's own ids (call when the connection opens). */
export function registerSelf(user) {
    for (const id of [user?.id, user?.lid]) {
        const n = normalizeId(id);
        if (n) selfIds.add(n);
    }
}

/**
 * Learn LID -> owner links from a message. Baileys supplies the real phone number of a
 * LID sender (key.senderPn / key.participantPn); the value comes from WhatsApp's servers,
 * not from the sender, so it cannot be spoofed.
 */
export function learnOwnerAlias(sock, message) {
    registerSelf(sock?.user);
    const key = message?.key;
    if (!key) return;
    const owners = configuredOwners();
    const pairs = [[key.remoteJid, key.senderPn], [key.participant, key.participantPn]];
    for (const [lidJid, pnJid] of pairs) {
        if (!lidJid || !pnJid || !String(lidJid).endsWith('@lid')) continue;
        if (owners.includes(normalizeId(pnJid))) learnedOwnerIds.add(normalizeId(lidJid));
    }
}

/**
 * Returns true if the sender is the bot owner.
 * Supports multiple numbers (comma-separated) and WhatsApp LIDs.
 */
export function isOwner(senderId) {
    const id = normalizeId(senderId);
    if (!id) return false;
    return configuredOwners().includes(id) || selfIds.has(id) || learnedOwnerIds.has(id);
}

/**
 * Returns true if the sender is a group admin.
 */
export function isGroupAdmin(groupMetadata, senderId) {
    if (!groupMetadata?.participants) return false;
    const participant = groupMetadata.participants.find(p => p.id === senderId);
    return participant?.admin === 'admin' || participant?.admin === 'superadmin';
}

/**
 * Returns true if the bot itself is a group admin.
 */
export function isBotAdmin(groupMetadata, botId) {
    if (!groupMetadata?.participants) return false;
    const bot = groupMetadata.participants.find(p => p.id === botId);
    return bot?.admin === 'admin' || bot?.admin === 'superadmin';
}

export default { getCooldown, setCooldown, isRateLimited, isOwner, isGroupAdmin, isBotAdmin, registerSelf, learnOwnerAlias, normalizeId };
