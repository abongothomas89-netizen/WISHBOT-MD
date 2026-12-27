const { cmd } = require('../command');

cmd({
  pattern: "newyear",
  alias: ["happynewyear", "2027"],
  desc: "Send Happy New Year Wishes",
  category: "fun",
  react: "🎆",
  filename: __filename
},
async (conn, mek, m, { from, reply }) => {

  const msg = `🎆 *HAPPY NEW YEAR 2027!* 🎆

👑 *From: WISHKING*
🤖 *Bot: WISHBOT-MD*

✨ May this year bring you Money, Love, Success & Good Health!

🥳 *WISHKING Wishes You A Happy New Year!*

> Type .menu to see my commands`;

  await conn.sendMessage(from, { 
    image: { url: "https://i.ibb.co/YourWISHKINGPic.jpg" },
    caption: msg 
  }, { quoted: mek });

});
