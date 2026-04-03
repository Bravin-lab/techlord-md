// ─── scripts/db-explorer.js ──────────────────────────────────────────────────
import mongoose from 'mongoose';
import 'dotenv/config';

async function explore() {
    try {
        console.log('🔗 Connection String Masked:', process.env.MONGO_URI?.slice(0, 20) + '...');
        await mongoose.connect(process.env.MONGO_URI);
        console.log('✅ Connected.');

        const db = mongoose.connection.db;
        const colls = await db.listCollections().toArray();
        console.log('📂 Collections:', colls.map(c => c.name));

        if (colls.some(c => c.name === 'settings')) {
            const settings = await db.collection('settings').find({}).toArray();
            console.log('📄 Settings Documents Found:', settings.length);
            settings.forEach(s => {
                console.log('Document ID:', s._id);
                console.log('Fields:', Object.keys(s));
                if (s.geminiApi) {
                    console.log('Gemini Key:', s.geminiApi.slice(0, 6) + '...' + s.geminiApi.slice(-4));
                } else {
                    console.log('Gemini Key missing or empty');
                }
            });
        } else {
            console.log('❌ "settings" collection not found.');
        }

    } catch (err) {
        console.error('❌ Error:', err);
    } finally {
        await mongoose.disconnect();
        process.exit();
    }
}

explore();
