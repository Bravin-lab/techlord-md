// ─── models/Group.js ──────────────────────────────────────────────────────────
import mongoose from 'mongoose';

const groupSchema = new mongoose.Schema({
    groupId: { type: String, required: true, unique: true },
    name: String,

    // Feature flags
    antilink: { type: Boolean, default: false },
    antispam: { type: Boolean, default: false },
    antidelete: { type: Boolean, default: false },
    welcome: { type: Boolean, default: false },
    goodbye: { type: Boolean, default: false },

    // Whitelisted domains for anti-link
    whitelistDomains: { type: [String], default: [] },

    // Custom messages
    welcomeMsg: { type: String, default: '' },
    goodbyeMsg: { type: String, default: '' },

    // Warning config
    warnThreshold: { type: Number, default: 3 },
}, { timestamps: true });

const Group = mongoose.model('Group', groupSchema);

/** Get (or create) group settings document */
export async function getGroup(groupId) {
    return await Group.findOneAndUpdate(
        { groupId },
        { $setOnInsert: { groupId } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
    );
}

export default Group;
