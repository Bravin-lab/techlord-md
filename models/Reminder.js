// ─── models/Reminder.js ──────────────────────────────────────────────────────
import mongoose from 'mongoose';

const ReminderSchema = new mongoose.Schema({
    userId: { type: String, required: true },
    jid: { type: String, required: true },
    message: { type: String, required: true },
    time: { type: Date, required: true },
    isSent: { type: Boolean, default: false }
});

export const Reminder = mongoose.model('Reminder', ReminderSchema);
