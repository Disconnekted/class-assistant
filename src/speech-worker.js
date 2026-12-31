// Runs apart from the window so that recognising speech never makes the PDF stutter.
// Takes 16 kHz sound, finds each stretch of speech, checks whose voice it is, and sends back its words.
// Sound is not stored, but for a few seconds of the teacher's own voice if the teacher wants the app to read aloud with it.
const path = require('node:path');
const { realFileOf } = require('./files');
const { fetchModel, folderOf } = require('./speech-model');
const { RATE, unit, voiced, findTeacher, learnMore, VoiceLearner } = require('./voice-match');
const { FRAME, VoiceGate } = require('./voice-gate');
const { ListenAhead, isComplete } = require('./listen-ahead');
const { SampleKeeper } = require('./own-voice');

const gate = new VoiceGate();

let vad = null, recognizer = null, extractor = null, speaking = false;
let teacher = null; // the voice to act on, or null for anyone: {id, voice, usual, ease}
let unsaved = 0; // how often it has learned more since it was last kept
let learner = null;
let sampler = null; // collects the teacher's voice for reading aloud, until there is enough
let reading = false; // the app is talking itself, maybe with the teacher's voice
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

/** Whose voice it is, and what it says. */
function understand(samples) {
  const found = teacher ? findTeacher(samples, teacher, embed) : { teacher: true, parts: [samples] };
  return { found, text: found.parts.map(toText).filter(Boolean).join(' ') };
}
const ahead = new ListenAhead(understand);

// The words so far, about once a second (twice while somebody reads aloud), while the teacher is still talking: for live captions, and to follow what is read aloud.
// Only while one of them needs it, because it is more work. `anyone`: also without a learned voice.
let captions = false, anyone = false, captioned = 0, busyUntil = 0;
function caption(ready) {
  if (!captions || !(teacher || anyone) || !(ready || ahead.start !== null)) { if (ahead.start === null) captioned = ahead.count; return; }
  if (!ready && (ahead.quiet || ahead.count - captioned < (anyone ? RATE * 0.5 : RATE) || Date.now() < busyUntil)) return;
  captioned = ahead.count;
  const began = Date.now(), { found, text } = ready ?? understand(ahead.soFar());
  busyUntil = Date.now() + (Date.now() - began) * 2; // at most a third of the time, also on a slow computer
  if (text && (found.teacher === true || (anyone && found.teacher))) send({ type: 'caption', text, sure: found.teacher === true });
}

let waiting = new Float32Array(0);
function hear(samples) {
  const all = new Float32Array(waiting.length + samples.length);
  all.set(waiting); all.set(samples, waiting.length);
  let used = 0;
  for (; used + FRAME <= all.length; used += FRAME) {
    const frame = gate.pass(all.slice(used, used + FRAME));
    vad.acceptWaveform(frame);
    if (learner) continue;
    if (!vad.isEmpty()) recognize(); // before the next stretch begins
    const early = ahead.hear(frame, vad.isDetected(), !gate.open, () => gate.rest());
    if (early && early.result.found.teacher === true && isComplete(early.result.text)) {
      tell(early.samples, early.result);
      again();
    } else caption(early?.result);
  }
  waiting = all.slice(used);
  if (vad.isDetected() !== speaking) send({ type: 'speaking', value: speaking = vad.isDetected() });
  recognize();
}
/** Forgets the stretch of speech that is not over yet. */
function again() { vad.reset(); vad.clear(); ahead.reset(); }

function recognize() {
  const learning = Boolean(learner);
  while (!vad.isEmpty()) {
    const { samples, start } = vad.front(false);
    vad.pop();
    if (learner) { learn(samples); continue; }
    const ready = ahead.take(start);
    tell(ready?.samples ?? samples, ready?.result ?? understand(samples));
  }
  if (learning && !learner) again(); // it didn't count along while it learned the voice
}

function tell(samples, { found, text }) {
  if (!text) return;
  const id = ++count;
  send({ type: 'heard', id, text, teacher: found.teacher }); // first, because the class is waiting
  if (reading) return;
  if (sampler && found.teacher === true && teacher && found.parts.length === 1 && found.parts[0] === samples && found.score > 0.5) {
    const sample = sampler.add(samples, found.score);
    if (sample) send({ type: 'sample', samples: sample, who: teacher.id });
    if (sampler.done) sampler = null;
  }
  if (found.teacher === true && teacher && found.parts[0] === samples && found.score > 0.42 && voiced(samples).length > RATE * 1.5) {
    // Surely the teacher: this is how the voice sounds today, in this room.
    const more = learnMore(teacher, embed(voiced(samples)));
    if (more !== teacher) { teacher = more; if (++unsaved >= 5) keepTeacher(); }
  }
  if (found.teacher !== true) {
    const speech = voiced(samples);
    recent.set(id, speech.length < RATE * 0.9 ? null : embed(speech));
    if (recent.size > 50) recent.delete(recent.keys().next().value);
  }
}

function keepTeacher() { if (teacher && unsaved) send({ type: 'corrected', teacher }); unsaved = 0; }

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
  start({ root }) { load(root); again(); gate.reset(); waiting = new Float32Array(0); speaking = false; send({ type: 'ready' }); },
  audio({ samples }) { if (vad) hear(samples); },
  stop() { learner = null; if (vad) { for (let i = 0; i < 6; i++) vad.acceptWaveform(gate.pass(new Float32Array(FRAME))); vad.flush(); recognize(); again(); } keepTeacher(); send({ type: 'stopped' }); },
  teacher({ voice }) {
    if (voice && voice.id === teacher?.id) return; // this copy knows at least as much
    keepTeacher();
    recent.clear();
    teacher = voice;
    sampler = null; // never two voices in one recording; `sample` comes next
    ahead.ready = null; // whose voice it is has to be decided again
  },
  /** `have`: seconds of the voice that are kept already, or null if nothing is to be kept. */
  sample({ have }) { sampler = have === null ? null : new SampleKeeper(have); if (sampler?.done) sampler = null; },
  reading({ on }) { reading = on; },
  captions({ on, anyone: all }) { captions = on; anyone = Boolean(all); captioned = ahead.count; },
  learn({ on }) { learner = on ? new VoiceLearner() : null; if (vad) again(); },
  // The user says that this was the teacher after all, so the voice is adjusted to include it.
  correct({ id }) {
    if (!teacher || !recent.has(id)) return;
    teacher = learnMore(teacher, recent.get(id), true);
    ahead.ready = null;
    recent.delete(id);
    unsaved = 1;
    keepTeacher();
  },
};

process.parentPort.on('message', async ({ data }) => {
  try { await jobs[data.type](data); } catch (error) { send({ type: 'failed', during: data.type, message: String(error?.message ?? error) }); }
});
