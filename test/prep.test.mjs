import test from 'node:test';
import assert from 'node:assert/strict';
import { readPages, readPrepWish } from '../src/renderer/prep.mjs';

test('which pages to prepare', () => {
  for (const [text, pages] of [['Prepare pages 6 to 8.', [6, 7, 8]], ['Prepare page six.', [6]], ['Prepare this page.', 'here'], ['Prepare the lesson.', 'here'], ['Can you prepare the lesson on pages 6, 7 and 9?', [6, 7, 9]], ['Prep pages 2-3', [2, 3]]]) assert.deepEqual(readPrepWish(text), pages, text);
  assert.deepEqual(readPages('6-8, 10'), [6, 7, 8, 10]);
});
test('talk about preparing is left alone', () => {
  for (const text of ['Prepare for the test.', 'Get ready.', 'Get ready for page 7.', 'Okay, get ready for this page.', 'Get ready for class.', 'Prepare your speech.', 'Prepare page 6 for homework.', 'Everyone, prepare page six.', 'I prepared the lesson.']) assert.equal(readPrepWish(text), null, text);
});
