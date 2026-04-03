// ─── commands/media/sticker.js ──────────────────────────────────────────────
import { downloadContentFromMessage } from '@whiskeysockets/baileys';
import sharp from 'sharp';
import fs from 'fs/promises';
import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import os from 'os';

const execPromise = promisify(exec);

/**
 * Converts an image or a short video to a WhatsApp sticker.
 * @param {import('@whiskeysockets/baileys').WASocket} sock 
 * @param {import('@whiskeysockets/baileys').proto.IWebMessageInfo} message 
 */
export async function stickerCommand(sock, message) {
    const jid = message.key.remoteJid;
    const msg = message.message;

    // Check if the message contains an image or video, or is a reply to one
    const quoted = msg?.extendedTextMessage?.contextInfo?.quotedMessage;
    const isImage = msg?.imageMessage || quoted?.imageMessage;
    const isVideo = msg?.videoMessage || quoted?.videoMessage;

    if (!isImage && !isVideo) {
        return await sock.sendMessage(jid, { text: '❌ Please reply to an image or a short video with *.sticker*' });
    }

    const mediaMsg = isImage || isVideo;
    const type = isImage ? 'image' : 'video';

    try {
        await sock.sendMessage(jid, { text: '🚀 Processing your sticker...' });

        // Download the media
        const stream = await downloadContentFromMessage(mediaMsg, type);
        let buffer = Buffer.from([]);
        for await (const chunk of stream) {
            buffer = Buffer.concat([buffer, chunk]);
        }

        const tempDir = os.tmpdir();
        const inputPath = path.join(tempDir, `input_${Date.now()}`);
        const outputPath = path.join(tempDir, `output_${Date.now()}.webp`);

        await fs.writeFile(inputPath, buffer);

        if (isImage) {
            // Process image with sharp
            await sharp(inputPath)
                .resize(512, 512, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
                .webp({ lossless: true })
                .toFile(outputPath);
        } else {
            // Process video with ffmpeg
            // Stickers must be < 1MB and < 7s
            await execPromise(`ffmpeg -i ${inputPath} -vcodec libwebp -filter:v "fps=fps=15,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000" -loop 0 -preset default -an -vsync 0 -s 512:512 ${outputPath}`);
        }

        const stickerBuffer = await fs.readFile(outputPath);
        await sock.sendMessage(jid, { sticker: stickerBuffer });

        // Clean up
        await fs.unlink(inputPath);
        await fs.unlink(outputPath);

    } catch (err) {
        console.error('[STICKER ERROR]', err);
        await sock.sendMessage(jid, { text: '❌ Failed to create sticker. Make sure images are clear and videos are short.' });
    }
}

/**
 * Converts a sticker back to an image.
 * @param {import('@whiskeysockets/baileys').WASocket} sock 
 * @param {import('@whiskeysockets/baileys').proto.IWebMessageInfo} message 
 */
export async function toImgCommand(sock, message) {
    const jid = message.key.remoteJid;
    const quoted = message.message?.extendedTextMessage?.contextInfo?.quotedMessage;

    if (!quoted?.stickerMessage) {
        return await sock.sendMessage(jid, { text: '❌ Please reply to a sticker with *.toimg*' });
    }

    try {
        await sock.sendMessage(jid, { text: '🔄 Converting sticker to image...' });

        const stream = await downloadContentFromMessage(quoted.stickerMessage, 'sticker');
        let buffer = Buffer.from([]);
        for await (const chunk of stream) {
            buffer = Buffer.concat([buffer, chunk]);
        }

        const imageBuffer = await sharp(buffer).png().toBuffer();
        await sock.sendMessage(jid, { image: imageBuffer, caption: '🖼️ Converted from sticker' });

    } catch (err) {
        console.error('[TOIMG ERROR]', err);
        await sock.sendMessage(jid, { text: '❌ Failed to convert sticker to image.' });
    }
}

export default { stickerCommand, toImgCommand };
