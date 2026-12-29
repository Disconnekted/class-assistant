import test from 'node:test';
import assert from 'node:assert/strict';
import { placeOf, readFollowWish, wordsIn } from '../src/renderer/follow.mjs';

const text = 'Inside the hive, every bee has a job. The queen lays the eggs, and the workers clean the hive. Older workers fly out to look for flowers. They carry water, too. The workers clean the hive every day, and they never stop.';
const page = wordsIn(text, { start: 0, end: text.length });
const read = (said, at) => { const found = placeOf(page, said.split(' '), at); return found < 0 ? null : text.slice(page[Math.max(0, found - 1)].start, page[found].end); };

test('finds the word that was read last', () => {
  assert.equal(read('inside the hive every'), 'hive, every');
  assert.equal(read('Inside the hive, every bee has a job. The queen lays', 3), 'queen lays');
  assert.equal(read('older workers fly out to look for flours', 18), 'look for'); // the last word was heard wrong
  assert.equal(read('older um workers fly out look for flowers', 18), 'for flowers');
});
test('words that come twice are the ones nearby', () => {
  const first = placeOf(page, 'the workers clean the hive'.split(' '), 14), second = placeOf(page, 'the workers clean the hive'.split(' '), 32);
  assert.ok(first < 20 && second > 32, `${first} ${second}`);
});
test('a phrase that comes again is the next one, not the last', () => {
  const again = wordsIn('camping teaches children to share and camping teaches children to cook', { start: 0, end: 70 });
  assert.equal(placeOf(again, ['camping', 'teaches', 'children', 'to'], 5), 9);
});
test('talk that is not on the page moves nothing', () => {
  for (const said of ['what do you think about this', 'okay everybody look at the board', 'the hive', 'do you know what the workers do']) assert.equal(read(said, 10), null, said);
});
test('can be switched on and off by voice', () => {
  for (const said of ['Follow my reading', 'Okay, follow me as I read.', 'Can you follow my voice please?']) assert.equal(readFollowWish(said), 'on', said);
  for (const said of ['Stop following me', "Don't follow my reading.", 'Stop following', 'Turn off the reading marker']) assert.equal(readFollowWish(said), 'off', said);
  for (const said of ['Follow along in your books', 'Follow the instructions', 'The dog follows me as I read', 'Follow me', 'Follow along with my reading', 'Follow what I say', 'Stop following along']) assert.equal(readFollowWish(said), null, said);
});
