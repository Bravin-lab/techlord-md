// ─── commands/ai/chat.js ──────────────────────────────────────────────────────
import { OpenAI } from 'openai';
import config from '../../config.js';
import { getSettings } from '../../models/Settings.js';
import { isOwner } from '../../lib/security.js';

/**
 * Main AI Command - Handles Gemini (via Direct Fetch) and OpenAI
 * @param {import('@whiskeysockets/baileys').WASocket} sock 
 * @param {import('@whiskeysockets/baileys').proto.IWebMessageInfo} message 
 * @param {string[]} args 
 */
export async function aiCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant || jid;
    const prompt = args.join(' ').trim();

    if (!prompt) {
        return sock.sendMessage(jid, { text: `❓ Usage: *${config.prefix}ai <your question>*` });
    }

    const settings = await getSettings();
    const provider = settings.aiProvider;

    const geminiKey = (settings.geminiApi || config.geminiKey || '').trim();
    const openaiKey = (settings.openaiApi || config.openaiKey || '').trim();

    try {
        let replyText = '';

        if (provider === 'gemini') {
            if (!geminiKey) throw new Error('MISSING_KEY');

            // 2026 Strategy: Use "Lite" and "Preview" models that still support Unary generateContent
            const modelNames = [
                'gemini-3.1-flash-lite-preview',
                'gemini-2.5-flash-lite',
                'gemini-flash-lite-latest',
                'gemini-pro-latest'
            ];
            const apiVersions = ['v1beta', 'v1'];
            let lastErr = null;

            outerLoop:
            for (const modelName of modelNames) {
                for (const version of apiVersions) {
                    const url = `https://generativelanguage.googleapis.com/${version}/models/${modelName}:generateContent?key=${geminiKey}`;

                    try {
                        const response = await fetch(url, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                contents: [{ parts: [{ text: prompt }] }]
                            })
                        });

                        const data = await response.json();

                        if (data.error) {
                            lastErr = data.error;
                            if (response.status === 404) {
                                console.warn(`[GEMINI FETCH FALLBACK] ${version}/${modelName} not found or unsupported.`);
                                continue;
                            }
                            break outerLoop;
                        }

                        if (data.candidates?.[0]?.content?.parts?.[0]?.text) {
                            replyText = data.candidates[0].content.parts[0].text;
                            break outerLoop; // Success!
                        }
                    } catch (fetchErr) {
                        lastErr = fetchErr;
                        console.error(`[GEMINI FETCH ERROR - ${version}/${modelName}]`, fetchErr.message);
                        continue;
                    }
                }
            }

            if (!replyText && lastErr) {
                const errMsg = lastErr.message || JSON.stringify(lastErr);
                let customErr = new Error('MODEL_NOT_FOUND');
                customErr.originalMessage = errMsg;

                if (errMsg.includes('API key not valid') || errMsg.includes('API_KEY_INVALID')) {
                    customErr.message = 'INVALID_KEY';
                } else if (errMsg.includes('location is not supported')) {
                    customErr.message = 'LOCATION_RESTRICTED';
                }
                throw customErr;
            }

        } else if (provider === 'openai') {
            if (!openaiKey) throw new Error('MISSING_KEY');
            const openai = new OpenAI({ apiKey: openaiKey });
            try {
                const completion = await openai.chat.completions.create({
                    messages: [{ role: 'user', content: prompt }],
                    model: 'gpt-3.5-turbo',
                });
                replyText = completion.choices[0].message.content;
            } catch (apiErr) {
                if (apiErr.status === 401) throw new Error('INVALID_KEY');
                throw apiErr;
            }
        }

        await sock.sendMessage(jid, { text: replyText }, { quoted: message });

    } catch (err) {
        console.error(`[AI ERROR - ${provider}]`, err.originalMessage || err.message);

        let errorMsg = `❌ AI Error (${provider}): ${err.message}`;
        const isBotOwner = isOwner(senderId);

        if (['MISSING_KEY', 'INVALID_KEY', 'LOCATION_RESTRICTED', 'QUOTA_EXCEEDED', 'MODEL_NOT_FOUND'].includes(err.message)) {
            const currentKey = provider === 'gemini' ? geminiKey : openaiKey;
            const maskedKey = currentKey ? `${currentKey.slice(0, 6)}...${currentKey.slice(-4)}` : 'None';

            errorMsg = `⚠️ *${provider.toUpperCase()} API Issue*\n\n` +
                `*Status:* ${err.message.replace('_', ' ')}\n` +
                `*Current Key:* \`${maskedKey}\`\n\n` +
                `To fix this, please set a working API key using:\n` +
                `*${config.prefix}setapi ${provider} <YOUR_API_KEY>*`;

            if (isBotOwner && err.originalMessage) {
                errorMsg += `\n\n*Technical Detail:*\n_${err.originalMessage}_`;
            }
        }

        await sock.sendMessage(jid, { text: errorMsg });
    }
}

export async function summarizeCommand(sock, message) {
    const jid = message.key.remoteJid;
    const quoted = message.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    const content = quoted?.conversation || quoted?.extendedTextMessage?.text;

    if (!content) {
        return sock.sendMessage(jid, { text: '❌ Please reply to a message to summarize it.' });
    }

    await aiCommand(sock, message, [
        'Please summarize the following text comprehensively in bullet points:\n\n',
        content
    ]);
}

export default { aiCommand, summarizeCommand };
