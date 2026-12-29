import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readHideMarks } from '../src/renderer/hide-marks.mjs';
import { readFollowWish } from '../src/renderer/follow.mjs';
import { readScreen } from '../src/renderer/screen.mjs';
import { PHRASES, wantsHelp } from '../src/renderer/help.mjs';
import { parseInstruction } from '../src/renderer/command.mjs';
import { readBoardTalk } from '../src/renderer/board-talk.mjs';
import { readActivity, readCardTalk } from '../src/renderer/activity-talk.mjs';
import { readTimer } from '../src/renderer/timer.mjs';
import { readAloudWish } from '../src/renderer/reader.mjs';
import { readPrepWish } from '../src/renderer/prep.mjs';

test('hears a wish for the list of things to say', () => {
  for (const said of ['What can I say?', 'Okay, what can I say to you?', 'Show me the commands.', 'Show the help']) assert.ok(wantsHelp(said), said);
  for (const said of ['What can I say about this paragraph?', 'What can I say? It was a good essay.', 'Help me.', 'What can you do to protect the frogs?', 'What can we say about the author?', 'What can you do?', 'So what can we say here?']) assert.ok(!wantsHelp(said), said);
});
test('everything on the list is understood', () => {
  const board = (text) => readBoardTalk(text, { open: true, finished: true, has: () => true, busy: false, spoken: true });
  for (const phrase of PHRASES.flatMap(({ say }) => say)) {
    const known = board(phrase) || readActivity(phrase) || readCardTalk(phrase) || readTimer(phrase) || readScreen(phrase) || readFollowWish(phrase) || readHideMarks(phrase) || readAloudWish(phrase) || readPrepWish(phrase) || parseInstruction(phrase, { spoken: true }).commands.some(({ action }) => action !== 'ignore');
    assert.ok(known, phrase);
  }
});
