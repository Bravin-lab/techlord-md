// ─── commands/media/socialdl.js ─────────────────────────────────────────────
import ytDl from 'yt-dlp-exec';
import axios from 'axios';
import fs from 'fs';
import path from 'path';
import os from 'os';

function normalizeUrl(input) {
    const value = (input || '').trim();
    if (!value) return '';

    if (/^https?:\/\//i.test(value)) return value;

    // Allow users to paste URLs without protocol.
    if (/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(value)) {
        return `https://${value}`;
    }

    return value;
}

async function downloadToFile(url, tempFile) {
    try {
        await ytDl(url, {
            output: tempFile,
            format: 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best',
            mergeOutputFormat: 'mp4',
            noCheckCertificates: true,
            noWarnings: true,
            noPlaylist: true,
        });
        return true;
    } catch (err) {
        console.warn('[SOCIAL DL] yt-dlp failed:', err?.message || err);
    }

    // Fallback: try a public mirror API if yt-dlp fails for some reason.
    // This keeps the bot usable on platforms where yt-dlp is temporarily blocked.
    try {
        const apiUrl = `https://api.vytky.workers.dev/api/v1/download?url=${encodeURIComponent(url)}`;
        const response = await axios.get(apiUrl);
        const downloadUrl = response.data?.data?.video || response.data?.data?.url || response.data?.url;
        if (!downloadUrl) return false;

        const writer = fs.createWriteStream(tempFile);
        const downloadResponse = await axios.get(downloadUrl, { responseType: 'stream' });
        downloadResponse.data.pipe(writer);

        await new Promise((resolve, reject) => {
            writer.on('finish', resolve);
            writer.on('error', reject);
        });

        return true;
    } catch (err) {
        console.warn('[SOCIAL DL] API fallback failed:', err?.message || err);
        return false;
    }
}

async function sendVideo(sock, jid, tempFile, caption) {
    await sock.sendMessage(jid, {
        video: { url: tempFile },
        caption,
        mimetype: 'video/mp4',
    });

    if (fs.existsSync(tempFile)) {
        await fs.promises.unlink(tempFile);
    }
}

async function socialDownloadCommand(sock, message, args, platform) {
    const jid = message.key.remoteJid;
    const url = normalizeUrl(args.join(' '));

    if (!url) {
        return sock.sendMessage(jid, {
            text: `❌ Please provide a ${platform} reel/video URL.\n\nExample: *.${platform} https://...*`
        });
    }

    const tempFile = path.join(os.tmpdir(), `${platform}_${Date.now()}.mp4`);

    try {
        await sock.sendMessage(jid, { text: `⬇️ Downloading *${platform.toUpperCase()}* video...` });

        const ok = await downloadToFile(url, tempFile);
        if (!ok) {
            throw new Error(`Unable to download ${platform} media from the provided URL.`);
        }

        await sendVideo(sock, jid, tempFile, `✅ *${platform.toUpperCase()} Downloaded*`);
    } catch (err) {
        if (fs.existsSync(tempFile)) {
            await fs.promises.unlink(tempFile).catch(() => {});
        }

        console.error(`[${platform.toUpperCase()} DL ERROR]`, err);
        await sock.sendMessage(jid, { text: `❌ ${platform.toUpperCase()} download failed: ${err.message}` });
    }
}

export async function fbCommand(sock, message, args) {
    return socialDownloadCommand(sock, message, args, 'facebook');
}

export async function tiktokCommand(sock, message, args) {
    return socialDownloadCommand(sock, message, args, 'tiktok');
}

export async function igCommand(sock, message, args) {
    return socialDownloadCommand(sock, message, args, 'instagram');
}

export async function reelCommand(sock, message, args) {
    const platform = (args[0] || '').toLowerCase();
    const urlArgs = platform === 'fb' || platform === 'facebook' || platform === 'tiktok' || platform === 'ig' || platform === 'instagram'
        ? args.slice(1)
        : args;

    if (platform === 'fb' || platform === 'facebook') return fbCommand(sock, message, urlArgs);
    if (platform === 'tiktok') return tiktokCommand(sock, message, urlArgs);
    if (platform === 'ig' || platform === 'instagram') return igCommand(sock, message, urlArgs);

    const jid = message.key.remoteJid;
    return sock.sendMessage(jid, {
        text: `⚠️ Usage:\n*.reel fb <url>*\n*.reel tiktok <url>*\n*.reel ig <url>*`
    });
}

export default { fbCommand, tiktokCommand, igCommand, reelCommand };