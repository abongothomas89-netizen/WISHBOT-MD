import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile as execFileCallback } from 'node:child_process';
import { promisify } from 'node:util';

const execFile = promisify(execFileCallback);
const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const MIME_EXTENSIONS = {
  'audio/aac': '.aac',
  'audio/mp4': '.m4a',
  'audio/mpeg': '.mp3',
  'audio/ogg': '.ogg',
  'audio/wav': '.wav',
  'audio/webm': '.webm',
  'audio/x-m4a': '.m4a',
  'audio/x-wav': '.wav',
};

function unwrap(content) {
  let current = content || {};
  for (let i = 0; i < 5; i++) {
    const inner = current.ephemeralMessage?.message || current.viewOnceMessage?.message
      || current.viewOnceMessageV2?.message || current.viewOnceMessageV2Extension?.message
      || current.deviceSentMessage?.message;
    if (!inner) break;
    current = inner;
  }
  return current;
}

export function findAudioMedia(message) {
  const own = unwrap(message?.message);
  const pick = (content) => {
    if (content.audioMessage) return { media: content.audioMessage };
    const document = content.documentMessage;
    if (document && /^audio\//i.test(document.mimetype || '')) return { media: document };
    return null;
  };

  const direct = pick(own);
  if (direct) return direct;

  for (const node of Object.values(own)) {
    const context = node?.contextInfo;
    if (!context?.quotedMessage) continue;
    const quoted = pick(unwrap(context.quotedMessage));
    if (quoted) return { ...quoted, contextInfo: context };
  }
  return null;
}

export async function convertAudio(buffer, mimeType, ffmpegPath = 'ffmpeg', runFile = execFile) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'wishbot-sound-sticker-'));
  const inputPath = path.join(directory, `input${MIME_EXTENSIONS[mimeType] || '.bin'}`);
  const stickerPath = path.join(directory, 'waveform.webp');
  const voicePath = path.join(directory, 'voice.ogg');

  try {
    await fs.writeFile(inputPath, buffer);
    await Promise.all([
      runFile(ffmpegPath, [
        '-y', '-i', inputPath, '-filter_complex',
        'aformat=channel_layouts=mono,showwavespic=s=512x512:colors=0x22c55e',
        '-frames:v', '1', '-c:v', 'libwebp', '-quality', '75', stickerPath,
      ], { timeout: 60000, maxBuffer: 1024 * 1024 }),
      runFile(ffmpegPath, [
        '-y', '-i', inputPath, '-vn', '-c:a', 'libopus', '-b:a', '64k',
        '-ac', '1', '-ar', '48000', '-application', 'voip', '-f', 'ogg', voicePath,
      ], { timeout: 60000, maxBuffer: 1024 * 1024 }),
    ]);

    return {
      sticker: await fs.readFile(stickerPath),
      voice: await fs.readFile(voicePath),
    };
  } finally {
    await fs.rm(directory, { recursive: true, force: true });
  }
}

async function downloadAudio(sock, message, found) {
  const target = found.contextInfo
    ? {
        key: {
          remoteJid: message.key.remoteJid,
          id: found.contextInfo.stanzaId || '',
          participant: found.contextInfo.participant,
          fromMe: !!found.contextInfo.fromMe,
        },
        message: found.contextInfo.quotedMessage,
      }
    : message;
  const { downloadMediaMessage } = await import('wolfsocket');

  return downloadMediaMessage(target, 'buffer', {}, {
    reuploadRequest: sock?.updateMediaMessage,
  });
}

export default {
  name: 'soundsticker',
  alias: ['audiosticker'],
  desc: 'Create a waveform sticker and send the audio as a voice note',
  category: 'converter',
  usage: '.soundsticker (reply to audio, or send audio with this caption)',

  async execute(sock, message, args = [], PREFIX = '.', extra = {}) {
    const jid = message.key.remoteJid;
    const found = findAudioMedia(message);
    if (!found) {
      return sock.sendMessage(jid, {
        text: `Reply to an audio clip with \`${PREFIX}soundsticker\`, or send audio with that caption.`,
      }, { quoted: message });
    }

    try {
      const buffer = extra._soundStickerDeps?.downloadFn
        ? await extra._soundStickerDeps.downloadFn(message, found)
        : await downloadAudio(sock, message, found);
      if (!buffer?.length) throw new Error('The audio could not be downloaded.');
      if (buffer.length > MAX_AUDIO_BYTES) throw new Error('Audio must be 15 MB or smaller.');

      const result = extra._soundStickerDeps?.convertFn
        ? await extra._soundStickerDeps.convertFn(buffer, found.media.mimetype)
        : await convertAudio(buffer, found.media.mimetype);
      if (!result?.sticker?.length || !result?.voice?.length) {
        throw new Error('Audio conversion did not produce both files.');
      }

      await sock.sendMessage(jid, { sticker: result.sticker }, { quoted: message });
      return sock.sendMessage(jid, {
        audio: result.voice,
        mimetype: 'audio/ogg; codecs=opus',
        ptt: true,
      }, { quoted: message });
    } catch (error) {
      console.error('[SOUNDSTICKER] Failed:', error);
      return sock.sendMessage(jid, {
        text: `❌ Sound sticker failed: ${error.message}`,
      }, { quoted: message });
    }
  },
};
