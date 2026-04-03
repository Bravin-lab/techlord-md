// ─── lib/db.js — MongoDB Connection ──────────────────────────────────────────
import mongoose from 'mongoose';
import config from '../config.js';

let isConnected = false;

export async function connectDB() {
    if (isConnected) return;
    try {
        await mongoose.connect(config.mongoUri, { dbName: 'techlords' });
        isConnected = true;
        console.log('[TECHLORDS] ✅ MongoDB connected');
    } catch (err) {
        console.error('[TECHLORDS] ❌ MongoDB connection error:', err.message);
        process.exit(1);
    }
}

export default connectDB;
