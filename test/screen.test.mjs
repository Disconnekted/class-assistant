import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseInstruction } from '../src/renderer/command.mjs';
import { joinCaption, readingTime, readScreen, splitScreen } from '../src/renderer/screen.mjs';
import { readTimer } from '../src/renderer/timer.mjs';

test('hides and shows the screen', () => {
  for (const said of ['Hide the screen.', 'Okay, hide the page please.', 'Black screen.', 'Can you cover the screen?', 'Turn the screen off for a moment.', 'Cover up the screen.']) assert.equal(readScreen(said), 'hide', said);
  for (const said of ['Show the screen.', 'Bring back the page.', 'Show the whole page.', 'Turn the screen back on.', 'Show it again.']) { assert.equal(readScreen(said, { hidden: true }), 'show', said); assert.equal(readScreen(said), null, `${said} (nothing is hidden)`); }
  for (const said of ['Cover the page with your hand.', 'Look at the screen.', 'Hide the ideas.', 'Turn the page.', 'He hides the page in his bag.', 'Cover your page.', 'Everyone, cover the page.', 'Turn off the TV.', 'Hide this page.']) assert.equal(readScreen(said, { hidden: true }), null, said);
});
test('the rest of what was said is kept', () => {
  assert.deepEqual(splitScreen('Hide the screen. Give them five minutes.'), { wish: 'hide', rest: 'Give them five minutes.' });
  assert.deepEqual(splitScreen('Close your books. Hide the screen.'), { wish: 'hide', rest: 'Close your books.' });
  assert.deepEqual(splitScreen('Show the screen and go to page 6.', { hidden: true }), { wish: 'show', rest: 'go to page 6.' });
  assert.equal(splitScreen('Highlight the title and hide the ideas.'), null);
});
test('captions', () => {
  for (const said of ['Turn on the captions.', 'Show subtitles please.', 'Captions on.', 'Start live captions.']) assert.equal(readScreen(said), 'captions', said);
  for (const said of ['Turn the captions off.', 'Hide the subtitles.', 'Stop the captions.']) assert.equal(readScreen(said), 'no captions', said);
  for (const said of ['Read the caption under the picture.', 'Write a caption for the photo.', 'Watch it with subtitles.']) assert.equal(readScreen(said), null, said);
  assert.ok(readingTime('Look here') < readingTime('Look at the second paragraph and find the reason') && readingTime('word '.repeat(80)) === 14000);
});
test('a stopwatch', () => {
  for (const said of ['Start a stopwatch.', 'Start the stopwatch please.', 'Stopwatch.', 'Show me a stop watch.']) assert.deepEqual(readTimer(said), { do: 'watch' }, said);
  assert.deepEqual(['Stop the stopwatch.', 'Pause the stopwatch.', 'Restart the stopwatch.'].map((said) => readTimer(said, { running: true })?.do), ['stop', 'pause', 'resume']);
  assert.deepEqual(readTimer('Start the stopwatch.', { running: true }), { do: 'watch' }, 'in place of a countdown');
  assert.deepEqual(readTimer('Stop watch.', { running: true, up: true }), { do: 'stop' });
  assert.equal(readTimer('The coach has a stopwatch.'), null);
});
test('looks up what was marked last, but not for students', () => {
  const act = (said) => parseInstruction(said, { spoken: true }).commands.map(({ action, topic }) => [action, topic]);
  assert.deepEqual(act('Look that up.'), [['lookup', 'that']]);
  assert.deepEqual(act('Circle volcano and look it up.').map(([action]) => action), ['mark', 'lookup']);
  for (const said of ['Read the word and look it up.', 'Can you look it up?', 'Write a note: read the word and look it up.', 'Look it up in your dictionary.', 'You can look it up.', 'Everyone, look it up.']) assert.ok(!act(said).some(([action]) => action === 'lookup'), said);
});

test('a running caption keeps growing, and loses its oldest words when it is very long', () => {
  assert.equal(joinCaption('Good morning.', 'Open your books'), 'Good morning. Open your books');
  const long = Array.from({ length: 170 }, (_, i) => `w${i}`).join(' ');
  assert.ok(joinCaption(long, 'end').endsWith('w169 end') && joinCaption(long, 'end').split(' ').length === 80);
});
