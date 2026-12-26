import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';
const { FRAME, VoiceGate } = createRequire(import.meta.url)('../src/voice-gate.js');
const { ListenAhead, isComplete } = createRequire(import.meta.url)('../src/listen-ahead.js');

const frame = (value) => new Float32Array(FRAME).fill(value);
/** Hears silence, then speech, then a pause. */
function talk(ahead, { before = 40, voice = 60, quiet = 10 } = {}) {
  const made = [];
  for (let i = 0; i < before; i++) ahead.hear(frame(0), false, true);
  for (let i = 0; i < voice; i++) made.push(ahead.hear(frame(0.5), true, false));
  for (let i = 0; i < quiet; i++) made.push(ahead.hear(frame(0), true, true));
  return made.filter(Boolean);
}
const START = 41 * FRAME - (2 * FRAME + 4000); // where the speech detector says that it began

test('the words are worked out once in a pause, and used when the stretch is over', () => {
  let times = 0;
  const ahead = new ListenAhead((samples) => { times += 1; return samples.length; });
  const [early, ...more] = talk(ahead);
  assert.equal(more.length, 0);
  assert.equal(early.start, START);
  assert.ok(early.samples.some((x) => x > 0) && early.samples[0] === 0);
  assert.equal(ahead.take(START).result, early.result);
  assert.equal(times, 1);
  assert.equal(ahead.take(START), null, 'only once');
});
test('what was worked out is thrown away when the talker goes on', () => {
  const ahead = new ListenAhead(() => 'half');
  talk(ahead);
  ahead.hear(frame(0.5), true, false);
  assert.equal(ahead.take(START), null);
});
test('another stretch never gets the words of this one', () => {
  const ahead = new ListenAhead(() => 'words');
  talk(ahead);
  assert.equal(ahead.take(START + 5 * FRAME), null);
});
test('a slow talker does not keep the computer busy', () => {
  let times = 0;
  const ahead = new ListenAhead(() => { times += 1; return ''; });
  talk(ahead);
  for (let n = 0; n < 5; n++) { ahead.hear(frame(0.5), true, false); for (let i = 0; i < 8; i++) ahead.hear(frame(0), true, true); }
  assert.equal(times, 2);
});
test('the soft end of the last word is heard too', () => {
  const gate = new VoiceGate();
  for (let i = 0; i < 60; i++) gate.pass(frame(0.1));
  const gain = gate.gain;
  assert.equal(gate.rest().filter((one) => one[0] !== 0).length, 5);
  assert.equal(gate.gain, gain, 'looking changes nothing');
});
test('only whole instructions are carried out before the silence is over', () => {
  for (const said of ['Undo that.', 'Okay, next page.', 'Show the answer.', 'Scroll down please.']) assert.ok(isComplete(said), said);
  for (const said of ['Undo.', 'Go back', 'Zoom in', 'Highlight.', 'Delete.', 'Undo the last two.', 'Yes.', 'Next.', 'Go to page', 'Close.', 'Next page and highlight', 'Go back to']) assert.ok(!isComplete(said), said);
});
