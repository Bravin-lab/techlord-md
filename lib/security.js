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
 * Returns true if the sender is the bot owner.
 * Supports multiple numbers (comma-separated).
 */
export function isOwner(senderId) {
    const normalized = senderId.replace(/[^0-9]/g, '');
    const owners = config.ownerNumber.split(',').map(n => n.trim().replace(/[^0-9]/g, ''));
    return owners.includes(normalized);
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

export default { getCooldown, setCooldown, isRateLimited, isOwner, isGroupAdmin, isBotAdmin };
