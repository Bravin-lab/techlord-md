// ─── commands/media/ytdl.js ───────────────────────────────────────────────────
import { YouTube } from 'youtube-sr';
import ytDl from 'yt-dlp-exec';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import os from 'os';

/**
 * Searches and downloads audio (MP3) from YouTube.
 * Uses yt-dlp-exec with a high-reliability API fallback.
 * @param {import('@whiskeysockets/baileys').WASocket} sock 
 * @param {import('@whiskeysockets/baileys').proto.IWebMessageInfo} message 
 * @param {string[]} args 
 */
export async function playCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const query = args.join(' ');

    if (!query) {
        return sock.sendMessage(jid, { text: '❌ Please provide a song name (e.g., .play Blinding Lights)' });
    }

    try {
        await sock.sendMessage(jid, { text: `🎵 Searching for *${query}*...` });

        const video = await YouTube.searchOne(query);
        if (!video) throw new Error('No results found.');

        await sock.sendMessage(jid, {
            text: `⬇️ Downloading audio: *${video.title}*\n⏱️ Duration: ${video.durationFormatted}\n_Please wait..._`
        });

        const tempFile = path.join(os.tmpdir(), `ytdl_${Date.now()}.mp3`);

        try {
            // Primary Attempt: yt-dlp-exec
            await ytDl(video.url, {
                output: tempFile,
                format: 'bestaudio',
                extractAudio: true,
                audioFormat: 'mp3',
                noCheckCertificates: true,
                noWarnings: true,
                addHeader: ['referer:youtube.com', 'user-agent:Mozilla/5.0'],
            });
        } catch (dlpErr) {
            console.warn('[YTDL DLP ERROR] Falling back to API...', dlpErr.message);

            // Secondary Attempt: Public Download API (High Reliability in 2026)
            // Using a community-standard stable API for WhatsApp bots
            const apiUrl = `https://api.vytky.workers.dev/api/v1/download?url=${encodeURIComponent(video.url)}`;
            const response = await axios.get(apiUrl);
            const downloadUrl = response.data?.data?.audio || response.data?.url;

            if (!downloadUrl) throw new Error('Download failed via all methods.');

            const writer = fs.createWriteStream(tempFile);
            const downloadResponse = await axios.get(downloadUrl, { responseType: 'stream' });
            downloadResponse.data.pipe(writer);

            await new Promise((resolve, reject) => {
                writer.on('finish', resolve);
                writer.on('error', reject);
            });
        }

        // Send audio
        await sock.sendMessage(jid, {
            audio: { url: tempFile },
            mimetype: 'audio/mp4',
            ptt: false,
        });

        // Cleanup
        if (fs.existsSync(tempFile)) await fs.promises.unlink(tempFile);

    } catch (err) {
        console.error('[YTDL PLAY ERROR]', err);
        await sock.sendMessage(jid, { text: `❌ Audio download failed: ${err.message}` });
    }
}

/**
 * Searches and downloads video (MP4) from YouTube.
 * @param {import('@whiskeysockets/baileys').WASocket} sock 
 * @param {import('@whiskeysockets/baileys').proto.IWebMessageInfo} message 
 * @param {string[]} args 
 */
export async function videoCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const query = args.join(' ');

    if (!query) {
        return sock.sendMessage(jid, { text: '❌ Please provide a video name.' });
    }

    try {
        await sock.sendMessage(jid, { text: `🎥 Searching for *${query}*...` });

        const video = await YouTube.searchOne(query);
        if (!video) throw new Error('No results found.');

        await sock.sendMessage(jid, { text: `⬇️ Downloading video: *${video.title}*` });

        const tempFile = path.join(os.tmpdir(), `ytdl_${Date.now()}.mp4`);

        try {
            // Primary Attempt: yt-dlp-exec
            await ytDl(video.url, {
                output: tempFile,
                format: 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best',
                noCheckCertificates: true,
                noWarnings: true,
            });
        } catch (dlpErr) {
            console.warn('[YTDL VIDEO DLP ERROR] Falling back to API...', dlpErr.message);

            const apiUrl = `https://api.vytky.workers.dev/api/v1/download?url=${encodeURIComponent(video.url)}`;
            const response = await axios.get(apiUrl);
            const downloadUrl = response.data?.data?.video || response.data?.url;

            if (!downloadUrl) throw new Error('Video download failed via all methods.');

            const writer = fs.createWriteStream(tempFile);
            const downloadResponse = await axios.get(downloadUrl, { responseType: 'stream' });
            downloadResponse.data.pipe(writer);

            await new Promise((resolve, reject) => {
                writer.on('finish', resolve);
                writer.on('error', reject);
            });
        }

        await sock.sendMessage(jid, {
            video: { url: tempFile },
            caption: `🎥 *${video.title}*`,
            mimetype: 'video/mp4',
        });

        // Cleanup
        if (fs.existsSync(tempFile)) await fs.promises.unlink(tempFile);

    } catch (err) {
        console.error('[YTDL VIDEO ERROR]', err);
        await sock.sendMessage(jid, { text: `❌ Video download failed: ${err.message}` });
    }
}

export default { playCommand, videoCommand };
