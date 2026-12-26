import test from 'node:test';
import assert from 'node:assert/strict';
import gates from '../src/voice-gate.js';
import voices from '../src/voice-match.js';
const { FRAME, VoiceGate } = gates;
const { RATE, findTeacher, learnMore, lowest, VoiceLearner } = voices;

// Pretend speech: every sample says who is talking, and a voice is the share of each person.
const speech = (...parts) => Float32Array.from(parts.flatMap(([who, seconds]) => new Array(seconds * RATE).fill(who)));
const embed = (samples) => voices.unit([1, 2, 3].map((who) => samples.reduce((n, s) => n + (s === who), 0)));
const teacher = { voice: [1, 0, 0] };
const seconds = (r) => r.parts.reduce((n, p) => n + p.length, 0) / RATE;

test('one voice', () => {
  assert.equal(findTeacher(speech([1, 2]), teacher, embed).teacher, true);
  assert.equal(findTeacher(speech([2, 2]), teacher, embed).teacher, false);
  assert.equal(findTeacher(speech([2, 9]), teacher, embed).teacher, false);
  assert.equal(seconds(findTeacher(speech([1, 9]), teacher, embed)), 9);
});
test('keeps only the teacher when someone talks before or after', () => {
  for (const parts of [[[2, 4], [1, 5]], [[1, 5], [3, 4]], [[2, 4], [1, 5], [3, 4]]]) {
    const found = findTeacher(speech(...parts), teacher, embed);
    assert.equal(found.teacher, true);
    assert.ok(seconds(found) >= 5 && seconds(found) <= 7.5, `${seconds(found)} s`);
  }
});
test('keeps every part the teacher said', () => {
  const found = findTeacher(speech([1, 4], [2, 4], [1, 4]), teacher, embed);
  assert.equal(found.parts.length, 2);
});
test('the gate silences quiet chatter and keeps the start of speech', () => {
  const gate = new VoiceGate();
  const tone = (loud) => new Float32Array(FRAME).fill(loud);
  const heard = [...Array(60).fill(0.3), ...Array(60).fill(0.02), ...Array(20).fill(0.3)].map((loud) => gate.pass(tone(loud))[0]);
  assert.ok(heard.slice(20, 60).every((x) => x > 0.29));
  assert.ok(heard.slice(80, 118).every((x) => x === 0));
  assert.ok(heard[122] > 0, 'a little before the voice comes through too');
});
test('short speech is judged less strictly', () => assert.ok(lowest(1) < lowest(2) && lowest(3) === lowest(9)));
test('too little speech, or a voice that is only a little alike, is a maybe', () => {
  assert.equal(findTeacher(speech([1, 0.4]), teacher, embed).teacher, 'maybe');
  assert.equal(findTeacher(speech([2, 2]), { voice: [0.22, 0.97, 0.1] }, () => [1, 0, 0]).teacher, 'maybe');
});
test('a voice that sounds different today is learned, and the first voice still counts', () => {
  const today = [0.25, 0.97, 0];
  let known = { id: 'a', voice: [1, 0, 0] };
  const sure = () => findTeacher(speech([1, 2]), known, () => today).teacher;
  assert.equal(sure(), 'maybe');
  known = learnMore(known, today, true);
  assert.equal(sure(), true);
  const before = known;
  for (let i = 0; i < 500; i += 1) known = learnMore(known, today);
  assert.equal(known, before, 'without being told, a voice this different is not learned');
  assert.equal(learnMore(known, null, true).usual, known.usual);
  assert.equal(findTeacher(speech([1, 2]), known, embed).teacher, true);
  assert.ok(known.ease <= 0.06);
});
test('learns the voice that talks most', () => {
  const learner = new VoiceLearner(20);
  for (const part of [[1, 6], [2, 5], [1, 8], [3, 3]]) learner.hear(speech(part), embed);
  assert.ok(learner.progress() < 1);
  learner.hear(speech([1, 7]), embed);
  assert.equal(learner.progress(), 1);
  assert.deepEqual(learner.result(), teacher.voice);
});
