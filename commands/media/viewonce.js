// ─── commands/media/viewonce.js ─────────────────────────────────────────────
import { downloadContentFromMessage, downloadMediaMessage } from '@whiskeysockets/baileys';
import { getCachedMessage } from '../../lib/cache.js';

function unwrapMessage(messageContent) {
    let current = messageContent;
    const wrappers = [
        'ephemeralMessage',
        'viewOnceMessage',
        'viewOnceMessageV2',
        'viewOnceMessageV2Extension',
        'documentWithCaptionMessage',
    ];

    let progressed = true;
    while (current && progressed) {
        progressed = false;

        for (const wrapper of wrappers) {
            const wrapped = current?.[wrapper];
            if (!wrapped) continue;

            current = wrapped.message || wrapped;
            progressed = true;
            break;
        }
    }

    return current;
}

function extractViewOnceMedia(content) {
    const unwrapped = unwrapMessage(content);

    if (unwrapped?.imageMessage?.viewOnce || unwrapped?.imageMessage) {
        return { media: unwrapped.imageMessage, type: 'image' };
    }

    if (unwrapped?.videoMessage?.viewOnce || unwrapped?.videoMessage) {
        return { media: unwrapped.videoMessage, type: 'video' };
    }

    return null;
}

async function streamToBuffer(stream) {
    let buffer = Buffer.from([]);
    for await (const chunk of stream) {
        buffer = Buffer.concat([buffer, chunk]);
    }
    return buffer;
}

/**
 * Reveal view-once media by replying to it with .vv
 *
 * WhatsApp strips the mediaKey from quoted view-once messages for web-class
 * companions (see https://github.com/WhiskeySockets/Baileys/issues/2930,
 * #3210, #2907). When the quote has no usable mediaKey, fall back to:
 *   1. The original cached message (stored when first received via cacheMessage())
 *   2. downloadMediaMessage() with a re-upload request (may recover from server)
 *
 * If neither works, the only reliable fix is switching to an Android companion
 * identity (Browsers.androidPhone('Chrome')) — WhatsApp only fans out view-once
 * media keys to phone-class companions.
 */
export async function viewOnceRevealCommand(sock, message) {
    const jid = message.key.remoteJid;

    const extText = message.message?.extendedTextMessage;
    const contextInfo = extText?.contextInfo;
    const quoted = contextInfo?.quotedMessage;

    if (!quoted) {
        return sock.sendMessage(jid, {
            text: '⚠️ Reply to a view-once image/video with *.vv*',
        });
    }

    let target = extractViewOnceMedia(quoted);

    // WhatsApp strips mediaKey from quoted view-once messages on web-class
    // companions. Recover the original message from the cache if available.
    if (!target?.media?.mediaKey && contextInfo?.stanzaId) {
        const quotedJid = contextInfo.remoteJid || jid;
        const original = await getCachedMessage(quotedJid, contextInfo.stanzaId);
        if (original?.message) {
            const recovered = extractViewOnceMedia(original.message);
            if (recovered?.media?.mediaKey) {
                target = recovered;
            }
        }
    }

    if (!target) {
        return sock.sendMessage(jid, {
            text: '❌ No view-once image/video found in the replied message.',
        });
    }

    const { media, type } = target;

    if (!media.mediaKey) {
        return sock.sendMessage(jid, {
            text: '❌ Unable to retrieve media key for this view-once media. WhatsApp stripped the key from this message (server-side change for web companions).\n\n🔧 Fix: switch the bot companion to Android — set `browser: Browsers.androidPhone(\'Chrome\')` when creating the socket, re-pair, then try again.\n\nAlternatively, if you recently received this media before the WhatsApp update, it may still be in cache — try again after the bot restarts.',
        });
    }

    try {
        await sock.sendMessage(jid, { text: '🔓 Revealing view-once media...' });

        const stream = await downloadContentFromMessage(media, type);
        const buffer = await streamToBuffer(stream);

        if (type === 'image') {
            await sock.sendMessage(jid, {
                image: buffer,
                caption: '✅ View-once image revealed by .vv',
            }, { quoted: message });
            return;
        }

        await sock.sendMessage(jid, {
            video: buffer,
            caption: '✅ View-once video revealed by .vv',
            mimetype: 'video/mp4',
        }, { quoted: message });
    } catch (err) {
        console.error('[VIEWONCE REVEAL ERROR]', err);

        // If download failed and we have a URL/directPath, try downloadMediaMessage
        // with a re-upload request as a last resort (may recover mediaKey from server)
        if (media.url || media.directPath) {
            try {
                const fullMsg = {
                    key: { remoteJid: jid, fromMe: false, id: contextInfo?.stanzaId || 'unknown' },
                    message: { [type === 'image' ? 'imageMessage' : 'videoMessage']: media },
                    messageTimestamp: Math.floor(Date.now() / 1000),
                };
                const retryStream = await downloadMediaMessage(fullMsg, type, {}, {
                    logger: console,
                    reuploadRequest: async (msg) => {
                        if (typeof sock.updateMediaMessage === 'function') {
                            return await sock.updateMediaMessage(msg);
                        }
                        throw new Error('No reupload method available on socket');
                    },
                });
                const retryBuffer = await streamToBuffer(retryStream);

                if (type === 'image') {
                    await sock.sendMessage(jid, {
                        image: retryBuffer,
                        caption: '✅ View-once image revealed by .vv',
                    }, { quoted: message });
                    return;
                }
                await sock.sendMessage(jid, {
                    video: retryBuffer,
                    caption: '✅ View-once video revealed by .vv',
                    mimetype: 'video/mp4',
                }, { quoted: message });
                return;
            } catch (retryErr) {
                console.error('[VIEWONCE RETRY ERROR]', retryErr);
            }
        }

        await sock.sendMessage(jid, {
            text: `❌ Failed to reveal view-once media: ${err?.message || err}\n\n🔧 Fix: switch to Android companion — set \`browser: Browsers.androidPhone('Chrome')\` and re-pair.`,
        });
    }
}

export default { viewOnceRevealCommand };
