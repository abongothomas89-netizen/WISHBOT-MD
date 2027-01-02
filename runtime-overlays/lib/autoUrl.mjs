const processedMessages = new Map();

function platformFor(value) {
    try {
        const hostname = new URL(value).hostname.toLowerCase().replace(/^www\./, '');
        if (hostname === 'tiktok.com' || hostname.endsWith('.tiktok.com')) return 'tiktok';
        if (hostname === 'instagram.com' || hostname.endsWith('.instagram.com')) return 'instagram';
        if (hostname === 'youtube.com' || hostname.endsWith('.youtube.com') || hostname === 'youtu.be') return 'youtube';
        if (hostname === 'facebook.com' || hostname.endsWith('.facebook.com') || hostname === 'fb.watch') return 'facebook';
        if (hostname === 'x.com' || hostname.endsWith('.x.com') || hostname === 'twitter.com' || hostname.endsWith('.twitter.com')) return 'twitter';
    } catch {}
    return null;
}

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
        return platformFor(url.href) ? url.href : null;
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
    const platform = platformFor(url);
    if (platform === 'tiktok') {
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

    const social = await import('./socialDownloader.js');
    if (platform === 'instagram') {
        const items = [];
        for (const media of (await social.resolveInstagram(url)).slice(0, 10)) {
            items.push({
                type: media.isVideo ? 'video' : 'image',
                data: await social.downloadBuffer(media.url),
            });
        }
        return { type: 'items', items };
    }
    if (platform === 'facebook') {
        const media = await social.resolveFacebook(url);
        return {
            type: 'video',
            data: await social.downloadBuffer(media.videoUrl),
            title: media.title,
        };
    }
    if (platform === 'twitter') {
        const media = await social.resolveTwitter(url);
        if (media.photo) {
            return { type: 'image', data: await social.downloadBuffer(media.photo), title: media.desc };
        }
        const videoUrl = media.video_hd || media.video_sd;
        if (!videoUrl) throw new Error('No video or image found in the X post');
        return { type: 'video', data: await social.downloadBuffer(videoUrl), title: media.desc };
    }
    if (platform === 'youtube') {
        const [{ novaDownload }, { resolveVideo }] = await Promise.all([
            import('./novaplayApi.js'),
            import('./ytDownloader.js'),
        ]);
        const info = await resolveVideo(url, {});
        const result = await novaDownload(
            `https://www.youtube.com/watch?v=${info.videoId}`,
            'video',
            360,
            120_000,
        );
        return { type: 'video', data: result.buffer, title: result.title || info.title };
    }
    throw new Error('Unsupported platform');
}

export async function handleAutoUrl(sock, msg) {
    if (!msg?.key?.remoteJid || msg.key.remoteJid === 'status@broadcast') return;
    const timestamp = msg.messageTimestamp
        ? Number(msg.messageTimestamp) * 1000
        : 0;
    if (timestamp > 0 && Date.now() - timestamp > 60_000) return;

    const url = supportedUrl(messageText(msg.message));
    if (!url || isDuplicate(msg)) return;

    const chatId = msg.key.remoteJid;
    try {
        await sock.sendMessage(chatId, { react: { text: '⏬', key: msg.key } }).catch(() => {});
        const download = await getDownload(url);
        if (download.type === 'images') {
            for (const imageUrl of download.urls) {
                await sock.sendMessage(chatId, { image: { url: imageUrl } }, { quoted: msg });
            }
            await sock.sendMessage(chatId, { react: { text: '✅', key: msg.key } }).catch(() => {});
            return;
        }
        if (download.type === 'items') {
            for (const item of download.items) {
                const message = item.type === 'video'
                    ? { video: item.data, mimetype: 'video/mp4' }
                    : { image: item.data };
                await sock.sendMessage(chatId, message, { quoted: msg });
            }
            await sock.sendMessage(chatId, { react: { text: '✅', key: msg.key } }).catch(() => {});
            return;
        }
        if (download.type === 'image') {
            await sock.sendMessage(chatId, {
                image: download.data,
                caption: download.title || '✅ DOWNLOADED',
            }, { quoted: msg });
            await sock.sendMessage(chatId, { react: { text: '✅', key: msg.key } }).catch(() => {});
            return;
        }
        await sock.sendMessage(chatId, {
            video: download.data ? download.data : { url: download.url },
            mimetype: download.data ? 'video/mp4' : undefined,
            caption: `${download.title || '✅ DOWNLOADED'}\n\n> WISHBOT-MD`,
        }, { quoted: msg });
        await sock.sendMessage(chatId, { react: { text: '✅', key: msg.key } }).catch(() => {});
    } catch (error) {
        console.error(`[AUTOURL] Download failed: ${error?.message || error}`);
        await sock.sendMessage(chatId, {
            text: '❌ Could not download that link. It may be private, unavailable, or unsupported.',
        }, { quoted: msg }).catch(() => {});
        await sock.sendMessage(chatId, { react: { text: '❌', key: msg.key } }).catch(() => {});
    }
}

export { platformFor, supportedUrl };
