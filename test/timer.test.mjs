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

test('“stop” is enough for a running clock, and a timer without a length is a stopwatch', () => {
  assert.deepEqual(readTimer('Start a timer.'), { do: 'watch' });
  assert.deepEqual(readTimer('Five minutes.', { running: true, up: true, fresh: true }), { do: 'start', seconds: 300 });
  assert.equal(readTimer('Five minutes.', { running: true, up: true }), null);
  for (const said of ['Stop.', 'Okay, stop it.', 'Stop the Star Watch.', 'The stopwatch.']) assert.deepEqual(readTimer(said, { running: true, up: true }), { do: 'stop' }, said);
  assert.equal(readTimer('Stop.', { running: true, up: true, alone: false }), null, 'it ends the mind map first');
  for (const said of ['Set a timer. You have five minutes.', 'Start a timer. Five minutes.']) assert.deepEqual(readTimer(said), { do: 'start', seconds: 300 }, said);
  for (const said of ['Start the timer.', 'Start the clock.']) assert.deepEqual(readTimer(said, { running: true }), { do: 'resume' }, said);
  assert.deepEqual(readTimer('Start the stopwatch.', { running: true }), { do: 'watch' });
  for (const said of ['Everyone, finish.', 'Finish it.', 'Stop it.', 'Everyone, stop.']) assert.equal(readTimer(said, { running: true }), null, said);
  for (const said of ['Stop.', 'Stop talking.', 'Stop the Star Watch.', 'Watch the video.']) assert.equal(readTimer(said), null, said);
});
