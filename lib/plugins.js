// ─── lib/plugins.js — Dynamic Plugin Loader ─────────────────────────────────
import fs from 'fs/promises';
import fssync from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const PLUGIN_DIR = path.join(process.cwd(), 'plugins');

const registry = new Map();
const pluginFiles = new Map();
const cooldownStore = new Map();

let loaded = false;
let loadingPromise = null;

function normalizeCommand(cmd) {
    return String(cmd || '').trim().toLowerCase();
}

function normalizePluginDefinition(def, fileName) {
    if (!def || typeof def !== 'object') return null;

    const command = normalizeCommand(def.command);
    if (!command) return null;

    if (typeof def.execute !== 'function') return null;

    return {
        command,
        aliases: Array.isArray(def.aliases) ? def.aliases.map(normalizeCommand).filter(Boolean) : [],
        description: String(def.description || '').trim(),
        ownerOnly: Boolean(def.ownerOnly),
        groupOnly: Boolean(def.groupOnly),
        adminOnly: Boolean(def.adminOnly),
        cooldown: Number.isFinite(def.cooldown) ? Math.max(0, Number(def.cooldown)) : 0,
        execute: def.execute,
        pluginFile: fileName,
    };
}

async function importPluginFile(absPath) {
    const stat = await fs.stat(absPath);
    const url = `${pathToFileURL(absPath).href}?v=${stat.mtimeMs}`;
    return import(url);
}

function registerDefinition(def) {
    const commands = [def.command, ...def.aliases];
    for (const cmd of commands) {
        registry.set(cmd, def);
    }
}

export async function loadPlugins() {
    registry.clear();
    pluginFiles.clear();

    if (!fssync.existsSync(PLUGIN_DIR)) {
        loaded = true;
        return { files: 0, commands: 0 };
    }

    const entries = await fs.readdir(PLUGIN_DIR, { withFileTypes: true });
    const files = entries
        .filter((e) => e.isFile() && e.name.endsWith('.js'))
        .map((e) => e.name)
        .sort((a, b) => a.localeCompare(b));

    for (const fileName of files) {
        try {
            const absPath = path.join(PLUGIN_DIR, fileName);
            const mod = await importPluginFile(absPath);

            const raw =
                mod.default ??
                mod.plugins ??
                mod.commands ??
                [];

            const list = Array.isArray(raw) ? raw : [raw];
            const normalized = list
                .map((def) => normalizePluginDefinition(def, fileName))
                .filter(Boolean);

            if (normalized.length === 0) continue;

            pluginFiles.set(fileName, normalized);
            for (const def of normalized) {
                registerDefinition(def);
            }
        } catch (err) {
            console.error(`[PLUGIN LOAD ERROR] ${fileName}:`, err?.message || err);
        }
    }

    loaded = true;
    return { files: pluginFiles.size, commands: registry.size };
}

export async function ensurePluginsLoaded() {
    if (loaded) return;
    if (!loadingPromise) {
        loadingPromise = loadPlugins().finally(() => {
            loadingPromise = null;
        });
    }
    await loadingPromise;
}

export async function reloadPlugins() {
    loaded = false;
    await loadPlugins();
}

function getRemainingCooldown(userId, command, cooldownMs) {
    if (!cooldownMs) return 0;
    const key = `${userId}:${command}`;
    const last = cooldownStore.get(key) ?? 0;
    const remain = cooldownMs - (Date.now() - last);
    return remain > 0 ? remain : 0;
}

function setCommandCooldown(userId, command) {
    const key = `${userId}:${command}`;
    cooldownStore.set(key, Date.now());
}

export function getPluginSummaries() {
    const summaries = [];
    for (const [fileName, defs] of pluginFiles.entries()) {
        summaries.push({
            file: fileName,
            commands: defs.map((d) => d.command),
        });
    }
    return summaries.sort((a, b) => a.file.localeCompare(b.file));
}

export async function executePluginCommand(command, ctx) {
    await ensurePluginsLoaded();

    const cmd = normalizeCommand(command);
    const def = registry.get(cmd);
    if (!def) return false;

    if (def.ownerOnly && !ctx.isOwner) {
        await ctx.sock.sendMessage(ctx.jid, { text: '❌ This plugin command is owner-only.' });
        return true;
    }

    if (def.groupOnly && !ctx.isGroup) {
        await ctx.sock.sendMessage(ctx.jid, { text: '❌ This plugin command can only be used in groups.' });
        return true;
    }

    if (def.adminOnly) {
        if (!ctx.isGroup) {
            await ctx.sock.sendMessage(ctx.jid, { text: '❌ This plugin command requires group admin rights.' });
            return true;
        }

        const metadata = await ctx.sock.groupMetadata(ctx.jid);
        const me = metadata?.participants?.find((p) => p.id === ctx.senderId);
        const amAdmin = me?.admin === 'admin' || me?.admin === 'superadmin';
        if (!amAdmin && !ctx.isOwner) {
            await ctx.sock.sendMessage(ctx.jid, { text: '❌ You need to be a group admin to run this plugin command.' });
            return true;
        }
    }

    const remaining = getRemainingCooldown(ctx.senderId, def.command, def.cooldown);
    if (remaining > 0 && !ctx.isOwner) {
        await ctx.sock.sendMessage(ctx.jid, {
            text: `⏳ Please wait ${Math.ceil(remaining / 1000)}s before using this plugin command again.`,
        });
        return true;
    }

    try {
        await def.execute({ ...ctx, command: def.command });
        if (def.cooldown > 0) setCommandCooldown(ctx.senderId, def.command);
    } catch (err) {
        console.error(`[PLUGIN EXEC ERROR] ${def.command}:`, err?.message || err);
        await ctx.sock.sendMessage(ctx.jid, {
            text: `❌ Plugin command failed: ${err.message || 'unknown error'}`,
        });
    }

    return true;
}
