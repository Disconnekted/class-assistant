import test from 'node:test';
import assert from 'node:assert/strict';
import { planStrokes } from '../src/renderer/hand.mjs';

const line = (page, y, wide = 300, x = 50) => ({ page, corners: [[x, y + 10], [x + wide, y + 10], [x, y], [x + wide, y]] });
const mark = (id, ...boxes) => ({ id, type: 'highlight', boxes });

test('a mark on three lines is drawn line after line', () => {
  const strokes = planStrokes([mark('a', line(1, 700), line(1, 680), line(1, 660, 100))], new Set([1]), 1000).get('a');
  assert.equal(strokes.length, 3);
  assert.ok(strokes[0].at > 1000);
  for (const i of [1, 2]) assert.ok(strokes[i].at > strokes[i - 1].at + strokes[i - 1].lasts);
  assert.ok(strokes[2].lasts < strokes[0].lasts);
});

test('one mark is drawn after the other, and a full page still takes under four seconds', () => {
  const marks = Array.from({ length: 40 }, (_, i) => mark(`m${i}`, line(1, 700 - i * 15)));
  const all = [...planStrokes(marks, new Set([1]), 0).values()].flat();
  for (let i = 1; i < all.length; i++) assert.ok(all[i].at >= all[i - 1].at + all[i - 1].lasts);
  assert.ok(all.at(-1).at + all.at(-1).lasts < 4000);
});

test('marks on pages out of sight are not drawn, and each page has its own pen', () => {
  const plan = planStrokes([mark('a', line(1, 700)), mark('b', line(2, 700)), mark('c', line(9, 700))], new Set([1, 2]), 0);
  assert.equal(plan.get('a')[0].at, plan.get('b')[0].at);
  assert.deepEqual(plan.get('c'), [null]);
});

test('circles and notes take a moment too', () => {
  const plan = planStrokes([{ id: 'p', type: 'pen', page: 1, points: [[0, 0], [50, 0], [50, 20], [0, 0]] }, { id: 'n', type: 'note', page: 1, lines: ['First body', 'paragraph'] }], new Set([1]), 0);
  assert.ok(plan.get('p')[0].lasts >= 300);
  assert.ok(plan.get('n')[0].lasts > 500 && plan.get('n')[0].at > plan.get('p')[0].at);
});
