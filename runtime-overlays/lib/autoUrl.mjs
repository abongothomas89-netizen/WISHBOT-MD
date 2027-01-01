const SUPPORTED_HOSTS = new Set([
    'tiktok.com',
    'instagram.com',
    'youtube.com',
    'youtu.be',
    'facebook.com',
    'fb.watch',
    'x.com',
    'twitter.com',
]);

const processedMessages = new Map();

function messageText(message) {
    if (!message || typeof message !== 'object') return '';
    const text = [
        message.conversation,
        message.extendedTextMessage?.text,
        message.imageMessage?.caption,
        message.videoMessage?.caption,
        message.documentMessage?.caption,
    ].find((value) => typeof value === 'string' && value.trim());
    if (text) return text;

    for (const key of [
        'ephemeralMessage',
        'viewOnceMessage',
        'viewOnceMessageV2',
        'viewOnceMessageV2Extension',
        'documentWithCaptionMessage',
        'editedMessage',
    ]) {
        const nested = message[key]?.message;
        const nestedText = messageText(nested);
        if (nestedText) return nestedText;
    }
    return '';
}

function supportedUrl(text) {
    const match = text.match(/https?:\/\/[^\s<>"']+/i);
    if (!match) return null;

    const rawUrl = match[0].replace(/[),.!?;:]+$/, '');
    try {
        const url = new URL(rawUrl);
        const hostname = url.hostname.toLowerCase().replace(/^www\./, '');
        const supported = [...SUPPORTED_HOSTS].some(
            (host) => hostname === host || hostname.endsWith(`.${host}`),
        );
        return supported ? url.href : null;
    } catch {
        return null;
    }
}

function isDuplicate(msg) {
    const id = msg.key?.id;
    if (!id) return false;

    const now = Date.now();
    for (const [key, seenAt] of processedMessages) {
        if (now - seenAt > 120_000) processedMessages.delete(key);
    }
    const key = `${msg.key.remoteJid || ''}:${id}`;
    if (processedMessages.has(key)) return true;
    processedMessages.set(key, now);
    return false;
}

async function getDownload(url) {
    if (new URL(url).hostname.toLowerCase().endsWith('tiktok.com')) {
        const response = await fetch(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}`, {
            signal: AbortSignal.timeout(30_000),
        });
        if (!response.ok) throw new Error(`TikTok service returned HTTP ${response.status}`);
        const result = await response.json();
        const data = result?.data;
        if (data?.play) return { type: 'video', url: data.play, title: data.title };
        if (Array.isArray(data?.images) && data.images.length) {
            return { type: 'images', urls: data.images.slice(0, 10) };
        }
        throw new Error('TikTok media was not available');
    }

    const response = await fetch(
        `https://api.siputzx.my.id/api/d/ytmp4?url=${encodeURIComponent(url)}`,
        { signal: AbortSignal.timeout(30_000) },
    );
    if (!response.ok) throw new Error(`Download service returned HTTP ${response.status}`);
    const result = await response.json();
    const mediaUrl = result?.data?.dl || result?.data?.url || result?.result?.url;
    if (!mediaUrl) throw new Error('No downloadable media was returned');
    return { type: 'video', url: mediaUrl, title: result?.data?.title };
}

export async function handleAutoUrl(sock, msg) {
    if (!msg?.key?.remoteJid || msg.key.fromMe || msg.key.remoteJid === 'status@broadcast' || isDuplicate(msg)) return;

    const url = supportedUrl(messageText(msg.message));
    if (!url) return;

    const chatId = msg.key.remoteJid;
    await sock.sendMessage(chatId, { text: '⏬ Downloading shared media...' }, { quoted: msg });
    try {
        const download = await getDownload(url);
        if (download.type === 'images') {
            for (const imageUrl of download.urls) {
                await sock.sendMessage(chatId, { image: { url: imageUrl } }, { quoted: msg });
            }
            return;
        }
        await sock.sendMessage(chatId, {
            video: { url: download.url },
            caption: `${download.title || '✅ DOWNLOADED'}\n\n> WISHBOT-MD`,
        }, { quoted: msg });
    } catch (error) {
        console.error(`[AUTOURL] Download failed: ${error?.message || error}`);
        await sock.sendMessage(chatId, {
            text: '❌ Could not download that link. It may be private, unavailable, or unsupported.',
        }, { quoted: msg });
    }
}

export { supportedUrl };
