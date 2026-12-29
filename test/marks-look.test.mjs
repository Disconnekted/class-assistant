import test from 'node:test';
import assert from 'node:assert/strict';
import { readHideMarks, isHidden } from '../src/renderer/hide-marks.mjs';
import { keyOf, meaningOfPart } from '../src/renderer/colour-key.mjs';
import { readParts } from '../src/renderer/passage-parts.mjs';
import { readBoardTalk } from '../src/renderer/board-talk.mjs';

test('hides marks and shows them again', () => {
  for (const said of ['Hide the marks', 'Okay, hide my marks.', "Let's hide all the annotations now.", 'Hide everything I marked', 'Can you hide the marks please?', 'Show the clean page', 'Turn the marks off.']) assert.deepEqual(readHideMarks(said), { hide: 'all' }, said);
  assert.deepEqual(readHideMarks('Now hide the highlights'), { hide: 'highlight' });
  assert.deepEqual(readHideMarks('Hide the notes.'), { hide: 'note' });
  assert.deepEqual(readHideMarks('Hide the answers.'), { hide: 'answer' });
  for (const said of ['Show the marks', 'Bring the marks back.', 'Bring back the marks', 'Show everything.', 'Now show me the highlights again', 'Show them again']) {
    assert.deepEqual(readHideMarks(said, { hidden: 'all' }), { show: true }, said);
    assert.equal(readHideMarks(said), null, said);
  }
  for (const said of ['Hide your notes', 'Hide your books.', 'The frog hides in the marks', 'What marks did you get?', 'Highlight the marks', 'Remove the marks', 'He hides the notes under the bed', 'Show the marks to your partner', 'Take away the highlights', 'Can you see everything?', 'Can you see the marks?']) assert.equal(readHideMarks(said, { hidden: 'all' }), null, said);
  assert.ok(isHidden({ type: 'note', answer: 3 }, 'answer') && isHidden({ type: 'pen' }, 'all') && !isHidden({ type: 'note' }, 'highlight') && !isHidden({ type: 'note' }, null));
});

test('the key names each meaning on the page once', () => {
  assert.deepEqual(keyOf([{ type: 'highlight', color: '#1', meaning: 'links' }, { type: 'highlight', color: '#2', meaning: 'main' }, { type: 'highlight', color: '#1', meaning: 'links' }, { type: 'highlight', color: '#3' }]).map(({ label }) => label), ['Main idea', 'Transition words']);
  assert.equal(meaningOfPart(readParts('the reasons')[0]), 'reasons');
  assert.equal(meaningOfPart(readParts('the contrast words')[0]), 'links');
  assert.equal(meaningOfPart(readParts('the time words')[0]), null);
});

test('brings one branch of a mind map forward', () => {
  const has = (words) => /^(?:the\s+)?(?:habitat|food)$/i.test(words);
  const say = (text, only = false) => readBoardTalk(text, { open: true, only, spoken: true, has });
  for (const said of ['Show only habitat', 'Only show the habitat branch.', "Let's focus on habitat", 'Show me just the habitat', 'Zoom in on the habitat branch']) assert.deepEqual(say(said), { do: 'only', what: 'habitat' }, said);
  for (const said of ['Show everything', 'Show the whole mind map', 'Back to the whole map', 'Zoom out']) assert.deepEqual(say(said, true), { do: 'whole' }, said);
  assert.deepEqual(say('Show everything'), { do: 'reveal' });
  assert.equal(say('Focus on paragraph two'), null);
  assert.equal(readBoardTalk('Show only habitat', { open: false, has }), null);
  const loose = (text) => readBoardTalk(text, { open: true, spoken: true, has: (words) => /body|reasons/i.test(words), named: (words) => /^(?:the )?(?:body|reasons)$/i.test(words) });
  for (const said of ['Focus on your body language, please.', 'Focus on the reasons', 'Focus on the body']) assert.notEqual(loose(said)?.do, 'only', said);
  assert.equal(loose('Show only the reasons').do, 'only');
  assert.equal(readHideMarks('Show everything', { hidden: 'all', board: true }), null);
  assert.deepEqual(readHideMarks('Show the marks', { hidden: 'all', board: true }), { show: true });
});
