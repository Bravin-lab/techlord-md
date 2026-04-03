// ─── commands/ai/translate.js ──────────────────────────────────────────────
import { getSettings } from '../../models/Settings.js';
import { GoogleGenerativeAI } from '@google/generative-ai';
import OpenAI from 'openai';
import config from '../../config.js';

/**
 * Translates text into a target language using AI.
 * @param {import('@whiskeysockets/baileys').WASocket} sock 
 * @param {import('@whiskeysockets/baileys').proto.IWebMessageInfo} message 
 * @param {string[]} args 
 */
export async function translateCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const targetLang = args[0];
    const textToTranslate = args.slice(1).join(' ');

    if (!targetLang || !textToTranslate) {
        return await sock.sendMessage(jid, { text: `❌ Please provide a target language and text.\nExample: *${config.prefix}translate swahili Hello, how are you?*` });
    }

    try {
        await sock.sendMessage(jid, { text: `🌐 Translating to ${targetLang}...` });

        const settings = await getSettings();
        const provider = settings.aiProvider || 'gemini';
        let result = '';

        if (provider === 'gemini') {
            const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || config.geminiKey);
            const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
            const prompt = `Translate the following text into ${targetLang}. Only return the translated text, no other conversation: "${textToTranslate}"`;

            const res = await model.generateContent(prompt);
            result = res.response.text().trim();
        } else {
            const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY || config.openAiKey });
            const response = await openai.chat.completions.create({
                model: "gpt-3.5-turbo",
                messages: [
                    { role: "system", content: `You are a helpful translator. Translate the text provided into ${targetLang}. Only return the translation.` },
                    { role: "user", content: textToTranslate }
                ]
            });
            result = response.choices[0].message.content.trim();
        }

        await sock.sendMessage(jid, { text: `🌍 *Translation (${targetLang}):*\n\n${result}` });

    } catch (err) {
        console.error('[TRANSLATE ERROR]', err);
        await sock.sendMessage(jid, { text: '❌ Failed to complete the translation. Please try again later.' });
    }
}

export default { translateCommand };
