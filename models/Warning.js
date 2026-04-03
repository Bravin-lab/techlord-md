// ─── models/Warning.js ───────────────────────────────────────────────────────
import mongoose from 'mongoose';

const warningSchema = new mongoose.Schema({
    groupId: { type: String, required: true },
    userId: { type: String, required: true },
    count: { type: Number, default: 0 },
    history: [{
        reason: String,
        timestamp: { type: Date, default: Date.now },
    }],
}, { timestamps: true });

warningSchema.index({ groupId: 1, userId: 1 }, { unique: true });

const Warning = mongoose.model('Warning', warningSchema);

/** Get or init a warnings doc for a user in a group */
export async function getWarning(groupId, userId) {
    let doc = await Warning.findOne({ groupId, userId });
    if (!doc) doc = await Warning.create({ groupId, userId });
    return doc;
}

export default Warning;
