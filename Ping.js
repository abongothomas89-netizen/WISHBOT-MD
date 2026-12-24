module.exports = {
  name: 'ping',
  async execute(sock, m) {
    const start = Date.now()
    await sock.sendMessage(m.key.remoteJid, { text: '🏓 Pong!' }, { quoted: m })
    const speed = Date.now() - start
    await sock.sendMessage(m.key.remoteJid, { text: `⚡ Speed: ${speed}ms\n✅ WISHBOT-MD Online!` }, { quoted: m })
  }
}
