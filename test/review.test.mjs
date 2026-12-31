import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answered, dayOf, met, readReview, tidy, wordsFor } from '../src/renderer/review.mjs';
import { readActivity, readCardTalk } from '../src/renderer/activity-talk.mjs';
import { checkChoices } from '../src/renderer/questions.mjs';

const at = (day) => new Date(`2027-01-${String(day).padStart(2, '0')}T10:00`).getTime(); // the 4th is a Monday
const learn = (list, word, day) => met(list, { word, meaning: `about ${word}` }, at(day));
test('hears a wish for old words, and leaves what students should do alone', () => {
  for (const [said, when] of [["Review last week's words.", 'week'], ["Let's review the words from last lesson.", 'lesson'], ["Now let's practice yesterday's vocabulary", 'yesterday'], ['Review the old words.', 'old'], ['Quiz them on last weeks words', 'week'], ["Let's do a quick word review", 'old'], ['Review the words we learned last week', 'week'], ['Review our words from last week', 'week'], ['Review some old words', 'old'], ["Test them on last week's words", 'week']]) assert.equal(readReview(said), when, said);
  for (const said of ['Now review the words.', 'Review the words at home.', "Everyone, review last week's words.", 'Last week we learned some words.', 'Review your old words.', 'Vocabulary review.', "Practice yesterday's words."]) assert.equal(readReview(said), null, said);
});
test('words of last week come from last week', () => {
  let list = learn(learn(learn(learn({}, 'old', 1), 'monday', 4), 'friday', 8), 'today', 12);
  assert.deepEqual(wordsFor(list, 'week', at(12)).words.map(({ word }) => word), ['monday', 'friday']);
  assert.deepEqual(wordsFor(list, 'lesson', at(12)).words.map(({ word }) => word), ['friday']);
  assert.deepEqual(wordsFor(list, 'old', at(12)).words.length, 3, 'not those of today');
  const other = wordsFor(list, 'yesterday', at(12));
  assert.equal(other.exact, false);
  assert.equal(other.words.length, 3);
  assert.deepEqual(wordsFor(learn({}, 'new', 12), 'week', at(12)).words, []);
});
test('a missed word comes back sooner than a known one', () => {
  let list = learn(learn({}, 'known', 4), 'missed', 4);
  list = answered(answered(list, 'known', true, at(5)), 'missed', false, at(5));
  assert.equal(list.missed.due, dayOf(at(6)));
  assert.equal(list.known.due, dayOf(at(8)));
  assert.deepEqual(wordsFor(list, 'old', at(12)).words.map(({ word }) => word), ['missed', 'known']);
  assert.equal(answered(answered(list, 'known', true, at(8)), 'missed', true, at(8)).missed.missed, false);
  const same = answered(list, 'missed', true, at(5)); // asked once more at the end of the same quiz
  assert.equal(same.missed.missed, true);
  assert.equal(met(answered(list, 'missed', null, at(6)), { word: 'missed', meaning: 'x' }, at(6)).missed.missed, true);
  assert.deepEqual(tidy(list, at(5) + 400 * 86400000), {});
});
test('hears harder, easier, and answers of everybody', () => {
  assert.deepEqual(readActivity('Ask an easier question.'), { do: 'ask', what: null, level: -1 });
  assert.deepEqual(readActivity('Ask a harder question about paragraph two.'), { do: 'ask', what: 'paragraph two', level: 1 });
  assert.deepEqual(readActivity('Everybody answers.'), { do: 'together', what: null });
  for (const said of ['Everyone, answer the questions.', 'Everybody answer number three.', 'Try a harder one.', 'The harder question.', 'This question is harder.', 'Is it easier?', 'Everyone has the answers.']) assert.equal(readActivity(said), null, said);
  for (const said of ['We got it', 'They got it', 'Repeat that again', 'Ask it again', 'I missed the bus', 'One, two, three']) assert.equal(readCardTalk(said), null, said);
  for (const said of ['Everybody answers this question', "Let's have everyone answer", 'Let everybody answer']) assert.equal(readActivity(said)?.do, 'together', said);
  for (const said of ['Everybody, show your answers', 'Show us your answers', 'Three two one, show me your answer', "Time's up"]) assert.equal(readCardTalk(said)?.do, 'now', said);
  assert.deepEqual(readActivity('Ask them something harder'), { do: 'ask', what: null, level: 1 });
  for (const said of ['Try a harder one', 'Make the question harder']) assert.deepEqual(readCardTalk(said), { do: 'level', level: 1 });
  assert.equal(readCardTalk('Everyone, answer this question')?.do, 'together');
  assert.deepEqual(readCardTalk('Nobody knew that word'), { do: 'missed' });
  assert.deepEqual(readCardTalk('They got it wrong.'), { do: 'missed' });
});
test('a choice that is also right is left out', () => {
  const sentences = ['The fox has huge ears and thick fur.', 'It sleeps under the sand.'];
  const [one] = checkChoices([{ question: 'What does the fox have?', answer: 'huge ears', wrong: ['thick fur', 'long horns', 'a blue tail', 'ears'] }], sentences);
  assert.deepEqual(one.wrong, ['Long horns', 'A blue tail']);
  assert.deepEqual(checkChoices([{ question: 'What does the fox have?', answer: 'huge ears', wrong: ['thick fur', 'long horns'] }], sentences), []);
});
