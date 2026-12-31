import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { isNewExplanation, readBoardTalk } from '../src/renderer/board-talk.mjs';
import { readCardTalk } from '../src/renderer/activity-talk.mjs';

const { SampleKeeper, RATE, breaths, forget, keepSample, readSample, seconds, toWav } = createRequire(import.meta.url)('../src/own-voice.js');
const speech = (long, value) => new Float32Array(RATE * long).fill(value);

test('keeps the clearest seconds of the voice, and stops when it has enough', () => {
  const keeper = new SampleKeeper();
  assert.equal(keeper.add(speech(1, 0.1), 0.9), null, 'too short');
  assert.equal(keeper.add(speech(5, 0.1), 0.6), null, 'not enough yet');
  const first = keeper.add(speech(5, 0.2), 0.8);
  assert.ok(Math.abs(first[0] - 0.2) < 1e-6, 'the clearest is first');
  let last = first;
  for (let i = 0; i < 20 && !keeper.done; i += 1) last = keeper.add(speech(5, 0.3), 0.95) ?? last;
  assert.ok(keeper.done && last.length <= 18 * RATE && Math.abs(last[0] - 0.3) < 1e-6);
  assert.equal(new SampleKeeper(17).done, true);
  const shorter = new SampleKeeper(12);
  assert.equal(shorter.add(speech(9, 0.1), 0.9), null, 'a shorter sample does not replace a longer one');
});
test('the sample is kept and deleted', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'voice-'));
  assert.equal(seconds(root), 0);
  keepSample(root, speech(9, 0.5));
  assert.equal(seconds(root), 9);
  assert.deepEqual([...readSample(root).slice(0, 2)], [0.5, 0.5]);
  keepSample(root, speech(9, 0.5), 'one');
  assert.deepEqual([seconds(root), seconds(root, 'one'), seconds(root, 'two')], [9, 9, 0], 'never for another teacher');
  forget(root);
  assert.equal(seconds(root), 0);
  rmSync(root, { recursive: true });
});
test('long sentences are cut where a reader breathes, and nothing is lost', () => {
  const long = 'Many parents believe that camping is good for children because it teaches them new skills, and in addition, children who spend a week in the forest with their friends often learn to trust themselves, to cook a simple meal, and to solve small problems without a phone.';
  const parts = breaths(long);
  assert.ok(parts.length > 1 && parts.every((part) => part.length <= 200));
  assert.equal(parts.join(' '), long);
  assert.deepEqual(breaths('Short.'), ['Short.']);
  assert.equal(breaths('x'.repeat(300)).length, 1);
  assert.equal(toWav([speech(1, 0)], RATE).length, 44 + RATE * 2);
});

const names = ['habitat', 'food'], named = (words) => names.includes(words.toLowerCase());
const talk = (text, more) => readBoardTalk(text, { open: true, map: true, busy: true, spoken: true, named, has: named, ...more });
test('ideas go to the branch that is named', () => {
  for (const [said, what] of [['Go to habitat', 'habitat'], ['Go back to the food branch', 'food'], ['More about habitat', 'habitat'], ['Add more to food', 'food'], ['at another branch.', null], ['New branch', null], ['Now habitat', 'habitat'], ['Back to habitat', 'habitat'], ['Switch to food', 'food'], ["Let's move on to food", 'food'], ['Next, food.', 'food'], ['What about food?', 'food'], ['Go back to the main topic', null]]) { const wish = talk(said); assert.equal(wish?.do, 'into', said); assert.equal(wish.what, what, said); }
  assert.deepEqual(talk('Under habitat, ponds and lakes'), { do: 'add', what: ['ponds', 'lakes'], to: 'habitat' });
  assert.deepEqual(talk('Ponds go under habitat'), { do: 'add', what: ['Ponds'], to: 'habitat' });
  assert.deepEqual(talk('Add another branch about weather'), { do: 'add', what: ['weather'], top: true });
  assert.deepEqual(talk('Another idea?'), { do: 'listen' });
  const done = { busy: false, finished: true };
  for (const said of ['What about food?', 'Next food', 'Write about food', 'Think more about food', 'They go in water', 'Ponds go under habitat?']) assert.equal(talk(said, done), null, said);
  for (const said of ['Go to habitat', 'More about habitat', 'Add more to habitat']) assert.equal(talk(said, done)?.what, 'habitat', said);
  for (const said of ['Now we go to food', 'They go under food', 'With food, be careful', 'In food, they find energy', 'A new branch opened in Seoul', 'Go to page five', 'Under the sea', 'For homework, finish page two', 'Now open your books']) assert.equal(talk(said), null, said);
});
test('a new explanation starts a new drawing, and the rest goes on', () => {
  for (const [said, fresh] of [['Let me explain why rivers flood', true], ['Let me explain', true], ['Let me explain something else', true], ['Let me explain why', false], ['Let me explain more', false], ['Let me explain that', false], ['Let me explain the next step', false], ['Let me explain what happens next', false], ['Let me explain how that causes a flood', false], ['Let me explain a little bit more', false], ['Let me explain how to make tea', true], ['Let me explain why it rains', true], ['Let me explain the first world war', true], ['Imagine you are a fish', false]]) assert.equal(isNewExplanation(said, talk(said, { map: false }) ?? {}), fresh, said);
});
test('“next” on a card', () => {
  assert.deepEqual(readCardTalk('Next.'), { do: 'next' });
  assert.deepEqual(readCardTalk('Next student, please.'), { do: 'next', who: true });
  assert.deepEqual(readCardTalk('Show another.'), { do: 'next' });
  assert.equal(readCardTalk('Next, open your books.'), null);
});
