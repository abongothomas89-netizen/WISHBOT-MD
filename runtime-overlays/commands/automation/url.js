// WISHBOT-MD - URL DOWNLOAD
// .url <link> - .dl <link>

module.exports = {
  name: 'url',
  alias: ['dl', 'download', 'urlDl'],
  category: 'Downloader',
  desc: 'Download video/photo from URL',

  async execute(sock, m, args, { reply } = {}) {
    const send = reply || ((t) => m.reply(t));
    const url = (args && args[0]) || '';

    if (!url || !url.startsWith('http')) {
      return send('❌ Give URL!\n\nExample:\n.url https://vt.tiktok.com/xxx/');
    }

    try {
      await send('⏳ Downloading...');

      // TikTok / Shorts / Reels - use API
      if (url.includes('tiktok.com') || url.includes('vt.tiktok')) {
        const res = await fetch('https://api.tikwm.com/api/?url=' + encodeURIComponent(url));
        const json = await res.json();
        const data = json?.data;

        if (data?.play) {
          await sock.sendMessage(m.chat, {
            video: { url: data.play },
            caption: '✅ DOWNLOADED\n\n> WISHBOT-MD'
          }, { quoted: m });
          return;
        }
        if (data?.images && data.images.length > 0) {
          for (const img of data.images) {
            await sock.sendMessage(m.chat, { image: { url: img } }, { quoted: m });
          }
          return;
        }
        return send('❌ Failed to get TikTok video. Link maybe private.');
      }

      // Direct file link - image / video / doc
      const res2 = await fetch(url);
      if (!res2.ok) return send('❌ Link failed. Check link.');
      const buf = Buffer.from(await res2.arrayBuffer());
      const type = (res2.headers.get('content-type') || '').toLowerCase();

      if (type.includes('image')) {
        await sock.sendMessage(m.chat, { image: buf, caption: '✅ DOWNLOADED\n\n> WISHBOT-MD' }, { quoted: m });
      } else if (type.includes('video')) {
        await sock.sendMessage(m.chat, { video: buf, caption: '✅ DOWNLOADED\n\n> WISHBOT-MD' }, { quoted: m });
      } else if (type.includes('audio')) {
        await sock.sendMessage(m.chat, { audio: buf, mimetype: 'audio/mp4' }, { quoted: m });
      } else {
        await sock.sendMessage(m.chat, { document: buf, fileName: 'downloaded_file', caption: '✅ DOWNLOADED\n\n> WISHBOT-MD' }, { quoted: m });
      }

    } catch (e) {
      console.log('URL DL ERROR:', e);
      send('❌ Failed! Try another link.');
    }
  }
};
