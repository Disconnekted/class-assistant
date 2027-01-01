import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window ??= { desktop: {} };
const { isBefore, printedQuestions, printedWords, thingsIn, wordInPassage } = await import('../src/renderer/page-warmup.mjs');
const { readNamed } = await import('../src/renderer/warmup-talk.mjs');

const PAGE = `1 Think and Plan

A WARM-UP

Answer the questions with a partner.

1. Do you have a pet at home? How many minutes a day do you play with it?

2. What was the last animal you touched?

C KEY WORDS

loyal (adj) always a true friend to somebody
train (v) to teach a person or an animal
to do something`;

test('the questions and key words that a book prints', () => {
  assert.equal(isBefore(PAGE), true);
  assert.equal(isBefore('Dogs or Cats?\n\nMany people have a pet.'), false);
  assert.deepEqual(printedQuestions(PAGE), ['Do you have a pet at home? How many minutes a day do you play with it?', 'What was the last animal you touched?']);
  assert.equal(isBefore('After You Read\n\nVocabulary\n\nhive (n) a home for bees'), false);
  assert.deepEqual(printedQuestions('Warm-up\nWhat is your favorite food?\n• Have you ever been lost?\n1 Have you ever seen a bee?'), ['What is your favorite food?', 'Have you ever been lost?', 'Have you ever seen a bee?']);
  assert.deepEqual(printedQuestions('1. What do you think the writer wants?\nA. To help\nB. To sell'), []);
  assert.deepEqual(printedWords(PAGE), [{ word: 'loyal', meaning: 'always a true friend to somebody', noun: false }, { word: 'train', meaning: 'to teach a person or an animal to do something', noun: false }]);
});

test('what the title names, and a word in the passage', () => {
  assert.deepEqual(thingsIn('Dogs or Cats?'), ['Dogs', 'Cats']);
  assert.deepEqual(thingsIn('Why Do We Need Sleep?'), []);
  assert.equal(wordInPassage('train', ['A dog can be trained in a few weeks.'])?.word, 'trained');
  assert.equal(wordInPassage('loyal', ['A dog can be trained.']), null);
});

test('ideas that the teacher repeats, and nothing else', () => {
  for (const [said, ideas] of [['Comic book.', ['comic book']], ['He said comic book.', ['Comic book']], ['Good, a red kite.', ['red kite']]]) assert.deepEqual([readNamed(said)].flat().map((one) => (one?.text ?? one)?.toLowerCase()), ideas.map((one) => one.toLowerCase()), said);
  for (const said of ['Good job, Jimin.', 'Great job, Minsu.', 'Excellent job, Jimin.', 'Jimin?', 'Any volunteers?', 'I need volunteers.', 'We need groups.', 'Pencils down.', 'Phones away.', 'Tired?']) assert.equal(readNamed(said), null, said);
});
