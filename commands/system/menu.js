// ─── commands/system/menu.js ──────────────────────────────────────────────────
import fs from 'fs';
import config from '../../config.js';

const SECTIONS = [
    ['SYSTEM', [
        'menu', 'help', 'start', 'ping', 'alive', 'owner', 'myid',
        'mode <public|private>', 'online <on|off>', 'autoview <on|off>',
        'autoview mode <silent|react>', 'autoview emoji <emoji>',
        'plugins', 'reloadplugins',
    ]],
    ['GROUP PROTECTION', [
        'antilink <on|off>', 'antispam <on|off>', 'antidelete <on|off|owner|chat|status>',
        'welcome <on|off>', 'goodbye <on|off>',
    ]],
    ['ADMIN', ['kick', 'promote', 'demote', 'tagall', 'mute', 'unmute', 'warn', 'resetwarn']],
    ['AI', ['ai <question>', 'summarize', 'translate <language> <text>', 'aiprovider <gemini|openai>']],
    ['MEDIA', [
        'play <song>', 'video <name>', 'fb <url>', 'tiktok <url>', 'ig <url>',
        'reel <fb|tiktok|ig> <url>', 'img <search>', 'sticker', 'toimg', 'vv',
        'say <text>', 'transcribe',
    ]],
    ['FUN', ['joke', 'quiz', 'fact', 'quote', 'truth', 'dare', 'roll']],
    ['TOOLS', [
        'weather <city>', 'time <zone>', 'calculate <sum>', 'poll <question|a|b>',
        'remind <10m> <message>', 'echo <text>', 'gencookies',
    ]],
];

function buildMenuText() {
    const header = `*${config.botName}*  v${config.botVersion}\nPrefix: ${config.prefix}\nOwner: ${config.creator}`;
    const body = SECTIONS
        .map(([title, commands]) => `*${title}*\n${commands.map((c) => `  ${config.prefix}${c}`).join('\n')}`)
        .join('\n\n');
    return `${header}\n\n${body}`;
}

export default async function menuCommand(sock, message) {
    const jid = message.key.remoteJid;
    const text = buildMenuText();

    const content = fs.existsSync(config.startImagePath)
        ? { image: fs.readFileSync(config.startImagePath), caption: text }
        : { text };

    await sock.sendMessage(jid, content, { quoted: message });
}
