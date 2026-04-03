// ─── scripts/list-models.js ──────────────────────────────────────────────────
import mongoose from 'mongoose';
import 'dotenv/config';
import Settings from '../models/Settings.js';

async function listModels() {
    try {
        console.log('🔗 Connecting to MONGO_URI in techlords database...');
        await mongoose.connect(process.env.MONGO_URI, { dbName: 'techlords' });

        const s = await Settings.findOne({ _id: 'global' });
        const geminiKey = s?.geminiApi;

        if (!geminiKey) {
            console.error('❌ No Gemini API key found in the techlords.settings collection.');
            process.exit(1);
        }

        console.log(`🔍 Querying models for key: ${geminiKey.slice(0, 6)}...${geminiKey.slice(-4)}`);

        const versions = ['v1', 'v1beta'];

        for (const v of versions) {
            console.log(`\n📡 Fetching from endpoint: ${v}...`);
            const url = `https://generativelanguage.googleapis.com/${v}/models?key=${geminiKey}`;
            try {
                const response = await fetch(url);
                const data = await response.json();

                if (data.error) {
                    console.error(`❌ ${v} API Error:`, data.error.message);
                } else if (data.models) {
                    console.log(`✅ ${v} Available Models:`);
                    data.models.forEach(m => {
                        const simpleName = m.name.replace('models/', '');
                        console.log(`  - ${simpleName} (${m.displayName})`);
                    });
                } else {
                    console.log(`❓ No models returned for ${v}.`);
                }
            } catch (fetchErr) {
                console.error(`❌ ${v} Fetch Error:`, fetchErr.message);
            }
        }

    } catch (err) {
        console.error('❌ Error:', err);
    } finally {
        await mongoose.disconnect();
        process.exit();
    }
}

listModels();
