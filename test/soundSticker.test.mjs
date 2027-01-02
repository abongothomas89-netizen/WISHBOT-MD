import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {
  convertAudio,
  findAudioMedia,
  default as soundSticker,
} from '../runtime-overlays/lib/soundSticker.mjs';

test('finds audio in quoted, wrapped messages and audio documents', () => {
  const quotedAudio = { audioMessage: { mimetype: 'audio/ogg' } };
  const quoted = {
    key: { remoteJid: 'chat@s.whatsapp.net' },
    message: {
      ephemeralMessage: {
        message: {
          extendedTextMessage: {
            contextInfo: {
              stanzaId: 'audio-message',
              quotedMessage: { viewOnceMessage: { message: quotedAudio } },
            },
          },
        },
      },
    },
  };
  const found = findAudioMedia(quoted);
  assert.equal(found.media, quotedAudio.audioMessage);
  assert.equal(found.contextInfo.stanzaId, 'audio-message');

  assert.deepEqual(
    findAudioMedia({ message: { documentMessage: { mimetype: 'audio/mpeg' } } }).media,
    { mimetype: 'audio/mpeg' },
  );
  assert.equal(findAudioMedia({ message: { videoMessage: {} } }), null);
});

test('sends a waveform sticker followed by the clip as a voice note', async () => {
  const sent = [];
  const message = {
    key: { remoteJid: 'chat@s.whatsapp.net' },
    message: { audioMessage: { mimetype: 'audio/ogg' } },
  };
  const sock = { sendMessage: async (...args) => sent.push(args) };

  await soundSticker.execute(sock, message, [], '.', {
    _soundStickerDeps: {
      downloadFn: async (_message, found) => {
        assert.equal(found.media.mimetype, 'audio/ogg');
        return Buffer.from('audio bytes');
      },
      convertFn: async () => ({
        sticker: Buffer.from('webp'),
        voice: Buffer.from('opus'),
      }),
    },
  });

  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0][1].sticker, Buffer.from('webp'));
  assert.deepEqual(sent[1][1].audio, Buffer.from('opus'));
  assert.equal(sent[1][1].mimetype, 'audio/ogg; codecs=opus');
  assert.equal(sent[1][1].ptt, true);
});

test('rejects clips larger than 15 MB before conversion', async () => {
  const sent = [];
  const originalError = console.error;
  console.error = () => {};
  try {
    await soundSticker.execute(
      { sendMessage: async (...args) => sent.push(args) },
      {
        key: { remoteJid: 'chat@s.whatsapp.net' },
        message: { audioMessage: { mimetype: 'audio/ogg' } },
      },
      [],
      '.',
      {
        _soundStickerDeps: {
          downloadFn: async () => Buffer.alloc(15 * 1024 * 1024 + 1),
          convertFn: async () => assert.fail('oversized audio must not be converted'),
        },
      },
    );
  } finally {
    console.error = originalError;
  }

  assert.equal(sent.length, 1);
  assert.match(sent[0][1].text, /15 MB or smaller/);
});

test('creates both output files using waveform and voice-note ffmpeg settings', async () => {
  const calls = [];
  const outputs = await convertAudio(Buffer.from('audio'), 'audio/mpeg', 'ffmpeg-test', async (binary, args) => {
    calls.push({ binary, args });
    await fs.writeFile(args.at(-1), args.at(-1).endsWith('.webp') ? 'webp' : 'opus');
  });

  assert.equal(outputs.sticker.toString(), 'webp');
  assert.equal(outputs.voice.toString(), 'opus');
  assert.equal(calls.length, 2);
  assert.ok(calls.some(({ args }) => args.some((arg) => arg.includes('showwavespic=s=512x512:colors=0x22c55e'))));
  assert.ok(calls.some(({ args }) => args.includes('libopus') && args.includes('voip')));
  assert.ok(calls.every(({ binary, args }) => binary === 'ffmpeg-test' && args[2].endsWith('.mp3')));
});
