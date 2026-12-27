module.exports = {
  name: 'countdown',
  alias: ['newyear', '2027', 'nye'],
  desc: 'Happy New Year Countdown',
  async execute(sock, msg, args) {
    const jid = msg.key.remoteJid;
    const newYear = new Date('2027-01-01T00:00:00+03:00');
    const now = new Date();
    const diff = newYear - now;
    if (diff <= 0) {
      return await sock.sendMessage(jid, {
        text: `🎉 *HAPPY NEW YEAR 2027!* 🎉\n\n✨ From Othuoma Tech & WISHBOT-MD ✨\n\nMay 2027 bring you:\n💰 Money\n❤️ Love\n📚 Success\n🍀 Good Luck`
      });
    }
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const mins = Math.floor((diff / (1000 * 60)) % 60);
    const secs = Math.floor((diff / 1000) % 60);
    let text = `🎆 *HAPPY NEW YEAR COUNTDOWN* 🎆\n\n📅 *New Year 2027*\n⏳ *${days} Days* : *${hours} Hours* : *${mins} Mins* : *${secs} Secs* left!\n\n`;
    if (days === 0) text += `🔥 *TODAY IS NEW YEAR EVE!* Get Ready! 🥳🎉`;
    else if (days <= 5) text += `🔥 Almost There! ${days} Days To Go! 🥳`;
    else text += `✨ Get Ready For 2027!\n💚 Powered By WISHBOT-MD`;
    await sock.sendMessage(jid, { text: text });
  }
}
