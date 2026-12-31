const 【entity-axios¦canonical_name=axios】 = require('【entity-axios¦canonical_name=axios】');

module.exports = {
  name: 'autodl',
  on: 'all',
  all: true,
  desc: 'Auto download any social link',
  category: 'Auto',
  async execute(sock, m, args, text) {
    try {
      const body = text || m.body || '';
      if (!body.includes('http')) return;
      if (body.startsWith('.') || body.startsWith('!')) return;
      const match = body.match(/https?:\/\/[^\s]+/);
      if (!match) return;
      const url = match[0];
      if (!url.includes('tiktok') && !url.includes('instagram') && !url.includes('facebook') && !url.includes('fb.watch') && !url.includes('youtube') && !url.includes('youtu.be')) return;
      await m.reply('⏳ Downloading automatically...');
      if (url.includes('tiktok')) {
        const { data } = await axios.get('https://api.tikwm.com/api/?url=' + encodeURIComponent(url));
        if (data && data.data && data.data.play) {
          return await sock.sendMessage(m.chat, { video: { url: data.data.play }, caption: '✅ *TIKTOK AUTO-DOWNLOADED*\n\n> WISHBOT-MD ✨' }, { quoted: m });
        }
      }
      if (url.includes('instagram')) {
        const { data } = await axios.get('https://api.vreden.my.id/api/igdl?url=' + encodeURIComponent(url));
        const link = data?.result?.[0]?.url || data?.result?.url;
        if (link) {
          if (link.includes('.mp4')) return await sock.sendMessage(m.chat, { video: { url: link }, caption: '✅ *INSTAGRAM AUTO-DOWNLOADED*\n\n> WISHBOT-MD ✨' }, { quoted: m });
          else return await sock.sendMessage(m.chat, { image: { url: link }, caption: '✅ *INSTAGRAM AUTO-DOWNLOADED*\n\n> WISHBOT-MD ✨' }, { quoted: m });
        }
      }
      if (url.includes('facebook') || url.includes('fb.watch')) {
        const { data } = await axios.get('https://api.vreden.my.id/api/fbdl?url=' + encodeURIComponent(url));
        const link = data?.result?.hd || data?.result?.sd;
        if (link) return await sock.sendMessage(m.chat, { video: { url: link }, caption: '✅ *FACEBOOK AUTO-DOWNLOADED*\n\n> WISHBOT-MD ✨' }, { quoted: m });
      }
      if (url.includes('youtube') || url.includes('youtu.be')) {
        const { data } = await axios.get('https://api.vreden.my.id/api/ytmp4?url=' + encodeURIComponent(url));
        const link = data?.result?.url;
        if (link) return await sock.sendMessage(m.chat, { video: { url: link }, caption: '✅ *YOUTUBE AUTO-DOWNLOADED*\n\n> WISHBOT-MD ✨' }, { quoted: m });
      }
    } catch (e) {
      console.log('AutoDL error:', e.message);
    }
  },
  async handler(sock, m) {
    return this.execute(sock, m, [], m.body || '');
  }
};
