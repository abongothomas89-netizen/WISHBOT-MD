import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAutoUrl, platformFor, supportedUrl } from '../runtime-overlays/lib/autoUrl.mjs';

test('routes supported URLs to the platform-specific downloader', () => {
    assert.equal(platformFor('https://www.instagram.com/reel/abc/'), 'instagram');
    assert.equal(platformFor('https://m.facebook.com/watch/?v=123'), 'facebook');
    assert.equal(platformFor('https://x.com/user/status/123'), 'twitter');
    assert.equal(platformFor('https://youtu.be/example'), 'youtube');
    assert.equal(platformFor('https://facebook.com.attacker.invalid/video'), null);
});

test('accepts supported social media URLs and rejects lookalike hosts', () => {
    assert.equal(supportedUrl('Watch https://www.tiktok.com/@user/video/1'), 'https://www.tiktok.com/@user/video/1');
    assert.equal(supportedUrl('https://youtu.be/example'), 'https://youtu.be/example');
    assert.equal(supportedUrl('https://notinstagram.com/video'), null);
    assert.equal(supportedUrl('https://example.com/?next=https://youtube.com/watch'), null);
});

test('strips trailing punctuation from a supported URL', () => {
    assert.equal(supportedUrl('Link: https://x.com/user/status/123.'), 'https://x.com/user/status/123');
});

test('automatically downloads supported links once and ignores bot messages', async () => {
    const originalFetch = globalThis.fetch;
    const calls = [];
    globalThis.fetch = async (url) => {
        calls.push(url);
        return {
            ok: true,
            json: async () => ({ data: { play: 'https://media.example/video.mp4', title: 'Clip' } }),
        };
    };
    const sent = [];
    const sock = { sendMessage: async (...args) => sent.push(args) };
    const msg = {
        key: { remoteJid: 'group@g.us', id: 'auto-url-test' },
        message: { extendedTextMessage: { text: 'https://www.tiktok.com/@user/video/1' } },
    };

    try {
        await handleAutoUrl(sock, { ...msg, key: { ...msg.key, fromMe: true } });
        await handleAutoUrl(sock, msg);
        await handleAutoUrl(sock, msg);
    } finally {
        globalThis.fetch = originalFetch;
    }

    assert.equal(calls.length, 1);
    assert.equal(sent.length, 2);
    assert.ok(sent[1][1].video);
});
