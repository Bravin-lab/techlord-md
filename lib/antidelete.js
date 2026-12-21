// ─── lib/antidelete.js — Restore messages deleted "for everyone" ─────────────
import config from '../config.js';
import { getGroup } from '../models/Group.js';
import { getSettings } from '../models/Settings.js';
import { getCachedMessage, removeCachedMessage, getMetadata } from './cache.js';

const STUB_REVOKE = 1; // proto.WebMessageInfo.StubType.REVOKE

const defaultDeps = { getGroup, getSettings, getCachedMessage, removeCachedMessage, getMetadata, config };

/** "2547xxx:12@s.whatsapp.net" -> "2547xxx" */
const num = (jid) => String(jid || '').split('@')[0].split(':')[0];

function ownerJid(cfg) {
    const first = String(cfg.ownerNumber || '').split(',')[0].replace(/[^0-9]/g, '');
    return first ? `${first}@s.whatsapp.net` : null;
}

/**
 * Handle a Baileys `messages.update` batch and restore deleted messages.
 * Group chats use the per-group switch; private chats use the global switch.
 * Destination (settings.antideleteDest): 'chat' = same chat, 'owner' = private copy to the owner.
 */
export async function handleRevokeUpdates(sock, updates, deps = defaultDeps) {
    for (const { key, update: msgUpdate } of updates) {
        try {
            const protocolMsg = msgUpdate?.message?.protocolMessage;
            // Only genuine deletions: message === null (Baileys' revoke event), stub type REVOKE,
            // or a protocol REVOKE. (Group events such as add/remove/subject are NOT deletions.)
            const isRevoke = msgUpdate?.message === null
                || msgUpdate?.messageStubType === STUB_REVOKE
                || protocolMsg?.type === 0;
            if (!isRevoke) continue;

            const jid = protocolMsg?.key?.remoteJid || key.remoteJid;
            if (!jid || jid === 'status@broadcast') continue;
            const isGroup = jid.endsWith('@g.us');
            const targetId = protocolMsg?.key?.id || key.id;

            const settings = await deps.getSettings();
            const enabled = isGroup ? (await deps.getGroup(jid))?.antidelete : settings?.antidelete;
            if (!enabled) continue;

            let cached = await deps.getCachedMessage(jid, targetId);
            const fallbackJid = key.remoteJid;
            if (!cached && fallbackJid && fallbackJid !== jid) {
                cached = await deps.getCachedMessage(fallbackJid, targetId);
            }
            if (!cached) {
                console.log(`[ANTIDELETE] Deleted message ${targetId} was not in the cache (sent before the bot saw it?)`);
                continue;
            }
            if (cached.key?.fromMe) continue; // the bot account's own messages: nothing to restore

            const author = cached.key.participant || cached.key.remoteJid;
            const deleter = msgUpdate?.key?.participant || (!isGroup ? msgUpdate?.key?.remoteJid : null);
            const deletedByOther = isGroup && deleter && num(deleter) !== num(author);

            const toOwner = settings?.antideleteDest === 'owner';
            const dest = toOwner ? ownerJid(deps.config) : jid;
            if (!dest) continue;

            const mentions = [author];
            if (deletedByOther) mentions.push(deleter);

            let header;
            if (toOwner) {
                let chatLabel = 'Private chat';
                if (isGroup) {
                    const meta = await deps.getMetadata(sock, jid);
                    chatLabel = meta?.subject ? `Group: ${meta.subject}` : `Group: ${jid}`;
                }
                header = `🔒 *DELETED MESSAGE (private copy)*\n\n💬 *Chat:* ${chatLabel}\n`;
            } else {
                header = `⚠️ *DELETED MESSAGE DETECTED* ⚠️\n\n`;
            }
            header += `👤 *Sent by:* @${num(author)}\n`;
            if (deletedByOther) header += `🗑️ *Deleted by:* @${num(deleter)}\n`;
            header += toOwner ? `\n_Restoring content below..._` : `🕒 *Status:* Restored by ${deps.config.botName || 'TECHLORDS'}\n\n_Restoring content below..._`;

            await sock.sendMessage(dest, { text: header, mentions });
            try {
                await sock.sendMessage(dest, { forward: cached });
            } catch (err) {
                console.error('[ANTIDELETE] Could not forward content:', err?.message || err);
                await sock.sendMessage(dest, { text: '⚠️ The original attachment is no longer available, so only the notice could be restored.' });
            }

            await deps.removeCachedMessage(jid, targetId);
            if (fallbackJid && fallbackJid !== jid) await deps.removeCachedMessage(fallbackJid, targetId);
        } catch (err) {
            console.error('[ANTIDELETE] Error:', err?.message || err);
        }
    }
}

export default { handleRevokeUpdates };
