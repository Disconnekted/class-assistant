import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { groupsOf, pickNext, readActivity, readCardTalk, splitActivities, starterFor } from '../src/renderer/activity-talk.mjs';
import { bestSentence, checkQuestions } from '../src/renderer/questions.mjs';

const same = (said, wish) => assert.deepEqual(readActivity(said), wish, said);
test('hears wishes for questions', () => {
  same('Ask a question about paragraph two.', { do: 'ask', what: 'paragraph two' });
  same('Okay, ask them some questions about the second paragraph.', { do: 'ask', what: 'the second paragraph' });
  same('Give me a question.', { do: 'ask', what: null });
  same('Um, ask a question', { do: 'ask', what: null });
  same('Make three comprehension questions about this passage.', { do: 'ask', what: 'this passage' });
  same('Now quiz them on the first body paragraph.', { do: 'ask', what: 'the first body paragraph' });
  same('Question about paragraph 3', { do: 'ask', what: 'paragraph 3' });
  for (const said of ['Can anyone ask a question about paragraph two?', 'Do you have a question?', 'Any questions?', 'Look at question two.', 'Answer the questions about the passage.', 'Good question.', 'The question is about the passage.', 'Read the question.', 'Write the question in your book.', 'Write a question in your notebook.', 'Who can ask me a question?', 'Another question.', 'Everyone, write a question about the paragraph.', 'Now write two questions about the story.', 'Can you ask me a question?', 'Okay, questions about this?', 'Now show me the question.', 'Everyone, ask a question about the story.', 'You ask a question about paragraph two.']) same(said, null);
});
test('hears wishes for a quiz, a student and groups', () => {
  for (const said of ['Word quiz.', "Let's do a word quiz.", 'Quiz them on the words.', 'Quiz the class on the key words', 'Start a vocabulary quiz please', 'Quiz them.', "Let's do a quiz."]) same(said, { do: 'quiz' });
  for (const said of ['There is a quiz tomorrow.', 'Study for the vocabulary quiz.', 'Review the words at home.', 'The word quiz is on Friday.', 'Now review the words.', 'Please practice the words.', "We're going to have a vocabulary test.", 'Everyone, review the vocabulary.']) same(said, null);
  for (const said of ['Pick a student.', 'Okay, pick someone.', 'Choose a student to answer the question.', 'Pick someone else.', 'Choose another student to answer.', 'Pick a random name']) same(said, { do: 'pick' });
  for (const said of ['Choose someone to work with.', 'Pick one person to speak.', 'Now choose someone.', 'Choose a person.', 'Everyone, pick a name.', 'Pick a word.', 'Someone read, please.', 'Pick a student and describe them.']) same(said, null);
  same('Put them in pairs.', { do: 'groups', size: 2 });
  same('Make groups of three.', { do: 'groups', size: 3 });
  same('Make teams of three students.', { do: 'groups', size: 3 });
  same('Split the class into four teams.', { do: 'groups', many: 4 });
  same('Get into pairs.', null);
});
test('hears what is said while a card is open', () => {
  assert.deepEqual(readCardTalk('Okay, show the answer.'), { do: 'answer' });
  assert.deepEqual(readCardTalk('Next question.'), { do: 'next' });
  assert.deepEqual(readCardTalk('Close the quiz.'), { do: 'close' });
  assert.deepEqual(readCardTalk("The answer is B.", { choices: true }), { do: 'letter', index: 1 });
  assert.deepEqual(readCardTalk('Ask another question.'), { do: 'next' });
  assert.deepEqual(readCardTalk('Letter A.', { choices: true }), { do: 'letter', index: 0 });
  for (const said of ["What's the answer?", 'Can you tell me the answer?', "It's a...", 'The answer is a', 'The answer is because it was cold.', 'Next page.', 'Close the board.', "It's a frog."]) assert.equal(readCardTalk(said, { choices: true }), null, said);
});
test('several things said together are done in order', () => {
  assert.deepEqual(splitActivities('Give them five minutes. Good. Then put them in pairs.'), ['Give them five minutes. Good.', 'Then put them in pairs.']);
  assert.deepEqual(splitActivities('Ask a question about paragraph two. Pick a student.'), ['Ask a question about paragraph two.', 'Pick a student.']);
  assert.equal(splitActivities('Look here. Underline the title.'), null);
});
test('everyone has a turn before anyone has a second one', () => {
  const names = ['Ann', 'Ben', 'Cho', 'Dan'];
  let had = [];
  const picked = Array.from({ length: 8 }, () => { const next = pickNext(names, had); had = next.had; return next.name; });
  assert.deepEqual(picked.slice(0, 4).sort(), names);
  assert.deepEqual(picked.slice(4).sort(), names);
  assert.notEqual(picked[3], picked[4]);
  assert.equal(pickNext(['Ann'], ['Ann']).name, 'Ann');
});
test('no group has one person', () => {
  const names = 'abcdefg'.split('');
  for (const size of [2, 3, 4]) { const groups = groupsOf(names, { size }); assert.ok(groups.every((group) => group.length >= 2)); assert.deepEqual(groups.flat().sort(), names); }
  assert.deepEqual(groupsOf(names, { size: 4 }).map(({ length }) => length), [4, 3]);
  assert.equal(groupsOf(names, { many: 3 }).length, 3);
  assert.deepEqual(groupsOf(['a'], { size: 2 }), [['a']]);
});
test('an answer can begin with words that fit the question', () => {
  assert.match(starterFor('Why did the fox dig?'), /because/);
  assert.match(starterFor('What is this passage mostly about?'), /mostly about/);
});

