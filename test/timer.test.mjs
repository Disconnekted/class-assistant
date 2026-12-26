import test from 'node:test';
import assert from 'node:assert/strict';
import { readTimer } from '../src/renderer/timer.mjs';

test('hears how long the class gets', () => {
  for (const [text, seconds] of [['Give them five minutes.', 300], ['Okay everyone, you have ten minutes.', 600], ['You have two and a half minutes to finish the questions.', 150], ['Set a timer for 3 minutes.', 180],
    ['Set the timer to thirty seconds.', 30], ['Five minute timer.', 300], ['Start a two minute countdown.', 120], ["I'll give you one minute.", 60], ['You guys have five minutes.', 300], ['Give them a minute and a half.', 90],
    ["Let's set a timer for one minute and thirty seconds.", 90], ['Set the timer for five minutes, please.', 300], ['Give them another minute.', 60], ['Can you give them five minutes?', 300], ['Open your books. You have five minutes to read it.', 300], ['Give them a couple of minutes.', 120]]) assert.deepEqual(readTimer(text), { do: 'start', seconds }, text);
});
test('changes a timer that runs', () => {
  const now = (text) => readTimer(text, { running: true });
  assert.deepEqual(now('Give them two more minutes.'), { do: 'add', seconds: 120 });
  assert.deepEqual(['Could you stop the timer?', 'Pause the timer.', 'Start the timer again.', 'Add another minute.'].map((text) => now(text).do), ['stop', 'pause', 'resume', 'add']);
});
test('talk about time starts nothing', () => {
  for (const text of ['We have five minutes left.', 'You have five minutes until the break.', 'The bus takes five minutes.', 'You have one minute left.', 'It took ten minutes to walk there.', 'You have to walk for ten minutes.', 'Add a minute.', 'Stop the timer.', 'Give them back.', 'You had five minutes.']) assert.equal(readTimer(text), null, text);
});
