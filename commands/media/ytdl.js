// ─── commands/media/ytdl.js ───────────────────────────────────────────────────
import { YouTube } from 'youtube-sr';
import ytDl from 'yt-dlp-exec';
import fs from 'fs';
import path from 'path';
import os from 'os';

/**
 * Searches and downloads audio (MP3) from YouTube.
 * Uses yt-dlp-exec only (VPS-safe, no external API dependency).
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

        const tempFile = path.join(os.tmpdir(), `ytdl_${Date.now()}`);
        const cookieFile = process.env.YTDLP_COOKIES_FILE?.trim();

        // Prefer native audio container to avoid ffmpeg dependency on VPS.
        const ytDlpOptions = {
            output: tempFile + '.%(ext)s',
            format: 'best',
            noCheckCertificates: true,
            noWarnings: true,
            addHeader: ['referer:youtube.com', 'user-agent:Mozilla/5.0'],
            preferFreeFormats: true,
            retries: 3,
            fragmentRetries: 3,
            forceIpv4: true,
        };

        if (cookieFile && fs.existsSync(cookieFile)) {
            ytDlpOptions.cookies = cookieFile;
        }

        await ytDl(video.url, ytDlpOptions);

        // Find the actual downloaded file (extension varies)
        const tempDir = path.dirname(tempFile);
        const basename = path.basename(tempFile);
        const files = fs.readdirSync(tempDir).filter(f => f.startsWith(basename));
        const actualFile = files.length > 0 ? path.join(tempDir, files[0]) : null;

        if (!actualFile) throw new Error('Download succeeded but file not found');

        // Send audio
        await sock.sendMessage(jid, {
            audio: { url: actualFile },
            mimetype: 'audio/mpeg',
            ptt: false,
        });

        // Cleanup
        if (fs.existsSync(actualFile)) await fs.promises.unlink(actualFile);

    } catch (err) {
        console.error('[YTDL PLAY ERROR]', err.message);
        const errMsg = err.message || '';
        let userMsg = '❌ Audio download failed';
        
        if (errMsg.includes('Requested format is not available')) {
            userMsg += ': Video format not available. Try a different video.';
        } else if (errMsg.includes('Sign in to confirm')) {
            userMsg += ': YouTube blocked. Add valid cookies.txt to VPS.';
        } else {
            userMsg += `: ${errMsg.split('\n')[0]}`;
        }
        
        await sock.sendMessage(jid, { text: userMsg });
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

        const tempFile = path.join(os.tmpdir(), `ytdl_${Date.now()}`);
        const cookieFile = process.env.YTDLP_COOKIES_FILE?.trim();

        // Prefer a single MP4 stream to avoid ffmpeg merge requirements on VPS.
        const ytDlpOptions = {
            output: tempFile + '.%(ext)s',
            format: 'best',
            noCheckCertificates: true,
            noWarnings: true,
            retries: 3,
            fragmentRetries: 3,
            forceIpv4: true,
        };

        if (cookieFile && fs.existsSync(cookieFile)) {
            ytDlpOptions.cookies = cookieFile;
        }

        await ytDl(video.url, ytDlpOptions);

        // Find the actual downloaded file (extension varies)
        const tempDir = path.dirname(tempFile);
        const basename = path.basename(tempFile);
        const files = fs.readdirSync(tempDir).filter(f => f.startsWith(basename));
        const actualFile = files.length > 0 ? path.join(tempDir, files[0]) : null;

        if (!actualFile) throw new Error('Download succeeded but file not found');

        await sock.sendMessage(jid, {
            video: { url: actualFile },
            caption: `🎥 *${video.title}*`,
            mimetype: 'video/mp4',
        });

        // Cleanup
        if (fs.existsSync(actualFile)) await fs.promises.unlink(actualFile);

    } catch (err) {
        console.error('[YTDL VIDEO ERROR]', err.message);
        const errMsg = err.message || '';
        let userMsg = '❌ Video download failed';
        
        if (errMsg.includes('Requested format is not available')) {
            userMsg += ': Video format not available. Try a different video.';
        } else if (errMsg.includes('Sign in to confirm')) {
            userMsg += ': YouTube blocked. Add valid cookies.txt to VPS.';
        } else {
            userMsg += `: ${errMsg.split('\n')[0]}`;
        }
        
        await sock.sendMessage(jid, { text: userMsg });
    }
}

export default { playCommand, videoCommand };
