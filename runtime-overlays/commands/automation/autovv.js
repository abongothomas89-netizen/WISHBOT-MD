import fs from 'fs';
import path from 'path';
import { deepFindMedia, retrieveViewOnce } from '../../lib/viewOnce.js';

const CONFIG_PATH = path.join(process.cwd(), 'data', 'autovv_config.json');
const processedIds = new Set();

function loadConfig() {
    try {
        if (fs.existsSync(CONFIG_PATH)) {
            const config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
            return { enabled: !!config.enabled, updatedAt: config.updatedAt || null };
        }
    } catch {}
    return { enabled: false, updatedAt: null };
}

function saveConfig(enabled) {
    const config = { enabled, updatedAt: new Date().toISOString() };
    try {
        fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
        fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
    } catch (error) {
        console.error('[AUTOVV] config save failed:', error.message);
    }
    return config;
}

function ownerDmJid(extra) {
    const candidates = [
        extra?.OWNER_JID,
        extra?.OWNER_NUMBER ? `${String(extra.OWNER_NUMBER).replace(/\D/g, '')}@s.whatsapp.net` : null,
        process.env.OWNER_JID,
        process.env.OWNER_NUMBER ? `${String(process.env.OWNER_NUMBER).replace(/\D/g, '')}@s.whatsapp.net` : null,
    ];
    for (const jid of candidates) {
        if (jid && jid.includes('@')) {
            const [user, server] = jid.split('@');
            const cleanUser = user.split(':')[0];
            if (cleanUser) return `${cleanUser}@${server}`;
        }
    }
    return null;
}

function markProcessed(msg) {
    const id = msg?.key?.id;
    if (!id || processedIds.has(id)) return false;
    processedIds.add(id);
    if (processedIds.size > 500) {
        const oldIds = Array.from(processedIds).slice(-250);
        processedIds.clear();
        oldIds.forEach((oldId) => processedIds.add(oldId));
    }
    return true;
}

export async function handleAutoVV(sock, msg, extra) {
    if (!loadConfig().enabled) return false;
    const chatId = msg?.key?.remoteJid;
    if (!chatId || chatId.endsWith('@g.us') || chatId === 'status@broadcast') return false;
    if (msg?.key?.fromMe) return false;
    if (!markProcessed(msg)) return false;

    const info = deepFindMedia(msg?.message);
    if (!info?.viewOnce) return false;

    const ownerJid = ownerDmJid(extra);
    if (!ownerJid) {
        console.error('[AUTOVV] OWNER_JID or OWNER_NUMBER is not configured');
        return false;
    }

    const syntheticMsg = {
        key: { ...msg.key, remoteJid: chatId },
        message: {
            extendedTextMessage: {
                text: '',
                contextInfo: {
                    stanzaId: msg.key.id,
                    participant: msg.key.participant,
                    remoteJid: chatId,
                    quotedMessage: msg.message,
                },
            },
        },
        messageTimestamp: msg.messageTimestamp,
    };

    try {
        await retrieveViewOnce(sock, syntheticMsg, {
            targetJid: ownerJid,
            retrievedLine: '',
            quoted: false,
            store: extra?.store,
        });
        console.log(`[AUTOVV] forwarded view-once ${chatId} -> ${ownerJid}`);
        return true;
    } catch (error) {
        console.error(`[AUTOVV] forward failed: ${error?.message || error}`);
        return false;
    }
}

export default {
    name: 'autovv',
    aliases: ['autoviewonce', 'autoopenvv'],
    description: 'Automatically open incoming view-once media in DMs and forward it to the owner DM',
    category: 'automation',
    ownerOnly: true,
    usage: '.autovv on|off',

    async execute(sock, msg, args, prefix, extra) {
        const chatId = msg.key.remoteJid;
        const isOwner = extra?.isOwner ? extra.isOwner() : !!msg.key.fromMe;
        if (!isOwner) {
            return sock.sendMessage(chatId, {
                text: 'Owner only command.',
            }, { quoted: msg });
        }

        const action = args[0]?.toLowerCase();
        if (!action || !['on', 'off', 'enable', 'disable', 'status'].includes(action)) {
            const enabled = loadConfig().enabled;
            return sock.sendMessage(chatId, {
                text: `*AUTOVV*\n\nStatus: ${enabled ? 'ON' : 'OFF'}\n\n${prefix}autovv on - enable\n${prefix}autovv off - disable\n${prefix}autovv status - show status`,
            }, { quoted: msg });
        }

        if (action === 'status') {
            const enabled = loadConfig().enabled;
            return sock.sendMessage(chatId, {
                text: `Auto view-once in DMs is ${enabled ? '*ON*' : '*OFF*'}.`,
            }, { quoted: msg });
        }

        const enabled = ['on', 'enable'].includes(action);
        saveConfig(enabled);
        return sock.sendMessage(chatId, {
            text: enabled
                ? '*AUTOVV ENABLED*\n\nIncoming view-once photos, videos, and audio in DMs will be forwarded to your DM.'
                : '*AUTOVV DISABLED*\n\nIncoming view-once media will no longer be forwarded automatically.',
        }, { quoted: msg });
    },
};
