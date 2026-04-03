// ─── commands/system/autoview.js ────────────────────────────────────────────
import { isOwner } from '../../lib/security.js';
import { loadStatusSettings, setAutoView, setAutoViewMode, setAutoViewEmoji } from '../../lib/statusAutoview.js';

export default async function autoviewCommand(sock, message, args) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant || jid;

    if (!isOwner(senderId)) {
        return sock.sendMessage(jid, {
            text: '❌ Only the bot owner can manage auto status view.',
        });
    }

    const action = args[0]?.toLowerCase();

    if (!action) {
        const current = loadStatusSettings();
        return sock.sendMessage(jid, {
            text: `📊 Auto status view is *${current.autoView ? 'ON' : 'OFF'}*\n` +
                `⚙️ Mode: *${current.mode.toUpperCase()}*\n` +
                `😀 Emoji: *${current.reactEmoji}*\n\n` +
                `Use:\n` +
                `• *.autoview on/off*\n` +
                `• *.autoview mode <silent|react>*\n` +
                `• *.autoview emoji <emoji>*`,
        });
    }

    if (action === 'mode') {
        const mode = (args[1] || '').toLowerCase();
        if (mode !== 'silent' && mode !== 'react') {
            return sock.sendMessage(jid, {
                text: '⚠️ Usage: *.autoview mode <silent|react>*',
            });
        }

        const updated = setAutoViewMode(mode);
        return sock.sendMessage(jid, {
            text: `✅ Auto-view mode set to *${updated.toUpperCase()}*`,
        });
    }

    if (action === 'emoji') {
        const emoji = args.slice(1).join(' ').trim();
        if (!emoji) {
            return sock.sendMessage(jid, {
                text: '⚠️ Usage: *.autoview emoji <emoji>*',
            });
        }

        const updatedEmoji = setAutoViewEmoji(emoji);
        return sock.sendMessage(jid, {
            text: `✅ Auto-view reaction emoji set to *${updatedEmoji}*`,
        });
    }

    if (action !== 'on' && action !== 'off') {
        return sock.sendMessage(jid, {
            text: '⚠️ Usage:\n*.autoview on/off*\n*.autoview mode <silent|react>*\n*.autoview emoji <emoji>*',
        });
    }

    const enabled = setAutoView(action === 'on');
    await sock.sendMessage(jid, {
        text: `✅ Auto status view is now *${enabled ? 'ON' : 'OFF'}*`,
    });
}
