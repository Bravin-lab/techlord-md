// ─── commands/system/plugins.js ──────────────────────────────────────────────
import { getPluginSummaries, reloadPlugins } from '../../lib/plugins.js';
import { isOwner } from '../../lib/security.js';

export async function pluginsCommand(sock, message) {
    const jid = message.key.remoteJid;
    const summaries = getPluginSummaries();

    if (summaries.length === 0) {
        return sock.sendMessage(jid, {
            text: '🧩 No plugins loaded. Add .js files in the plugins/ folder.',
        });
    }

    const lines = summaries.map((s) => `• ${s.file}: ${s.commands.map((c) => `.${c}`).join(', ')}`);

    await sock.sendMessage(jid, {
        text: `🧩 *Loaded Plugins*\n\n${lines.join('\n')}`,
    });
}

export async function reloadPluginsCommand(sock, message) {
    const jid = message.key.remoteJid;
    const senderId = message.key.participant || jid;

    if (!isOwner(senderId)) {
        return sock.sendMessage(jid, {
            text: '❌ Only the bot owner can reload plugins.',
        });
    }

    await reloadPlugins();
    const summaries = getPluginSummaries();

    await sock.sendMessage(jid, {
        text: `✅ Plugins reloaded. Files: ${summaries.length}`,
    });
}

export default { pluginsCommand, reloadPluginsCommand };
