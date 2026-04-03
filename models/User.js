// ─── models/User.js ──────────────────────────────────────────────────────────
import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
    userId: { type: String, required: true, unique: true },
    name: String,
    role: { type: String, enum: ['user', 'admin', 'owner'], default: 'user' },
    banned: { type: Boolean, default: false },
    reminders: [{
        message: String,
        time: Date,
        chatId: String,
        sent: { type: Boolean, default: false },
    }],
}, { timestamps: true });

const User = mongoose.model('User', userSchema);

export async function getUser(userId) {
    return await User.findOneAndUpdate(
        { userId },
        { $setOnInsert: { userId } },
        { upsert: true, new: true, setDefaultsOnInsert: true }
    );
}

export default User;
