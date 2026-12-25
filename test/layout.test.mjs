import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInstruction } from '../src/renderer/command.mjs';
import { nameSides, readLayout } from '../src/renderer/layout.mjs';

test('pages side by side, said in many ways', () => {
  for (const text of ['Show pages 12 and 14 together.', 'Put page twelve next to page fourteen', 'Compare page 12 with page 14', 'Everyone, look at pages twelve and fourteen.', 'Pages 12 and 14 side by side']) {
    assert.deepEqual(readLayout(text), { action: 'together', pages: [12, 14] }, text);
  }
  assert.deepEqual(readLayout('Open pages 3 to 5').pages, [3, 4, 5]);
  assert.deepEqual(readLayout('put page 9 next to this page').pages, [9, 'here']);
  assert.deepEqual(readLayout('Side by side, please').pages, ['here', 'next']);
  assert.deepEqual(readLayout('Also show page 16'), { action: 'together', add: true, pages: [16] });
  assert.deepEqual(readLayout('Back to one page.'), { action: 'apart' });
  assert.deepEqual(readLayout('Close page 14'), { action: 'apart', close: 14 });
});

test('talk about pages does not change what is shown', () => {
  for (const text of ['Read pages 12 and 13 for homework.', 'We have two pages to read.', 'One page is missing.', 'Go to page 12 and underline line 3.', 'The answers are on pages 3 and 4.']) assert.equal(readLayout(text), null, text);
});

test('the left and the right page', () => {
  assert.equal(nameSides('Underline line 2 on the left page', ['12', '14']), 'Underline line 2 on page 12');
  assert.equal(nameSides('On the right, highlight line one', ['12', '14']), 'on page 14, highlight line one');
  assert.equal(nameSides('Underline the right answer', ['12', '14']), 'Underline the right answer');
});

test('an instruction and a request about the word, together', () => {
  const read = (text) => parseInstruction(text, { spoken: true }).commands.map(({ action, word, write, opposite, readings }) => [action, word ?? readings?.[0].target, write ?? opposite]);
  assert.deepEqual(read('Underline Dragonfly and write some synonyms.'), [['mark', 'Dragonfly', undefined], ['define', 'Dragonfly', true]]);
  assert.deepEqual(read('Highlight the word damp, and then write its meaning'), [['mark', 'the word damp', undefined], ['define', 'damp', 'meaning']]);
  assert.deepEqual(read('Write some synonyms for leapt'), [['define', 'leapt', true]]);
  assert.equal(parseInstruction('Write a synonym for it', { spoken: true }).commands[0].word, null);
});
