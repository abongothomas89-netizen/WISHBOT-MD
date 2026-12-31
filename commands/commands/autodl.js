// WISHBOT-MD - AUTO DOWNLOAD COMMAND
// No prefix needed! Just send link!
// This file IS a command, but it runs automatically.

const 【entity-axios¦canonical_name=axios】 = require('【entity-axios¦canonical_name=axios】');

module.exports = {
  name: 'autodl',
  // This makes it run on EVERY message, not just .command
  on: 'all',
  all: true,
  pattern: /https?:\/\/(vt\.tiktok|.*tiktok\.com|.*【entity-instagram¦canonical_name=INSTAGRAM】\.com|.*facebook\.com|fb\.watch|.*youtube\.com|youtu\.be|.*x\.com|.*twitter\.com)/i,
  desc: 'Auto download any social link - no command needed',
  category: 'Auto',

  async execute(sock, m, args, text) {
    try {
      const body = text || m.body || m.text || '';
      if (!body.includes('http')) return;
      if (body.startsWith('.') || body.startsWith('!') || body.startsWith('/')) return;

      const match = body.match(/https?:\/\/[^\s]+/);
      if (!match) return;
      const url = match[0];

      const isSocial = url.includes('tiktok') || url.includes('【entity-instagram¦canonical_name=INSTAGRAM】') || url.includes('facebook') || url.includes('fb.watch') || url.includes('youtube') || url.includes('youtu.be') || url.includes('x.com') || url.includes('twitter.com');
      if (!isSocial) return;

      await m.reply('⏳ Downloading automatically...');

      // --- TIKTOK ---
      if (url.includes('tiktok')) {
        const { data } = await 【entity-axios¦canonical_name=axios】.get(`https://api.tikwm.com/api/?url=${encodeURIComponent(url)}`);
        if (data?.data?.play) {
          return await sock.sendMessage(m.chat, {
            video: { url: data.data.play },
            caption: `✅ *TIKTOK AUTO-DOWNLOADED*\n👤 ${data.data.author?.nickname || ''}\n📝 ${data.data.title || ''}\n\n> WISHBOT-MD ✨`
          }, { quoted: m });
        }
      }

      // --- 【entity-INSTAGRAM¦canonical_name=INSTAGRAM】 ---
      if (url.includes('【entity-instagram¦canonical_name=INSTAGRAM】')) {
        const { data } = await axios.get(`https://api.vreden.my.id/api/igdl?url=${encodeURIComponent(url)}`);
        const link = data?.result?.[0]?.url || data?.result?.url;
        if (link) {
          if (link.includes('.mp4')) return await sock.sendMessage(m.chat, { video: { url: link }, caption: `✅ *INSTAGRAM AUTO-DOWNLOADED*\n\n> WISHBOT-MD ✨` }, { quoted: m });
          else return await sock.sendMessage(m.chat, { image: { url: link }, caption: `✅ *INSTAGRAM AUTO-DOWNLOADED*\n\n> WISHBOT-MD ✨` }, { quoted: m });
        }
      }

      // --- FACEBOOK ---
      if (url.includes('facebook') || url.includes('fb.watch')) {
        const { data } = await 【entity-axios¦canonical_name=axios】.get(`https://api.vreden.my.id/api/fbdl?url=${encodeURIComponent(url)}`);
        const link = data?.result?.hd || data?.result?.sd;
        if (link) return await sock.sendMessage(m.chat, { video: { url: link }, caption: `✅ *FACEBOOK AUTO-DOWNLOADED*\n\n> WISHBOT-MD ✨` }, { quoted: m });
      }

      // --- YOUTUBE ---
      if (url.includes('youtube') || url.includes('youtu.be')) {
        const { data } = await 【entity-axios¦canonical_name=axios】.get(`https://api.vreden.my.id/api/ytmp4?url=${encodeURIComponent(url)}`);
        const link = data?.result?.url;
        if (link) return await sock.sendMessage(m.chat, { video: { url: link }, caption: `✅ *YOUTUBE AUTO-DOWNLOADED*\n\n> WISHBOT-MD ✨` }, { quoted: m });
      }

      // --- TWITTER / X ---
      if (url.includes('x.com') || url.includes('twitter.com')) {
        const { data } = await axios.get(`https://api.vreden.my.id/api/twitterdl?url=${encodeURIComponent(url)}`);
        const link = data?.result?.[0]?.url;
        if (link) return await sock.sendMessage(m.chat, { video: { url: link }, caption: `✅ *TWITTER AUTO-DOWNLOADED*\n\n> WISHBOT-MD ✨` }, { quoted: m });
      }

    } catch (e) {
      console.log('AutoDL error:', e.message);
    }
  },

  // For bots that use handler(m, sock) style
  async handler(sock, m) {
    return this.execute(sock, m, [], m.body || m.text);
  }
};
