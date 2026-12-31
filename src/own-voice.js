// The free voice that reads aloud like the teacher: Pocket TTS by Kyutai (CC BY 4.0). It runs on this computer without the internet,
// and copies a voice from a few seconds of it. Those seconds are kept only here, in own-voice/sample.f32, once the teacher has asked for it.
const fs = require('node:fs');
const path = require('node:path');

const NAME = 'sherpa-onnx-pocket-tts-int8-2026-01-26';
const VOICE = {
  name: NAME,
  url: `https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/${NAME}.tar.bz2`,
  size: 98337865,
  what: 'reading voice', space: '400 MB',
  versions: [{
    'decoder.int8.onnx': '12b0857402d31aead94df19d6783b4350d1f740e811f3a3202c70ad89ae11eea',
    'encoder.onnx': 'e8f2f6d301ffb96e398b138a7dc6d3038622d236044636b73d920bab85890260',
    'lm_flow.int8.onnx': '8d627d235c44a597da908e1085ebe241cbbe358964c502c5a5063d18851a5529',
    'lm_main.int8.onnx': 'bfc0c7e7e3d72864fa3bb2ee499f62f21ddc1474b885f5f3ca570f8be73e787e',
    'text_conditioner.onnx': '0b84e837d7bfaf2c896627b03e3f080320309f37f4fc7df7698c644f7ba5e6b1',
    'token_scores.json': '5be2f278caf9b9800741f0fd82bff677f4943ec764c356f907213434b622d958',
    'vocab.json': '6fb646346cf931016f70c4921aab0900ce7a304b893cb02135c74e294abfea01',
    'LICENSE': 'fe7b4ce83b8381cc5b216bbb4af73c570688d1b819c73bbaed8ca401f4677cd6',
  }],
};
const RATE = 16000; // of the sample, as the microphone gives it

const sampleFile = (root) => path.join(root, 'sample.f32');
const ownerFile = (root) => path.join(root, 'owner.txt'); // the id of the learned voice that it is
const ownerOf = (root) => { try { return fs.readFileSync(ownerFile(root), 'utf8'); } catch { return null; } };
/** How many seconds of the voice are kept. With `who`, only if they are of this teacher. */
const seconds = (root, who) => { if (who && ownerOf(root) !== who) return 0; try { return fs.statSync(sampleFile(root)).size / 4 / RATE; } catch { return 0; } };
function readSample(root) { const bytes = fs.readFileSync(sampleFile(root)); return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)); }
function keepSample(root, samples, who = '') {
  fs.mkdirSync(root, { recursive: true });
  const file = sampleFile(root);
  fs.writeFileSync(`${file}.new`, Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength));
  fs.rmSync(file, { force: true }); // never one teacher's voice with another one's name
  fs.writeFileSync(ownerFile(root), who);
  fs.renameSync(`${file}.new`, file);
}
const forget = (root) => { for (const file of [sampleFile(root), `${sampleFile(root)}.new`, ownerFile(root)]) fs.rmSync(file, { force: true }); };

const ENOUGH = 8, MOST = 18, HEARD = 60; // seconds: the least that gives a voice, how much is kept, and after how much it stops looking for better parts
/** Collects the clearest sentences of the teacher. */
class SampleKeeper {
  /** @param have seconds that are kept from before: a shorter sample is no improvement */
  constructor(have = 0) { this.parts = []; this.heard = 0; this.have = have; }
  get done() { return this.heard >= HEARD || this.have >= MOST * 0.8; }
  /** @param {number} score how surely this is the teacher @returns {Float32Array | null} the sample, if it is a better one now */
  add(samples, score) {
    if (this.done) return null;
    const length = samples.length / RATE;
    if (length < 2) return null;
    this.heard += length;
    this.parts = [...this.parts, { samples, score, length }].sort((a, b) => b.score - a.score);
    let all = 0;
    this.parts = this.parts.filter((part) => all < MOST && (all += part.length));
    if (all < ENOUGH || (all <= this.have && this.have >= ENOUGH)) return null;
    const gap = RATE * 0.15, joined = new Float32Array(Math.min(MOST * RATE, this.parts.reduce((sum, part) => sum + part.samples.length + gap, 0)));
    let at = 0;
    for (const part of this.parts) { if (at >= joined.length) break; joined.set(part.samples.subarray(0, joined.length - at), at); at += part.samples.length + gap; }
    return joined;
  }
}

/**
 * Long sentences in parts that the voice says well, cut where a reader breathes.
 * @returns {string[]}
 */
function breaths(text, most = 200) {
  if (text.length <= most) return [text];
  const cuts = [...text.matchAll(/[,;:–—]\s+/g)].map((match) => match.index + match[0].length).filter((at) => at > 40 && at < text.length - 40);
  const middle = text.length / 2, at = cuts.sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0] ?? text.indexOf(' ', middle) + 1;
  if (!at) return [text];
  return [...breaths(text.slice(0, at).trim(), most), ...breaths(text.slice(at).trim(), most)];
}

/** Sound as a WAV file, for the window to play. */
function toWav(parts, rate) {
  const length = parts.reduce((sum, part) => sum + part.length, 0), bytes = Buffer.alloc(44 + length * 2);
  bytes.write('RIFF', 0); bytes.writeUInt32LE(36 + length * 2, 4); bytes.write('WAVEfmt ', 8); bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24); bytes.writeUInt32LE(rate * 2, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34); bytes.write('data', 36); bytes.writeUInt32LE(length * 2, 40);
  let at = 44;
  for (const part of parts) for (const sample of part) { bytes.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32767), at); at += 2; }
  return bytes;
}

module.exports = { VOICE, RATE, seconds, ownerOf, readSample, keepSample, forget, SampleKeeper, breaths, toWav };
