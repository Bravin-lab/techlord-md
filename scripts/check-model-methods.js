// ─── scripts/check-model-methods.js ──────────────────────────────────────────
import mongoose from 'mongoose';
import 'dotenv/config';
import Settings from '../models/Settings.js';

async function checkModels() {
    try {
        console.log('🔗 Connecting to techlords database...');
        await mongoose.connect(process.env.MONGO_URI, { dbName: 'techlords' });

        const s = await Settings.findOne({ _id: 'global' });
        const geminiKey = s?.geminiApi;

        if (!geminiKey) {
            console.error('❌ No Gemini API key found.');
            process.exit(1);
        }

        const version = 'v1beta';
        const url = `https://generativelanguage.googleapis.com/${version}/models?key=${geminiKey}`;

        const response = await fetch(url);
        const data = await response.json();

        if (data.models) {
            console.log('\n🔍 Detailed Model Check:');
            data.models.forEach(m => {
                const name = m.name;
                const methods = m.supportedGenerationMethods || [];
                console.log(`- ${name} | Methods: ${methods.join(', ')}`);
            });
        } else {
            console.log('❌ No models found or API error.');
        }

    } catch (err) {
        console.error('❌ Error:', err);
    } finally {
        await mongoose.disconnect();
        process.exit();
    }
}

checkModels();
