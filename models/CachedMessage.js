// ─── models/CachedMessage.js — persisted message cache (for anti-delete) ─────
// Messages are stored for 24h and removed automatically by a MongoDB TTL index,
// so anti-delete keeps working across bot restarts and deploys.
import mongoose from 'mongoose';

export const CACHE_TTL_SECONDS = 24 * 60 * 60;

const cachedMessageSchema = new mongoose.Schema({
    jid: { type: String, required: true },
    msgId: { type: String, required: true },
    data: { type: String, required: true }, // JSON serialised with Baileys BufferJSON
    createdAt: { type: Date, default: Date.now, expires: CACHE_TTL_SECONDS },
}, { versionKey: false });

cachedMessageSchema.index({ jid: 1, msgId: 1 }, { unique: true });

const CachedMessage = mongoose.models.CachedMessage || mongoose.model('CachedMessage', cachedMessageSchema);
export default CachedMessage;
