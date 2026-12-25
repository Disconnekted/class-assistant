import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInstruction, readPiece } from '../src/renderer/command.mjs';
import { inColumns } from '../src/renderer/columns.mjs';

const read = (text) => parseInstruction(text, { spoken: true }).commands.map(({ style, place, within, readings }) => ({ style, at: (place ?? within)?.at, page: (place ?? within)?.page, words: readings?.[0].target }));
const one = (text) => read(text)[0];

test('a line inside a paragraph, said in many ways', () => {
  const want = { paragraph: [[1, 1]], line: [[2, 2]] };
  for (const text of ['Underline paragraph 2, line 3', 'Underline line three of the second paragraph.', 'Paragraph two, underline line three.', 'In the second paragraph, underline the third line.',
    'Everyone underline paragraph to line three', 'Pack of two, underline line three.', 'Paragraph 2, line 3, underline']) {
    assert.deepEqual(one(text).at, want, text);
    assert.equal(one(text).style, 'underline', text);
  }
  assert.deepEqual(one('Highlight lines 2 to 4 of the last paragraph on page 6'), { style: 'highlight', at: { line: [[1, 3]], paragraph: [[-1, -1]] }, page: 6, words: undefined });
  assert.deepEqual(one('highlight the last two lines of paragraph one').at, { line: [[-2, -1]], paragraph: [[0, 0]] });
  assert.deepEqual(one('Highlight the word frog in paragraph 2, line 1').at, { paragraph: [[1, 1]], line: [[0, 0]] });
});

test('pieces of an instruction cut by a pause', () => {
  assert.deepEqual(readPiece('Highly'), { cue: 'Highlight' });
  assert.deepEqual(readPiece('Line 2.'), { place: 'Line 2', inner: true });
  assert.equal(readPiece('Paragraph two.').inner, false);
  assert.equal(readPiece('Highlight line one.').marked, true);
  for (const talk of ['The line was long.', 'Two', 'Highlight the frog', 'I bought a pack of two.']) assert.equal(readPiece(talk), null, talk);
});

test('scanned columns read straight across are put back in order, but not word lists', () => {
  const line = (y, ...sides) => ({ baseline: { y0: y }, height: 20, first: y === 0, words: sides.flatMap(([x, text]) => text.split(' ').map((word, i) => ({ text: word, bbox: { x0: x + i * 60, x1: x + i * 60 + 52 } }))) });
  const text = (lines) => lines.map(({ words }) => words.map((word) => word.text).join(' '));
  assert.deepEqual(text(inColumns([line(0, [0, 'a b c d'], [300, 'k l m n']), line(30, [0, 'e f g h'], [300, 'o p q r']), line(60, [0, 'i j x y'], [300, 's t u v'])])),
    ['a b c d', 'e f g h', 'i j x y', 'k l m n', 'o p q r', 's t u v']);
  const list = [line(0, [0, 'frog'], [300, 'a small green animal']), line(30, [0, 'pond'], [300, 'a small lake here']), line(60, [0, 'reed'], [300, 'a tall water plant'])];
  assert.deepEqual(text(inColumns(list)), text(list));
});
