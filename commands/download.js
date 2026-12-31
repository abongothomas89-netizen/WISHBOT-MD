// WISHBOT-MD - URL Auto Download Command
// Usage: .dl <url>  OR  .url <url>  OR  .download <url>

const axios = require('axios');

module.exports = {
  name: 'download',
  alias: ['dl', 'url', 'urldl'],
  desc: 'Auto download any URL',
  category: 'Downloader',
  async execute(sock, m, args) {
    try {
      const url = args[0];
      if (!url) return m.reply('❌ Give me a URL!\n\nExample:\n.dl https://example.com/song.mp3');

      if (!url.startsWith('http')) return m.reply('❌ That is not a valid URL! Must start with http');

      await m.reply('⏳ Downloading... please wait...');

      const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 60000 });
      const contentType = res.headers['content-type'] || '';
      const buffer = Buffer.from(res.data);
      const fileName = url.split('/').pop().split('?')[0] || 'file';

      // Auto detect type
      if (contentType.includes('image')) {
        await sock.sendMessage(m.chat, { image: buffer, caption: `✅ Downloaded!\n📁 ${fileName}` }, { quoted: m });
      } else if (contentType.includes('video')) {
        await sock.sendMessage(m.chat, { video: buffer, caption: `✅ Downloaded!\n📁 ${fileName}` }, { quoted: m });
      } else if (contentType.includes('audio')) {
        await sock.sendMessage(m.chat, { audio: buffer, mimetype: 'audio/mp4', fileName: fileName }, { quoted: m });
      } else {
        await sock.sendMessage(m.chat, { document: buffer, fileName: fileName, mimetype: contentType }, { quoted: m });
      }

    } catch (e) {
      console.log(e);
      m.reply('❌ Failed to download!\nCheck URL is direct download link.');
    }
  }
}
