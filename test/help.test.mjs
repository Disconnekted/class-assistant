import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readHideMarks } from '../src/renderer/hide-marks.mjs';
import { readFollowWish } from '../src/renderer/follow.mjs';
import { readScreen } from '../src/renderer/screen.mjs';
import { TESTS, testsAsText } from '../src/renderer/testing.mjs';
import { PHRASES, wantsHelp } from '../src/renderer/help.mjs';
import { parseInstruction } from '../src/renderer/command.mjs';
import { readBoardTalk } from '../src/renderer/board-talk.mjs';
import { readActivity, readCardTalk } from '../src/renderer/activity-talk.mjs';
import { readTimer } from '../src/renderer/timer.mjs';
import { readAloudWish } from '../src/renderer/reader.mjs';
import { readWarmTalk, readWarmUp } from '../src/renderer/warmup-talk.mjs';
import { readBreak } from '../src/renderer/word-break.mjs';
import { readPrepWish } from '../src/renderer/prep.mjs';

test('hears a wish for the list of things to say', () => {
  for (const said of ['What can I say?', 'Okay, what can I say to you?', 'Show me the commands.', 'Show the help']) assert.ok(wantsHelp(said), said);
  for (const said of ['What can I say about this paragraph?', 'What can I say? It was a good essay.', 'Help me.', 'What can you do to protect the frogs?', 'What can we say about the author?', 'What can you do?', 'So what can we say here?']) assert.ok(!wantsHelp(said), said);
});
const tests = TESTS.flatMap(({ items }) => items);
test('everything on the list is understood', () => {
  const board = (text) => readBoardTalk(text, { open: true, map: true, photos: true, finished: true, has: () => true, busy: false, spoken: true });
  for (const phrase of [...PHRASES.flatMap(({ say }) => say), ...tests.flatMap(({ say }) => say ?? [])]) {
    const known = readWarmUp(phrase) || readWarmTalk(phrase) || readBreak(phrase) || board(phrase) || readActivity(phrase) || readCardTalk(phrase) || readTimer(phrase) || readScreen(phrase) || readFollowWish(phrase) || readHideMarks(phrase) || readAloudWish(phrase) || readPrepWish(phrase) || parseInstruction(phrase, { spoken: true }).commands.some(({ action }) => action !== 'ignore');
    assert.ok(known, phrase);
  }
});

test('the things to test have names of their own, and can be copied', () => {
  assert.equal(new Set(tests.map(({ id }) => id)).size, tests.length);
  const text = testsAsText({ glide: { state: 'problem', version: '1.2.3', note: 'too slow', heard: { said: 'Underline it', did: '', pages: [4], pdf: 'Book.pdf' } }, map: { state: 'works', version: '1.2.3' } });
  assert.match(text, /^Problems:\n- “Underline the main idea of paragraph 2” \(1\.2\.3\)\n  too slow\n  Heard: “Underline it” Did: Nothing \(page 4 of Book\.pdf\)\n\nWorks:\n- “Brainstorm about frogs”/);
  assert.match(text, /Not tried yet:/);
});
