// ─── commands/start.js ─────────────────────────────────────────────────────
// Handles the .start command — sends the TECHLORDS welcome message + image.

import fs from 'fs';
import config from '../config.js';

/**
 * Builds the welcome text for the .start command.
 * Optimized for mobile screens with a perfectly aligned "Cyber-Sleek" header.
 */
function buildWelcomeText() {
    return `\`\`\`
╭━〔 👑 TECHLORD 〕━╮
┃ Online & Optimized ┃
╰━━━━━━━━━━━━━━━━━━━━╯
\`\`\`

Hey there! 👋 I'm *${config.botName}*, your ultimate WhatsApp assistant.

🚀 *Network:* ${config.botVersion} • Elite
🛡️ *Identity:* Verified System
👑 *Creator:* ${config.creator}

⌯⌯⌯⌯⌯⌯⌯⌯⌯⌯⌯⌯⌯⌯⌯⌯⌯⌯⌯⌯⌯⌯

🧬 *COMMAND CAPABILITIES:*
───────────────────────
◈ *GROUP GUARD* • Anti-link / Anti-spam
◈ *AI COGNITION* • Gemini & OpenAI
◈ *MEDIA SUITE* • Premium Processing
◈ *UTILITY HUB* • Weather / Polls / Tools
◈ *FUN CENTER* • Quizzes & Truth/Dare

───────────────────────
📢 Type \` .menu \` to see all commands.
───────────────────────

_TECHLORD MD — Built for the Elite._`;
}

async function startCommand(sock, message) {
    const jid = message.key.remoteJid;

    try {
        const text = buildWelcomeText();

        if (fs.existsSync(config.startImagePath)) {
            const imageBuffer = fs.readFileSync(config.startImagePath);

            await sock.sendMessage(jid, {
                image: imageBuffer,
                caption: text,
            });
        } else {
            await sock.sendMessage(jid, { text });
        }
    } catch (err) {
        console.error('[TECHLORDS] ❌ Error in .start command:', err);
    }
}

export default startCommand;
