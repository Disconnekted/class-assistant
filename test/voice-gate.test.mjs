import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { FRAME, VoiceGate } = createRequire(import.meta.url)('../src/voice-gate.js');

const loudness = (samples) => 10 * Math.log10(samples.reduce((sum, x) => sum + x * x, 0) / samples.length + 1e-12);
/** A tone that is `db` loud, for `count` frames. */
const tone = (db, count, from = 0) => Array.from({ length: count }, (_, f) => Float32Array.from({ length: FRAME }, (_, i) => Math.SQRT2 * 10 ** (db / 20) * Math.sin(((f + from) * FRAME + i) * 0.17)));
const run = (gate, frames) => frames.map((frame) => gate.pass(frame));

test('a quiet talker is brought up to a usual loudness, a usual one is left alone', () => {
  for (const [db, least, most] of [[-50, -26, -20], [-40, -26, -20], [-20, -21, -19]]) {
    const after = loudness(run(new VoiceGate(), tone(db, 90)).at(-1));
    assert.ok(after > least && after < most, `${db} became ${after}`);
  }
});

test('an almost silent room stays quiet', () => assert.ok(loudness(run(new VoiceGate(), tone(-75, 300)).at(-1)) < -40));

test('a sudden loud sound is not made louder than full', () => {
  const gate = new VoiceGate();
  run(gate, tone(-50, 90));
  for (const frame of run(gate, tone(-6, 20))) for (const sample of frame) assert.ok(Math.abs(sample) <= 1);
});

test('after a bang, a quiet talker is soon heard again', () => {
  const gate = new VoiceGate();
  run(gate, tone(-68, 60)); // the room
  run(gate, tone(-45, 60));
  run(gate, tone(-12, 10));
  const after = run(gate, tone(-45, 90));
  const back = after.findIndex((frame, i) => i > 5 && loudness(frame) > -60);
  assert.ok(back > 0 && back < 75, `heard again after ${(back * 0.032).toFixed(1)} s`);
});

test('the level of the microphone in Windows is never touched', () => {
  const source = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), 'utf8');
  assert.match(source('renderer/microphone.mjs'), /autoGainControl: false/);
  assert.match(source('main.js'), /disable-features', 'WebRtcAllowInputVolumeAdjustment/);
});
