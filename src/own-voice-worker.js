// Reads sentences with the teacher's own voice, apart from the window and from the speech recogniser.
const path = require('node:path');
require('./files'); // tells where the libraries are after a small update
const { fetchModel, folderOf } = require('./speech-model');
const { VOICE, RATE, readSample, breaths, toWav } = require('./own-voice');

const send = (message) => process.parentPort.postMessage(message);
let voice = null, sample = null, turn = 0, queue = Promise.resolve();

function load(root) {
  sample ??= readSample(root);
  if (voice) return;
  const sherpa = require('sherpa-onnx-node'), file = (name) => path.join(folderOf(root, VOICE), name);
  voice = new sherpa.OfflineTts({
    model: {
      pocket: { lmFlow: file('lm_flow.int8.onnx'), lmMain: file('lm_main.int8.onnx'), encoder: file('encoder.onnx'), decoder: file('decoder.int8.onnx'), textConditioner: file('text_conditioner.onnx'), vocabJson: file('vocab.json'), tokenScoresJson: file('token_scores.json'), voiceEmbeddingCacheCapacity: 2 },
      numThreads: Math.max(1, Math.min(4, Math.floor(require('node:os').cpus().length / 2))), provider: 'cpu',
    },
    maxNumSentences: 1,
  });
}

async function say({ root, id, text }, mine) {
  if (mine !== turn) return;
  load(root);
  const parts = [];
  for (const words of breaths(text)) {
    const { samples } = await voice.generateAsync({
      text: words, enableExternalBuffer: false, // Electron does not allow memory shared with native code
      generationConfig: { speed: 1, referenceAudio: sample, referenceSampleRate: RATE, numSteps: 4, extra: { max_reference_audio_len: 20 } },
      onProgress: () => (mine === turn ? 1 : 0),
    });
    if (mine !== turn) return;
    if (!samples?.length) throw new Error('No sound');
    parts.push(samples);
  }
  send({ type: 'sound', id, bytes: toWav(parts, voice.sampleRate) });
}

const jobs = {
  async fetch({ root }) {
    const { net } = require('electron');
    let last = 0;
    await fetchModel(root, (url, options) => net.fetch(url, options), (progress) => {
      if (Date.now() - last < 200) return;
      last = Date.now();
      send({ type: 'progress', ...progress });
    }, VOICE);
    send({ type: 'fetched' });
  },
  say(ask) {
    const mine = turn;
    queue = queue.then(() => say(ask, mine)).catch((error) => { console.error(error); send({ type: 'failed', during: 'say', id: ask.id, message: String(error?.message ?? error) }); });
    return queue;
  },
  /** Nobody waits for the sentences asked for so far. */
  hush() { turn += 1; },
  /** Another recording is kept now, or none. */
  renew() { sample = null; },
};
process.parentPort.on('message', async ({ data }) => {
  try { await jobs[data.type](data); } catch (error) { send({ type: 'failed', during: data.type, message: String(error?.message ?? error) }); }
});
