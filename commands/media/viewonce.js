// ─── commands/media/viewonce.js ─────────────────────────────────────────────
import { downloadContentFromMessage } from '@whiskeysockets/baileys';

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
 */
export async function viewOnceRevealCommand(sock, message) {
    const jid = message.key.remoteJid;

    const quoted = message.message?.extendedTextMessage?.contextInfo?.quotedMessage;
    if (!quoted) {
        return sock.sendMessage(jid, {
            text: '⚠️ Reply to a view-once image/video with *.vv*',
        });
    }

    const target = extractViewOnceMedia(quoted);
    if (!target) {
        return sock.sendMessage(jid, {
            text: '❌ No view-once image/video found in the replied message.',
        });
    }

    try {
        await sock.sendMessage(jid, { text: '🔓 Revealing view-once media...' });

        const stream = await downloadContentFromMessage(target.media, target.type);
        const buffer = await streamToBuffer(stream);

        if (target.type === 'image') {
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
        await sock.sendMessage(jid, {
            text: `❌ Failed to reveal view-once media: ${err?.message || err}`,
        });
    }
}

export default { viewOnceRevealCommand };
