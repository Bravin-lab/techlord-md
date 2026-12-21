// ─── handler/index.js ─────────────────────────────────────────────────────────
import config from '../config.js';
import { getSettings } from '../models/Settings.js';
import { isRateLimited, getCooldown, setCooldown, isOwner } from '../lib/security.js';
import { ensurePluginsLoaded, executePluginCommand } from '../lib/plugins.js';
import { checkLink } from '../commands/group/antilink.js';
import { checkSpam } from '../commands/group/antispam.js';
import { cacheMessage } from '../lib/cache.js';

// Handlers
import startCommand from '../commands/start.js';
import menuCommand from '../commands/system/menu.js';
import { pingCommand, aliveCommand, ownerCommand, myIdCommand } from '../commands/system/health.js';
import modeCommand from '../commands/system/mode.js';
import alwaysOnlineCommand from '../commands/system/presence.js';
import autoviewCommand from '../commands/system/autoview.js';
import pluginSystem from '../commands/system/plugins.js';
import genCookiesCommand from '../commands/system/gencookies.js';
import admin from '../commands/group/admin.js';
import warn from '../commands/group/warn.js';
import toggleFeature from '../commands/group/toggle.js';
import { aiCommand, summarizeCommand } from '../commands/ai/chat.js';
import aiProvider from '../commands/ai/provider.js';
import { translateCommand } from '../commands/ai/translate.js';
import { funCommand } from '../commands/fun/index.js';
import utility from '../commands/utility/index.js';
import reminder from '../commands/utility/reminder.js';
import media from '../commands/media/ytdl.js';
import socialdl from '../commands/media/socialdl.js';
import voice from '../commands/media/voice.js';
import { imgCommand } from '../commands/media/imgsearch.js';
import sticker from '../commands/media/sticker.js';
import viewOnce from '../commands/media/viewonce.js';

function parseCommand(text) {
    if (!text || !text.startsWith(config.prefix)) return null;
    const body = text.slice(config.prefix.length).trim();
    if (!body) return null;
    const args = body.split(/\s+/);
    const command = args.shift().toLowerCase();
    return { command, args };
}

export async function handleMessage(sock, message) {
    if (!message.message) return;
    const jid = message.key.remoteJid;
    const isGroup = jid.endsWith('@g.us');
    const senderId = isGroup ? message.key.participant : jid;

    // ── Pre-processing ───────────────────────────────────────────────────────
    cacheMessage(message);

    const text = message.message?.conversation ||
        message.message?.extendedTextMessage?.text ||
        message.message?.imageMessage?.caption ||
        message.message?.videoMessage?.caption || '';

    // ── Security & Automation ────────────────────────────────────────────────
    if (isGroup) {
        if (await checkLink(sock, message)) return;
        if (await checkSpam(sock, message)) return;
    }

    const parsed = parseCommand(text);
    if (parsed) {
        const { command, args } = parsed;

        await ensurePluginsLoaded();

        // Rate limiting (except for owner)
        if (!isOwner(senderId) && isRateLimited(senderId)) return;

        try {
            switch (command) {
                // System
                case 'start': await startCommand(sock, message); break;
                case 'menu': case 'help': await menuCommand(sock, message); break;
                case 'ping': await pingCommand(sock, message); break;
                case 'alive': await aliveCommand(sock, message); break;
                case 'owner': await ownerCommand(sock, message); break;
                case 'myid': await myIdCommand(sock, message); break;
                case 'mode': await modeCommand(sock, message, args); break;
                case 'alwaysonline': case 'online':
                    await alwaysOnlineCommand(sock, message, args);
                    break;
                case 'autoview': case 'status':
                    await autoviewCommand(sock, message, args);
                    break;
                case 'plugins':
                    await pluginSystem.pluginsCommand(sock, message);
                    break;
                case 'reloadplugins':
                    await pluginSystem.reloadPluginsCommand(sock, message);
                    break;
                case 'gencookies':
                    await genCookiesCommand(sock, message, args);
                    break;

                // Group
                case 'antilink': case 'antispam': case 'antidelete':
                case 'welcome': case 'goodbye':
                    await toggleFeature(sock, message, args, command);
                    break;

                case 'kick': await admin.kickCommand(sock, message); break;
                case 'promote': await admin.promoteCommand(sock, message); break;
                case 'demote': await admin.demoteCommand(sock, message); break;
                case 'tagall': case 'agall': await admin.tagallCommand(sock, message, args); break;
                case 'mute': await admin.muteCommand(sock, message); break;
                case 'unmute': await admin.unmuteCommand(sock, message); break;

                case 'warn': await warn.warnCommand(sock, message, args); break;
                case 'resetwarn': await warn.resetWarnCommand(sock, message); break;

                // AI
                case 'ai': await aiCommand(sock, message, args); break;
                case 'summarize': await summarizeCommand(sock, message); break;
                case 'aiprovider': await aiProvider(sock, message, args); break;
                case 'translate': await translateCommand(sock, message, args); break;

                // Media
                case 'play': await media.playCommand(sock, message, args); break;
                case 'video': await media.videoCommand(sock, message, args); break;
                case 'fb': case 'facebook': await socialdl.fbCommand(sock, message, args); break;
                case 'tiktok': await socialdl.tiktokCommand(sock, message, args); break;
                case 'ig': case 'instagram': await socialdl.igCommand(sock, message, args); break;
                case 'reel': case 'reels': await socialdl.reelCommand(sock, message, args); break;
                case 'img': await imgCommand(sock, message, args); break;
                case 'sticker': case 's': await sticker.stickerCommand(sock, message); break;
                case 'toimg': await sticker.toImgCommand(sock, message); break;
                case 'vv': case 'viewonce': await viewOnce.viewOnceRevealCommand(sock, message); break;
                case 'say': await voice.sayCommand(sock, message, args); break;
                case 'transcribe': await voice.transcribeCommand(sock, message); break;

                // Entertainment
                case 'joke': case 'quiz': case 'truth': case 'dare':
                case 'fact': case 'quote': case 'roll':
                    await funCommand(sock, message, command);
                    break;

                // Utility
                case 'weather': await utility.weatherCommand(sock, message, args); break;
                case 'calculate': await utility.calculateCommand(sock, message, args); break;
                case 'time': await utility.timeCommand(sock, message, args); break;
                case 'poll': await utility.pollCommand(sock, message, args); break;
                case 'remind': case 'reminder': await reminder.reminderCommand(sock, message, args); break;

                // Dynamic plugin commands
                default: {
                    await executePluginCommand(command, {
                        sock,
                        message,
                        args,
                        text,
                        jid,
                        isGroup,
                        senderId,
                        isOwner: isOwner(senderId),
                        config,
                    });
                    break;
                }
            }
        } catch (err) {
            console.error(`[ROUTE ERROR - ${command}]`, err);
        }
    }
}
