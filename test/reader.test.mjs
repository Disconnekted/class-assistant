import test from 'node:test';
import assert from 'node:assert/strict';
import { bestVoice, readAloudWish, readControl, speakable } from '../src/renderer/reader.mjs';

test('what to read aloud', () => {
  for (const [text, what] of [['Read paragraph two.', 'paragraph two'], ['Okay, read the first paragraph aloud.', 'the first paragraph'], ['Can you read the passage to the class?', 'the passage'], ['Read out loud the title.', 'the title'],
    ['Please read the introduction for us.', 'the introduction'], ['Read this page aloud.', 'this page'], ['Read out paragraph two.', 'paragraph two'], ['Read the topic sentence again.', 'the topic sentence'], ['Read it again.', 'it']]) assert.equal(readAloudWish(text), what, text);
});
test('what is said to students is left alone', () => {
  for (const text of ['Read paragraph two with your partner.', 'Everyone, read paragraph two.', 'Can you read paragraph two?', 'Minsu, read the first paragraph.', "Let's read paragraph two.", 'Read the passage silently.', 'Read paragraph three and answer the questions.', 'I read the passage yesterday.', 'Did you read the page?', 'Read your book.', 'Read more books.', 'Read page 3.', 'Now read the passage.', 'Read this.', 'Read page 12 for Friday.', 'You should read the passage.']) assert.equal(readAloudWish(text), null, text);
});
test('its own voice is no instruction, but "stop" is', () => {
  const reading = 'Should you walk or should you ride? Some students stop at the shop. Walking is free, and they wait for nobody.';
  for (const text of ['Some students stop at the shop.', 'should you ride', 'Walking is free and they wait for nobody', 'The dog sleeps.']) assert.equal(readControl(text, reading), null, text);
  assert.equal(readControl('Stop.', reading), 'stop');
  assert.equal(readControl('Okay, stop reading.', reading), 'stop');
  for (const text of ['stop reading now', 'stop stop', 'can you stop', 'alright stop']) assert.equal(readControl(text, reading), 'stop', text);
  for (const text of ['Can you say that again, Minjun?', "Let's continue with question three.", 'Stop the timer.', 'Highlight the word again.']) assert.equal(readControl(text, '', { paused: true }), null, text);
  for (const [text, wish] of [['Go on.', 'resume'], ['Keep reading.', 'resume'], ['Read that again.', 'back'], ['Stop reading.', 'stop']]) assert.equal(readControl(text, '', { paused: true }), wish, text);
  const other = 'Imagine waking up on a cold morning.';
  for (const [text, wish] of [['Stop.', 'stop'], ['Okay, stop reading.', 'stop'], ['on a cold morning. Stop.', 'stop'], ['Wait a second.', 'pause'], ['Slower, please.', 'slower'], ['Read that again.', 'back'], ['Keep going.', 'resume']]) assert.equal(readControl(text, other), wish, text);
});
test('lines become sentences to say, and an English voice is chosen', () => {
  assert.equal(speakable('The trans-\nport is ____ and\nfast. ★'), 'The transport is blank and fast.');
  assert.equal(bestVoice([{ name: 'Microsoft Heami', lang: 'ko-KR', localService: true }, { name: 'Microsoft David', lang: 'en-US', localService: true }, { name: 'Microsoft Zira', lang: 'en-US', localService: true }]).name, 'Microsoft Zira');
  assert.equal(bestVoice([{ name: 'Microsoft Heami', lang: 'ko-KR', localService: true }]), null);
});
