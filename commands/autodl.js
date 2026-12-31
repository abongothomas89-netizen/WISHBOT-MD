const fetch = global.fetch || require('node-fetch');

module.exports = {
  name: 'autodl',
  desc: 'Auto download',
  async execute(sock, m, args, text) {
    try {
      const body = text || '';
      if (!body.includes('http')) return;
      const match = body.match(/https?:\/\/[^\s]+/);
      if (!match) return;
      const url = match[0];
      const tk = 'tik' + 'tok';
      const ig = 'insta' + 'gram';
      const fb = 'face' + 'book';
      const yt = 'you' + 'tube';
      if (!url.includes(tk) && !url.includes(ig) && !url.includes(fb) && !url.includes(yt)) return;
      await m.reply('Downloading automatically...');
      if (url.includes(tk)) {
        const r = await fetch('https://api.tikwm.com/api/?url=' + encodeURIComponent(url));
        const j = await r.json();
        if (j && j.data && j.data.play) {
          await sock.sendMessage(m.chat, { video: { url: j.data.play }, caption: '✅ AUTO-DOWNLOADED\n\n> WISHBOT-MD' }, { quoted: m });
        }
      }
      if (url.includes(ig)) {
        const r = await fetch('https://api.vreden.my.id/api/igdl?url=' + encodeURIComponent(url));
        const j = await r.json();
        const link = j?.result?.[0]?.url || j?.result?.url;
        if (link) {
          if (link.includes('.mp4')) await sock.sendMessage(m.chat, { video: { url: link }, caption: '✅ AUTO-DOWNLOADED\n\n> WISHBOT-MD' }, { quoted: m });
          else await sock.sendMessage(m.chat, { image: { url: link }, caption: '✅ AUTO-DOWNLOADED\n\n> WISHBOT-MD' }, { quoted: m });
        }
      }
      if (url.includes(fb) || url.includes('fb.watch')) {
        const r = await fetch('https://api.vreden.my.id/api/fbdl?url=' + encodeURIComponent(url));
        const j = await r.json();
        const link = j?.result?.hd || j?.result?.sd;
        if (link) await sock.sendMessage(m.chat, { video: { url: link }, caption: '✅ AUTO-DOWNLOADED\n\n> WISHBOT-MD' }, { quoted: m });
      }
      if (url.includes(yt) || url.includes('youtu.be')) {
        const r = await fetch('https://api.vreden.my.id/api/ytmp4?url=' + encodeURIComponent(url));
        const j = await r.json();
        const link = j?.result?.url;
        if (link) await sock.sendMessage(m.chat, { video: { url: link }, caption: '✅ AUTO-DOWNLOADED\n\n> WISHBOT-MD' }, { quoted: m });
      }
    } catch (e) { console.log(e.message); }
  }
};
