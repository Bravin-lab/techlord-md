// ─── commands/media/imgsearch.js ─────────────────────────────────────────────
import axios from 'axios';
import config from '../../config.js';

/**
 * Searches for images on Wallhaven (High-quality, stable API) and sends top results.
 * @param {import('@whiskeysockets/baileys').WASocket} sock 
 * @param {import('@whiskeysockets/baileys').proto.IWebMessageInfo} message 
 * @param {string[]} args 
 */
export async function imgCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const query = args.join(' ');

    if (!query) {
        return await sock.sendMessage(jid, { text: `❌ Please provide a search query.\nExample: *${config.prefix}img Cyberpunk City*` });
    }

    try {
        await sock.sendMessage(jid, { text: `🎨 Searching for high-quality images of "${query}"...` });

        // Using Wallhaven API (stable and high-quality)
        // https://wallhaven.cc/api/v1/search?q=lion
        const response = await axios.get(`https://wallhaven.cc/api/v1/search?q=${encodeURIComponent(query)}`);
        const results = response.data?.data;

        if (!results || results.length === 0) {
            return await sock.sendMessage(jid, { text: `❌ No images found for "${query}". Try a different keyword.` });
        }

        // Limit to 3 images as requested by the user
        const limit = Math.min(results.length, 3);
        const imagesToUpload = results.slice(0, limit);

        for (let i = 0; i < imagesToUpload.length; i++) {
            const img = imagesToUpload[i];
            try {
                await sock.sendMessage(jid, {
                    image: { url: img.path },
                    caption: `🖼️ *Result ${i + 1} for:* ${query}\n🔗 Resolution: ${img.resolution}`
                });
            } catch (sendErr) {
                // If the full path fails, try the large thumbnail
                try {
                    await sock.sendMessage(jid, {
                        image: { url: img.thumbs.large },
                        caption: `🖼️ *Result ${i + 1} for:* ${query} (Preview)`
                    });
                } catch (thumbErr) {
                    console.error(`[IMG SEND ERROR] Failed to send image ${i}:`, thumbErr.message);
                }
            }
        }

    } catch (err) {
        console.error('[IMG SEARCH ERROR]', err);
        await sock.sendMessage(jid, { text: '❌ An error occurred while fetching images. The search service might be down.' });
    }
}

export default { imgCommand };
