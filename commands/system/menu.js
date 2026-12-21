// ─── commands/system/menu.js ──────────────────────────────────────────────────
import config from '../../config.js';

export default async function menuCommand(sock, message) {
    const jid = message.key.remoteJid;

    // 🎨 A futuristic, high-end dashboard design (Cyber-Oracle theme)
    const text = `\`\`\`
╭─〔 🌌 TECHLORD ELITE 〕─╮
┃  Command Interface v${config.botVersion}  ┃
╰━━━━━━━━━━━━━━━━━━━━━━╯
\`\`\`

💡 *Prefix:* \` ${config.prefix} \` • *System:* Online
🌐 *Managed by:* ${config.creator}

───────────────────────
👑 *CORE SYSTEM*
───────────────────────
│ ▻ ${config.prefix}mode <pub/priv>
│ ▻ ${config.prefix}ping / .alive
│ ▻ ${config.prefix}owner / .myid
│ ▻ ${config.prefix}alwaysonline <on/off>
│ ▻ ${config.prefix}online <on/off>
│ ▻ ${config.prefix}autoview <on/off>
│ ▻ ${config.prefix}autoview mode <silent|react>
│ ▻ ${config.prefix}autoview emoji <emoji>
│ ▻ ${config.prefix}status <on/off>
│ ▻ ${config.prefix}plugins
│ ▻ ${config.prefix}reloadplugins
│ ▻ ${config.prefix}start / .menu / .help

───────────────────────
🛡️ *GROUP SHIELD*
───────────────────────
│ ▻ ${config.prefix}antilink <on/off>
│ ▻ ${config.prefix}antispam <on/off>
│ ▻ ${config.prefix}antidelete <on/off/owner/chat/status>
│ ▻ ${config.prefix}welcome <on/off>
│ ▻ ${config.prefix}goodbye <on/off>

───────────────────────
💎 *ADMIN PROTOCOLS*
───────────────────────
│ ▻ ${config.prefix}kick / .promote
│ ▻ ${config.prefix}demote / .tagall / .agall
│ ▻ ${config.prefix}warn / .resetwarn
│ ▻ ${config.prefix}mute / .unmute

───────────────────────
🧠 *AI COGNITION*
───────────────────────
│ ▻ ${config.prefix}ai <query>
│ ▻ ${config.prefix}chatbot <on/off>
│ ▻ ${config.prefix}summarize / .translate
│ ▻ ${config.prefix}aiprovider <gem/gpt>

───────────────────────
🎵 *MEDIA & DATA*
───────────────────────
│ ▻ ${config.prefix}play / .video
│ ▻ ${config.prefix}fb / .facebook <url>
│ ▻ ${config.prefix}tiktok <url>
│ ▻ ${config.prefix}ig / .instagram <url>
│ ▻ ${config.prefix}reel / .reels <fb|tiktok|ig> <url>
│ ▻ ${config.prefix}img / .sticker / .s
│ ▻ ${config.prefix}toimg / .vv / .viewonce
│ ▻ ${config.prefix}say / .transcribe

───────────────────────
🕹️ *ENTERTAINMENT*
───────────────────────
│ ▻ ${config.prefix}joke / .quiz / .fact
│ ▻ ${config.prefix}truth / .dare / .quote / .roll

───────────────────────
🛠️ *UTILITIES*
───────────────────────
│ ▻ ${config.prefix}weather / .time
│ ▻ ${config.prefix}calculate / .poll
│ ▻ ${config.prefix}reminder│ ▻ ${config.prefix}gencookies (owner)
───────────────────────
⚡ *System Status:* Responsive
📊 *Powered by TechLords Network*
───────────────────────`;

    await sock.sendMessage(jid, {
        text,
        contextInfo: {
            externalAdReply: {
                title: `${config.botName} ELITE - Command Center`,
                body: `v${config.botVersion} • Built for the elite.`,
                thumbnailUrl: 'https://files.catbox.moe/rpfmbt.jpg', // Chrome-styled placeholder
                sourceUrl: 'https://github.com/techlords'
            }
        }
    }, { quoted: message });
}
