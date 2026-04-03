// ─── scripts/find-unary-models.js ──────────────────────────────────────────
import mongoose from 'mongoose';
import 'dotenv/config';

async function findModels() {
    try {
        console.log('🔗 Connecting...');
        await mongoose.connect(process.env.MONGO_URI, { dbName: 'techlords' });
        const s = await (await import('../models/Settings.js')).default.findOne({ _id: 'global' });
        const key = s?.geminiApi;

        if (!key) { process.exit(1); }

        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${key}`);
        const data = await response.json();

        if (data.models) {
            const unaryModels = data.models.filter(m => m.supportedGenerationMethods.includes('generateContent'));
            console.log('\n✅ Models supporting generateContent:');
            unaryModels.forEach(m => console.log(`- ${m.name.replace('models/', '')} (${m.displayName})`));
        }
    } catch (err) {
        console.error(err);
    } finally {
        await mongoose.disconnect();
        process.exit();
    }
}

findModels();
