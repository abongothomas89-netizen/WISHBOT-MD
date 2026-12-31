const axios = require('axios');

async function autodl(sock, m, text) {
  const url = (text || '').match(/https?:\/\/[^\s]+/)?.[0];
  if (!url) return false;
  if (!/tiktok\.com|instagram\.com|youtube\.com|youtu\.be|facebook\.com|fb\.watch|x\.com|twitter\.com/.test(url)) return false;

  const from = m.key.remoteJid;
  await sock.sendMessage(from, { text: 'Downloading...' }, { quoted: m });

  try {
    let videoUrl, title = 'Downloaded by WISHBOT-MD';

    if (url.includes('tiktok.com')) {
      const { data } = await axios.get('https://www.tikwm.com/api/?url=' + encodeURIComponent(url));
      videoUrl = data.data.play;
      title = data.data.title || title;
    } else {
      const { data } = await axios.get('https://api.siputzx.my.id/api/d/ytmp4?url=' + encodeURIComponent(url));
      videoUrl = data.data?.dl || data.data?.url || data.result?.url;
      title = data.data?.title || title;
    }

    if (!videoUrl) throw new Error('No video found');
    await sock.sendMessage(from, { video: { url: videoUrl }, caption: title }, { quoted: m });
  } catch (e) {
    await sock.sendMessage(from, { text: 'Download failed. Link may be private or unsupported.' }, { quoted: m });
  }
  return true;
}

module.exports = autodl;
module.exports.name = 'autodl';
module.exports.execute = autodl;
