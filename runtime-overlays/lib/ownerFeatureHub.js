import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);
const ROOT = process.cwd();
const REGISTRY_PATH = path.join(ROOT, 'data', 'owner_feature_registry.json');
const UPDATE_SECRET = () => process.env.OWNER_FEATURE_SECRET || '';

function safeFileName(category, fileName) {
    const cleanCategory = String(category || 'owner').replace(/[^a-zA-Z0-9_-]/g, '');
    let cleanName = path.basename(String(fileName || '').replace(/\\/g, '/'));
    if (!cleanName.endsWith('.js')) cleanName += '.js';
    if (!cleanCategory || cleanCategory === '.' || cleanCategory === '..') throw new Error('Invalid category');
    if (!/^[-a-zA-Z0-9_.]+\.js$/.test(cleanName)) throw new Error('Filename must contain letters, numbers, dots, underscores, or hyphens');
    return { rel: path.join('commands', cleanCategory, cleanName), category: cleanCategory, fileName: cleanName };
}

export function loadRegistry() {
    try {
        if (fs.existsSync(REGISTRY_PATH)) {
            const value = JSON.parse(fs.readFileSync(REGISTRY_PATH, 'utf8'));
            if (Array.isArray(value.bots)) return value.bots;
        }
    } catch {}
    return [];
}

export function saveRegistry(bots) {
    fs.mkdirSync(path.dirname(REGISTRY_PATH), { recursive: true });
    fs.writeFileSync(REGISTRY_PATH, JSON.stringify({ bots }, null, 2), { mode: 0o600 });
}

export function addBot(name, url, secret) {
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('Bot name is required');
    let parsed;
    try { parsed = new URL(url); } catch { throw new Error('Invalid bot URL'); }
    if (!['https:', 'http:'].includes(parsed.protocol)) throw new Error('Bot URL must use http or https');
    if (!secret) throw new Error('Bot secret is required');
    const bots = loadRegistry().filter((bot) => bot.name !== cleanName);
    bots.push({ name: cleanName, url: parsed.toString(), secret });
    saveRegistry(bots);
    return bots;
}

export function removeBot(name) {
    const bots = loadRegistry().filter((bot) => bot.name !== name);
    saveRegistry(bots);
    return bots;
}

export function resolveFeaturePath(category, fileName) {
    const { rel } = safeFileName(category, fileName);
    return path.resolve(ROOT, rel);
}

export async function installFeature(category, fileName, code) {
    const { rel, category: cleanCategory, fileName: cleanName } = safeFileName(category, fileName);
    const target = path.resolve(ROOT, rel);
    if (!target.startsWith(path.resolve(ROOT, 'commands') + path.sep)) throw new Error('Invalid command path');
    if (!Buffer.isBuffer(code) && typeof code !== 'string') throw new Error('Feature code is required');
    const buffer = Buffer.isBuffer(code) ? code : Buffer.from(code);
    if (!buffer.length) throw new Error('Feature file is empty');
    if (buffer.length > 250 * 1024) throw new Error('Feature file exceeds 250 KB');

    fs.mkdirSync(path.dirname(target), { recursive: true });
    const backup = target.endsWith('.js') ? `${target}.bak-${Date.now()}` : `${target}.bak`;
    if (fs.existsSync(target)) fs.copyFileSync(target, backup);

    try {
        fs.writeFileSync(target, buffer);
        await execAsync(`node --check ${JSON.stringify(target)}`, { timeout: 10000 });
        const url = `file://${target}?update=${Date.now()}`;
        const imported = await import(url);
        const command = imported.default || imported;
        if (!command?.name || typeof command.execute !== 'function') {
            throw new Error('Feature must export a default command with name and execute');
        }
        command.category = cleanCategory;
        if (globalThis.commandsMap instanceof Map) {
            globalThis.commandsMap.set(String(command.name).toLowerCase(), command);
            const aliases = Array.isArray(command.alias) ? command.alias : Array.isArray(command.aliases) ? command.aliases : [];
            aliases.forEach((alias) => globalThis.commandsMap.set(String(alias).toLowerCase(), command));
        }
        return { target: rel, name: command.name, aliases: Array.isArray(command.alias) ? command.alias : [] };
    } catch (error) {
        if (fs.existsSync(backup)) fs.copyFileSync(backup, target);
        else if (fs.existsSync(target)) fs.unlinkSync(target);
        throw error;
    } finally {
        if (fs.existsSync(backup) && fs.readdirSync(path.dirname(backup)).length) {
            fs.unlinkSync(backup);
        }
    }
}

export function removeFeature(category, fileName) {
    const target = resolveFeaturePath(category, fileName);
    if (!fs.existsSync(target)) throw new Error('Feature file not found');
    fs.unlinkSync(target);
    if (globalThis.commandsMap instanceof Map) {
        for (const [name, command] of globalThis.commandsMap.entries()) {
            if (String(name).includes(path.basename(target, '.js').toLowerCase())) {
                globalThis.commandsMap.delete(name);
            }
        }
    }
    return target;
}

export function timingSafeSecret(reqSecret) {
    const expected = UPDATE_SECRET();
    if (!expected || !reqSecret) return false;
    const a = Buffer.from(String(reqSecret));
    const b = Buffer.from(expected);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function broadcastFeature(payload) {
    const bots = loadRegistry();
    if (!bots.length) return [];
    const results = await Promise.allSettled(bots.map(async (bot) => {
        const body = {
            action: payload.action,
            fileName: payload.fileName,
            category: payload.category,
            code: payload.code ? Buffer.from(payload.code, 'utf8').toString('base64') : null,
            sha256: payload.sha256 || null,
        };
        const response = await fetch(`${bot.url.replace(/\/$/, '')}/api/owner/features`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${bot.secret}`,
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(15000),
        });
        const text = await response.text();
        if (!response.ok) throw new Error(`HTTP ${response.status}: ${text.slice(0, 200)}`);
        return { name: bot.name, ok: true, response: text };
    }));
    return results.map((result, index) => result.status === 'fulfilled'
        ? result.value
        : { name: bots[index]?.name || `bot-${index + 1}`, ok: false, error: result.reason?.message || 'Failed' });
}

export async function restartAllBots() {
    const bots = loadRegistry();
    if (!bots.length) return [];
    const results = await Promise.allSettled(bots.map(async (bot) => {
        const response = await fetch(`${bot.url.replace(/\/$/, '')}/api/owner/features`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${bot.secret}` },
            body: JSON.stringify({ action: 'restart' }),
            signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return { name: bot.name, ok: true };
    }));
    return results.map((result, index) => result.status === 'fulfilled'
        ? result.value
        : { name: bots[index]?.name || `bot-${index + 1}`, ok: false, error: result.reason?.message || 'Failed' });
}
