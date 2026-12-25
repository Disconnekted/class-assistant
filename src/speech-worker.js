// Runs apart from the window so that recognising speech never makes the PDF stutter.
// Takes 16 kHz sound, finds each stretch of speech, checks whose voice it is, and sends back its words.
// Sound is never stored.
const path = require('node:path');
const { realFileOf } = require('./files');
const { fetchModel, folderOf } = require('./speech-model');
const { RATE, unit, add, voiced, findTeacher, VoiceLearner } = require('./voice-match');
const { FRAME, VoiceGate } = require('./voice-gate');

const gate = new VoiceGate();

let vad = null, recognizer = null, extractor = null, speaking = false;
let teacher = null; // the voice to act on, or null for anyone
let learner = null;
const recent = new Map(); // voices of the last stretches of speech, in case the user says one was the teacher
let count = Date.now(); // so that a line heard before a rest is never mistaken for a new one
const send = (message) => process.parentPort.postMessage(message);
const bundled = (name) => realFileOf(`src/models/${name}`);

function load(root) {
  if (recognizer) return;
  const sherpa = require('sherpa-onnx-node');
  const file = (name) => path.join(folderOf(root), name);
  extractor = new sherpa.SpeakerEmbeddingExtractor({ model: bundled('voice.onnx'), numThreads: 2, provider: 'cpu' });
  vad = new sherpa.Vad({
    sileroVad: {
      model: bundled('silero_vad.onnx'),
      threshold: 0.4, minSilenceDuration: 0.5, minSpeechDuration: 0.25, maxSpeechDuration: 14, windowSize: FRAME,
    },
    sampleRate: RATE, numThreads: 1,
  }, 60);
  recognizer = new sherpa.OfflineRecognizer({
    featConfig: { sampleRate: RATE, featureDim: 80 },
    modelConfig: {
      transducer: { encoder: file('encoder.int8.onnx'), decoder: file('decoder.int8.onnx'), joiner: file('joiner.int8.onnx') },
      tokens: file('tokens.txt'), modelType: 'nemo_transducer', provider: 'cpu',
      numThreads: Math.max(1, Math.min(4, Math.floor(require('node:os').cpus().length / 2))),
    },
  });
}

// false: Electron does not allow memory shared with native code.
function embed(samples) {
  const stream = extractor.createStream();
  stream.acceptWaveform({ samples, sampleRate: RATE });
  stream.inputFinished();
  return unit(extractor.compute(stream, false));
}

function toText(samples) {
  const stream = recognizer.createStream();
  stream.acceptWaveform({ samples, sampleRate: RATE });
  recognizer.decode(stream);
  return recognizer.getResult(stream).text.trim();
}

let waiting = new Float32Array(0);
function hear(samples) {
  const all = new Float32Array(waiting.length + samples.length);
  all.set(waiting); all.set(samples, waiting.length);
  let used = 0;
  for (; used + FRAME <= all.length; used += FRAME) vad.acceptWaveform(gate.pass(all.slice(used, used + FRAME)));
  waiting = all.slice(used);
  if (vad.isDetected() !== speaking) send({ type: 'speaking', value: speaking = vad.isDetected() });
  recognize();
}

function recognize() {
  while (!vad.isEmpty()) {
    const { samples } = vad.front(false);
    vad.pop();
    if (learner) { learn(samples); continue; }
    const found = teacher ? findTeacher(samples, teacher, embed) : { teacher: true, parts: [samples] };
    const text = found.parts.map(toText).filter(Boolean).join(' ');
    if (!text) continue;
    const id = ++count;
    if (!found.teacher) {
      recent.set(id, embed(voiced(samples)));
      if (recent.size > 50) recent.delete(recent.keys().next().value);
    }
    send({ type: 'heard', id, text, teacher: found.teacher });
  }
}

function learn(samples) {
  learner.hear(samples, embed);
  const part = learner.parts.length ? learner.progress() : 0;
  send({ type: 'learning', part });
  if (part < 1) return;
  const voice = learner.result();
  learner = null;
  send({ type: 'learned', voice });
}

const jobs = {
  async fetch({ root }) {
    const { net } = require('electron');
    let last = 0;
    await fetchModel(root, (url, options) => net.fetch(url, options), (progress) => {
      if (Date.now() - last < 200) return;
      last = Date.now();
      send({ type: 'progress', ...progress });
    });
    send({ type: 'fetched' });
  },
  start({ root }) { load(root); vad.reset(); gate.reset(); waiting = new Float32Array(0); speaking = false; send({ type: 'ready' }); },
  audio({ samples }) { if (vad) hear(samples); },
  stop() { learner = null; if (vad) { for (let i = 0; i < 6; i++) vad.acceptWaveform(gate.pass(new Float32Array(FRAME))); vad.flush(); recognize(); vad.reset(); } send({ type: 'stopped' }); },
  teacher({ voice }) { teacher = voice; },
  learn({ on }) { learner = on ? new VoiceLearner() : null; vad?.reset(); },
  // The user says that this was the teacher after all, so the voice is adjusted to include it.
  correct({ id }) {
    if (!teacher || !recent.has(id)) return;
    teacher = unit(add(teacher, recent.get(id), 0.35));
    recent.delete(id);
    send({ type: 'corrected', voice: teacher });
  },
};

process.parentPort.on('message', async ({ data }) => {
  try { await jobs[data.type](data); } catch (error) { send({ type: 'failed', during: data.type, message: String(error?.message ?? error) }); }
});