const passage = ['Desert days are very hot, but the nights are cold.', 'The fennec fox has huge ears that let heat leave its body.', 'Many small animals sleep under the sand until the evening.'];
test('only questions that the passage answers are kept', () => {
  const kept = checkQuestions([
    { question: 'What does the fennec fox have?', answer: 'huge ears' },
    { question: 'What does the camel drink?', answer: 'salty lake water' },
    { question: 'Tell me about the sand', answer: 'the sand' },
    { question: 'What does the fennec fox have?', answer: 'ears' },
    { question: 'Do foxes have huge ears?', answer: 'huge ears' },
    { question: 'How many foxes live there?', answer: '40 foxes' },
  ], passage);
  assert.deepEqual(kept.map(({ question, sentence }) => [question, sentence]), [['What does the fennec fox have?', 1]]);
});
test('a question about the whole passage is kept', () => {
  assert.equal(checkQuestions([{ question: 'What is the passage mostly about?', answer: 'animals in hot days and cold nights' }], passage).length, 1);
});
test('the window may ask the AI model for everything that it can do', () => {
  const read = (file) => readFileSync(new URL(`../src/${file}`, import.meta.url), 'utf8');
  const allowed = read('main.js').match(/\[([^\]]+)\]\.includes\(job\)/)[1].match(/\w+/g);
  const asked = [...read('renderer/ai.mjs').matchAll(/\bask\('(\w+)'/g)].map(([, job]) => job);
  assert.equal(asked.length, 8);
  assert.deepEqual([...allowed].sort(), [...asked].sort());
});
test('finds the sentence that holds the answer', () => {
  assert.equal(bestSentence('Where do small animals sleep?', 'under the sand', passage), 2);
});

test('in a long book, the pages that share words with the topic are read first', async () => {
  const { likeliestFirst } = await import('../src/renderer/meaning.mjs');
  const texts = ['The book is about nature.', 'Birds build a nest.', 'The nature of wind.', 'Rivers carry pollution to the sea.'];
  const text = texts.join('\n');
  let at = 0;
  const pages = texts.map((one) => { const page = { start: at, end: at + one.length }; at += one.length + 1; return page; });
  assert.deepEqual(likeliestFirst(text, pages, 2, 'pollution in rivers').map((page) => pages.indexOf(page)), [3, 1, 0, 2]);
});

test('an answer leaves out what the question says, and is not cut in the middle', async () => {
  const { isWhole, shortAnswer } = await import('../src/renderer/questions.mjs');
  assert.equal(shortAnswer('What do clothes show?', 'clothes show who we are'), 'who we are');
  assert.equal(shortAnswer('What must campers do?', 'campers must solve problems'), 'solve problems');
  assert.equal(shortAnswer('What was the largest boat?', 'The Star was the largest boat'), 'The Star');
  assert.equal(shortAnswer('What can lead to floods?', 'Heavy rain and melting snow can all lead to floods'), 'Heavy rain and melting snow');
  assert.equal(shortAnswer('Why did they rest?', 'they were tired and hungry'), 'they were tired and hungry');
  assert.equal(isWhole('personality and cost', 'Uniforms limit personality and cost too much.'), false);
  assert.equal(isWhole('books or trips', 'They could buy books or trips instead.'), true);
});
test('questions that nobody can answer alone, or that turn the passage round, are left out', () => {
  const text = ['These round stones are called pebbles.', 'Noise can keep people awake at night.', 'The bridge is made of stone and wood.'];
  const kept = (question, answer) => checkQuestions([{ question, answer }], text).length;
  assert.equal(kept('What are these stones called?', 'pebbles'), 0);
  assert.equal(kept('What can keep people awake during the day?', 'noise'), 0);
  assert.equal(kept('What can keep people awake at night?', 'noise'), 1);
  assert.equal(kept('What does the bridge made of?', 'stone and wood'), 0);
  assert.equal(kept('What is the bridge made of?', 'stone and wood'), 1);
});
