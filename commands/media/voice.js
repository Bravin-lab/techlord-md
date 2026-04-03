// ─── commands/media/voice.js ──────────────────────────────────────────────────
import * as googleTTS from 'google-tts-api';
import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import { GoogleGenerativeAI } from '@google/generative-ai';
import config from '../../config.js';
import fs from 'fs/promises';
import path from 'path';
import os from 'os';

/**
 * Converts text into a voice note (TTS).
 * @param {import('@whiskeysockets/baileys').WASocket} sock 
 * @param {import('@whiskeysockets/baileys').proto.IWebMessageInfo} message 
 * @param {string[]} args 
 */
export async function sayCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const text = args.join(' ');

    if (!text) {
        return sock.sendMessage(jid, { text: '❌ Please provide text to convert to speech.' });
    }

    try {
        const url = googleTTS.getAudioUrl(text, {
            lang: 'en',
            slow: false,
            host: 'https://translate.google.com',
        });

        await sock.sendMessage(jid, {
            audio: { url },
            mimetype: 'audio/mp4',
            ptt: true,
        });
    } catch (err) {
        console.error('[TTS ERROR]', err);
        await sock.sendMessage(jid, { text: '❌ Text-to-speech failed.' });
    }
}

/**
 * Transcribes a voice message or audio into text (STT).
 * @param {import('@whiskeysockets/baileys').WASocket} sock 
 * @param {import('@whiskeysockets/baileys').proto.IWebMessageInfo} message 
 */
export async function transcribeCommand(sock, message) {
    const jid = message.key.remoteJid;
    const quoted = message.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    const audioMsg = message.message?.audioMessage || quoted?.audioMessage;

    if (!audioMsg) {
        return await sock.sendMessage(jid, { text: '❌ Please reply to a voice note or audio with *.transcribe*' });
    }

    try {
        await sock.sendMessage(jid, { text: '🎙️ Transcribing audio (this may take a moment)...' });

        // Download audio
        const stream = await downloadContentFromMessage(audioMsg, 'audio');
        let buffer = Buffer.from([]);
        for await (const chunk of stream) {
            buffer = Buffer.concat([buffer, chunk]);
        }

        // Save to temp file
        const tempPath = path.join(os.tmpdir(), `transcribe_${Date.now()}.mp3`);
        await fs.writeFile(tempPath, buffer);

        // Use Gemini for transcription
        const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || config.geminiKey);
        const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

        const prompt = "Transcribe the following audio precisely. Only return the transcription, no extra text.";
        const result = await model.generateContent([
            prompt,
            {
                inlineData: {
                    data: buffer.toString("base64"),
                    mimeType: "audio/mp3"
                }
            }
        ]);

        const transcription = result.response.text().trim();
        await sock.sendMessage(jid, { text: `📝 *Transcription:* \n\n${transcription}` });

        // Cleanup
        await fs.unlink(tempPath);

    } catch (err) {
        console.error('[TRANSCRIBE ERROR]', err);
        await sock.sendMessage(jid, { text: '❌ Failed to transcribe the audio. Please ensure it is clear.' });
    }
}

export default { sayCommand, transcribeCommand };
