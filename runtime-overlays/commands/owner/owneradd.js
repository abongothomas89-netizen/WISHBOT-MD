import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { downloadMediaMessage } from 'wolfsocket';
import {
    addBot,
    removeBot,
    loadRegistry,
    installFeature,
    removeFeature,
    broadcastFeature,
    restartAllBots,
} from '../../lib/ownerFeatureHub.js';

function findDocument(msg) {
    const content = msg?.message || {};
    return content.documentMessage
        || content.extendedTextMessage?.contextInfo?.quotedMessage?.documentMessage
        || content.imageMessage?.contextInfo?.quotedMessage?.documentMessage
        || null;
}

function buildSendResult(results) {
    if (!results.length) return 'No bot registry entries configured.';
    return results.map((result) => `${result.ok ? '✅' : '❌'} ${result.name}${result.error ? ` — ${result.error}` : ''}`).join('\n');
}

export default {
    name: 'owneradd',
    aliases: ['featureadd', 'botfeature'],
    description: 'Owner-only add, remove, and broadcast bot command features',
    category: 'owner',
    ownerOnly: true,
    usage: '.owneradd add <category>/<filename.js> <attach JS>',

    async execute(sock, msg, args, prefix, extra) {
        const chatId = msg.key.remoteJid;
        if (chatId.endsWith('@g.us') || chatId === 'status@broadcast') {
            return sock.sendMessage(chatId, { text: 'Use .owneradd only in your private DM.' }, { quoted: msg });
        }
        const isOwner = extra?.isOwner ? extra.isOwner() : !!msg.key.fromMe;
        if (!isOwner) return;

        const action = (args[0] || '').toLowerCase();
        if (!action || ['help', 'status', 'list'].includes(action)) {
            if (action === 'list') {
                const bots = loadRegistry();
                return sock.sendMessage(chatId, {
                    text: bots.length
                        ? `*BOT REGISTRY*\n\n${bots.map((bot, i) => `${i + 1}. ${bot.name} — ${bot.url}`).join('\n')}`
                        : '*BOT REGISTRY*\n\nNo bots configured.',
                }, { quoted: msg });
            }
            return sock.sendMessage(chatId, {
                text:
                    '*OWNER FEATURE MANAGER*\n\n'
                    + `${prefix}owneradd add <category>/<filename.js> — attach JS\n`
                    + `${prefix}owneradd remove <category>/<filename.js>\n`
                    + `${prefix}owneradd registry add <name> <url> <secret>\n`
                    + `${prefix}owneradd registry remove <name>\n`
                    + `${prefix}owneradd registry list\n`
                    + `${prefix}owneradd restart — restart this bot\n`
                    + `${prefix}owneradd restart all — restart registered bots`,
            }, { quoted: msg });
        }

        if (action === 'registry') {
            const sub = (args[1] || '').toLowerCase();
            if (sub === 'add') {
                const [, , name, url, ...secretParts] = args;
                const secret = secretParts.join(' ').trim();
                if (!name || !url || !secret) {
                    return sock.sendMessage(chatId, { text: `Usage: ${prefix}owneradd registry add <name> <url> <secret>` }, { quoted: msg });
                }
                try {
                    addBot(name, url, secret);
                    return sock.sendMessage(chatId, { text: `✅ Registered bot: ${name}` }, { quoted: msg });
                } catch (error) {
                    return sock.sendMessage(chatId, { text: `❌ ${error.message}` }, { quoted: msg });
                }
            }
            if (sub === 'remove') {
                const name = args[2];
                if (!name) return sock.sendMessage(chatId, { text: `Usage: ${prefix}owneradd registry remove <name>` }, { quoted: msg });
                removeBot(name);
                return sock.sendMessage(chatId, { text: `✅ Removed bot: ${name}` }, { quoted: msg });
            }
            if (sub === 'list') {
                const bots = loadRegistry();
                return sock.sendMessage(chatId, {
                    text: bots.length ? `*BOT REGISTRY*\n\n${bots.map((bot, i) => `${i + 1}. ${bot.name}`).join('\n')}` : 'No bots configured.',
                }, { quoted: msg });
            }
        }

        if (action === 'add') {
            const target = args[1];
            const document = findDocument(msg);
            if (!target || !document) {
                return sock.sendMessage(chatId, {
                    text: `Attach a .js file and use:\n${prefix}owneradd add <category>/<filename.js>\nExample: ${prefix}owneradd add utility/hello.js`,
                }, { quoted: msg });
            }
            if (!String(document.fileName || document.mimetype || '').toLowerCase().endsWith('.js')
                && document.mimetype !== 'text/javascript') {
                return sock.sendMessage(chatId, { text: '❌ Attachment must be a JavaScript .js file.' }, { quoted: msg });
            }
            try {
                const buffer = await downloadMediaMessage(
                    { key: msg.key, message: { documentMessage: document } },
                    'buffer',
                    {},
                    { reuploadRequest: sock?.updateMediaMessage },
                );
                const targetParts = target.replace(/\\/g, '/').split('/');
                const fileName = targetParts.pop();
                const category = targetParts.pop() || 'utility';
                const result = await installFeature(category, fileName, buffer);
                const code = buffer.toString('utf8');
                const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
                const broadcast = await broadcastFeature({ action: 'add', category, fileName, code, sha256 });
                return sock.sendMessage(chatId, {
                    text: `✅ Feature installed: ${result.name}\n\n*Registered bots:*\n${buildSendResult(broadcast)}`,
                }, { quoted: msg });
            } catch (error) {
                return sock.sendMessage(chatId, { text: `❌ Add failed: ${error.message}` }, { quoted: msg });
            }
        }

        if (action === 'remove') {
            const target = args[1];
            if (!target) return sock.sendMessage(chatId, { text: `Usage: ${prefix}owneradd remove <category>/<filename.js>` }, { quoted: msg });
            try {
                const targetParts = target.replace(/\\/g, '/').split('/');
                const fileName = targetParts.pop();
                const category = targetParts.pop() || 'utility';
                removeFeature(category, fileName);
                const broadcast = await broadcastFeature({ action: 'remove', category, fileName });
                return sock.sendMessage(chatId, {
                    text: `✅ Feature removed: ${category}/${fileName}\n\n*Registered bots:*\n${buildSendResult(broadcast)}`,
                }, { quoted: msg });
            } catch (error) {
                return sock.sendMessage(chatId, { text: `❌ Remove failed: ${error.message}` }, { quoted: msg });
            }
        }

        if (action === 'restart') {
            if ((args[1] || '').toLowerCase() === 'all') {
                const results = await restartAllBots();
                return sock.sendMessage(chatId, {
                    text: `*RESTART REQUESTS*\n\n${buildSendResult(results)}`,
                }, { quoted: msg });
            }
            await sock.sendMessage(chatId, { text: '🔄 Restarting this bot...' }, { quoted: msg });
            setTimeout(() => {
                if (typeof globalThis.preExitSave === 'function') {
                    try { globalThis.preExitSave(); } catch {}
                }
                process.exit(0);
            }, 500);
            return;
        }

        return sock.sendMessage(chatId, {
            text: `Unknown action. Use ${prefix}owneradd help`,
        }, { quoted: msg });
    },
};commands/christmas.js
