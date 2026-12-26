import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInstruction } from '../src/renderer/command.mjs';
import { essayParts, nameParts, placeLast } from '../src/renderer/essay.mjs';

const look = (here = null) => () => ({ parts: { body: [1, 2], conclusion: 3 }, count: 4, here });
const counted = (text, here) => nameParts(placeLast(text), look(here)).text;

test('the parts of an essay become places that are found by counting', () => {
  for (const [said, means] of [
    ['Highlight the introduction', 'Highlight paragraph 1'], ['Highlight body paragraph two.', 'Highlight paragraph 3.'], ['Highlight the last body paragraph', 'Highlight paragraph 3'],
    ['Highlight the first and second body paragraphs', 'Highlight paragraphs 2 and 3'], ['Underline the conclusion', 'Underline paragraph 4'],
    ['Underline the topic sentence of body paragraph 2', 'Underline the first sentence of paragraph 3'], ['Underline the topic sentences', 'Underline the first sentence of paragraphs 2 and 3'],
    ['underline at the second paragraph the topic sentence', 'underline the first sentence of second paragraph'], ['Highlight the hook', 'Highlight the first sentence of paragraph 1'],
    ['highlight in conclusion', 'highlight in conclusion'],
  ]) assert.equal(counted(said), means);
  assert.equal(counted('Underline the topic sentence', 2), 'Underline the first sentence of paragraph 3', 'the paragraph talked about last');
  assert.match(nameParts('Highlight body paragraph 5', look()).message, /only 2/);
});

test('which paragraph is the conclusion', () => {
  const of = (...texts) => { let at = 0; const blocks = texts.map((text) => { const start = at; at += text.length + 2; return { start, end: start + text.length }; }); return essayParts(texts.join('\n\n'), blocks); };
  assert.deepEqual(of('Should we cook?', 'Many people cook.', 'On the other hand, some eat out.'), { body: [1, 2], conclusion: null });
  assert.deepEqual(of('Should we cook?', 'Many people cook.', 'In conclusion, both are good.'), { body: [1], conclusion: 2 });
  assert.deepEqual(of('One text.'), { body: [0], conclusion: null });
});

test('notes with a place, one word of a kind, and undo before something else', () => {
  const read = (text) => parseInstruction(text, { spoken: true }).commands;
  assert.deepEqual(read('Make a note, second paragraph, first body paragraph.'), [{ action: 'note', anchor: 'second paragraph', above: true, text: 'first body paragraph' }]);
  assert.deepEqual(read('At the second paragraph, make a note, second body paragraph.'), [{ action: 'note', text: 'second body paragraph', anchor: 'second paragraph', above: true }]);
  assert.equal(read('Make a note: the first paragraph introduces the topic')[0].text, 'the first paragraph introduces the topic');
  assert.deepEqual(read('underline the first transition word')[0].pick, { index: 0, count: 1 });
  assert.deepEqual(read('highlight the verbs in paragraphs 2 and 3 in red')[0].scope, { kind: 'paragraph', list: [1, 2] });
  assert.deepEqual(read('Undo. Go back to page 6.'), [{ action: 'undo' }, { action: 'page', page: 6 }]);
  assert.deepEqual(read('Undo, two times'), [{ action: 'undo', times: 2 }]);
});
