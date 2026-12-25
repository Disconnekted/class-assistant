// Runs the speech worker on a sound file, faster than real time, and prints what it hears and when.
// Usage: node test/speech-offline.js <.wav> <folder holding the speech model> [seconds of the file to learn the teacher from]
const { EventEmitter } = require('node:events');
const sherpa = require('sherpa-onnx-node');
const [file, root, learnFor] = process.argv.slice(2);
const { samples, sampleRate } = sherpa.readWave(file);
const step = sampleRate / 16000; // the test files are 48 kHz
const sound = Float32Array.from({ length: Math.floor(samples.length / step) }, (_, i) => {
  let sum = 0;
  for (let j = 0; j < step; j++) sum += samples[i * step + j];
  return sum / step;
});
let at = 0, began = Date.now();
process.parentPort = Object.assign(new EventEmitter(), {
  postMessage(m) {
    if (m.type === 'failed') console.log(m);
    if (m.type === 'learned') { process.parentPort.emit('message', { data: { type: 'teacher', voice: m.voice } }); console.log(`  ${at.toFixed(1)}s learned`); }
    if (m.type === 'heard') console.log(`  ${at.toFixed(1)}s ${m.teacher ? 'TEACHER' : 'other  '} ${m.text}  [${Date.now() - began} ms]`);
  },
});
require('../src/speech-worker.js');
const tell = (data) => process.parentPort.emit('message', { data });
tell({ type: 'start', root });
if (learnFor) tell({ type: 'learn', on: true });
for (let i = 0; i < sound.length; i += 1600) { at = i / 16000; began = Date.now(); tell({ type: 'audio', samples: sound.slice(i, i + 1600) }); }
tell({ type: 'stop' });
