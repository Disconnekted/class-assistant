import test from 'node:test';
import assert from 'node:assert/strict';
import nlp from 'compromise';
import { layOut } from '../src/renderer/board-layout.mjs';
import { readBoardTalk, readIdea, sentenceIdeas } from '../src/renderer/board-talk.mjs';
import { explain } from '../src/renderer/explain.mjs';
import { pictureFor } from '../src/renderer/picture-for.mjs';
import { PICTURES } from '../src/renderer/pictures.mjs';

const texts = ({ items }) => items.map(({ text }) => text);

test('steps, and a cycle when the end leads back to the start', () => {
  const bread = explain(nlp, ['First, you mix flour and water.', 'Then you add some yeast.', 'Finally you bake it in a hot oven.'], { topic: 'how to make bread' });
  assert.deepEqual([bread.kind, bread.title, texts(bread)], ['steps', 'How to make bread', ['Mix flour and water', 'Add some yeast', 'Bake it in a hot oven']]);
  const frog = explain(nlp, ['First the frog lays its eggs in the water.', 'Then the eggs hatch.', 'Finally it becomes an adult frog, and the whole thing starts again.']);
  assert.deepEqual([frog.kind, texts(frog)], ['cycle', ['The frog lays its eggs in the water', 'The eggs hatch', 'It becomes an adult frog']]);
});

test('dates, differences and likenesses', () => {
  const dates = explain(nlp, ['In 1492 Columbus sailed across the Atlantic.', 'And in 1969 people landed on the moon.']);
  assert.deepEqual([dates.kind, dates.items.map(({ when }) => when)], ['timeline', ['1492', '1969']]);
  const frogs = explain(nlp, ['Frogs have smooth, wet skin, but toads have dry, bumpy skin.', 'They both lay eggs in water.'], { topic: 'the difference between frogs and toads' });
  assert.deepEqual([frogs.kind, frogs.sides, frogs.items.map(({ side }) => side)], ['compare', ['Frogs', 'Toads'], [0, 1, 2]]);
  const like = explain(nlp, ['Electricity is like water in a pipe.', 'The wire is the pipe.', 'The battery is like a pump.']);
  assert.deepEqual([like.kind, like.like, texts(like)], ['compare', true, ['Wire', 'Pipe', 'Battery', 'Pump']]);
});

test('causes and their effects', () => {
  const made = explain(nlp, ["If it doesn't rain, the plants die.", 'When the plants die, the animals have no food.', 'So the animals move to another place.']);
  assert.equal(made.kind, 'cause');
  assert.deepEqual(made.items.map(({ after }) => after), [null, 0, 1, 2]);
  assert.deepEqual(texts(explain(nlp, ['He was late because he missed the bus.'])), ['He missed the bus', 'He was late']);
});

test('instructions for the board', () => {
  const has = (words) => /habitat|pond/i.test(words);
  assert.deepEqual(readBoardTalk("Okay, let's make a mind map about frogs."), { do: 'start', kind: 'map', topic: 'frogs' });
  assert.deepEqual(readBoardTalk('Compare cats and dogs').sides, ['cats', 'dogs']);
  assert.equal(readBoardTalk('Compare your answer with your partner'), null);
  assert.deepEqual(readBoardTalk('Let me explain how a volcano erupts.'), { do: 'explain', topic: 'how a volcano erupts', said: '' });
  assert.deepEqual(readBoardTalk('Add pond and river under habitat', { open: true, has }), { do: 'add', what: ['pond', 'river'], to: 'habitat' });
  assert.equal(readBoardTalk('Add pond', { has }), null, 'nothing is added while the board is closed');
  for (const text of ['Underline paragraph 2', 'Write lungs in question 3', 'Add a note next to frog', 'Next page', 'Highlight the word pond', 'Undo']) assert.equal(readBoardTalk(text, { open: true, busy: true, has }), null, text);
});

test('ideas while brainstorming, but not talk to students', () => {
  assert.deepEqual(readIdea('Good, swimming.'), ['swimming']);
  for (const text of ['What else?', 'Mina, sit down.', 'Great job everyone', 'Very good!']) assert.equal(readIdea(text), null, text);
});

test('boxes never overlap', () => {
  const size = (i) => ({ w: 120 + (i * 37) % 130, h: 50 + (i * 23) % 60 });
  for (const kind of ['map', 'steps', 'cycle', 'timeline', 'compare', 'cause']) for (const count of [1, 2, 3, 5, 8, 11]) for (const aspect of [0.6, 1, 1.8]) {
    const items = Array.from({ length: count }, (_, i) => ({ under: i % 4 === 3 ? i - 1 : null, side: i % 3, after: i && i % 3 ? i - 1 : null }));
    const sizes = { title: { w: 260, h: 60 }, items: items.map((_, i) => size(i)), sides: [{ w: 150, h: 50 }, { w: 130, h: 50 }] };
    const made = layOut({ kind, items }, sizes, aspect);
    const all = [...made.places.map((place, i) => ({ ...place, ...sizes.items[i] })), { ...made.title, ...sizes.title }, ...(made.sides ?? []).map((place, i) => ({ ...place, ...sizes.sides[i] }))];
    all.forEach((a, i) => all.slice(i + 1).forEach((b) => assert.ok(Math.abs(a.x - b.x) >= (a.w + b.w) / 2 - 0.5 || Math.abs(a.y - b.y) >= (a.h + b.h) / 2 - 0.5, `${kind}, ${count} boxes, ${aspect}`)));
  }
});

test('small pictures fit the meaning, and Windows 10 can draw them', () => {
  for (const text of ['Drops get heavy and fall', 'Rain falls to the ground', 'Falling rain', 'Trees store energy']) assert.notEqual(pictureFor(text, 'How rain forms'), '🍂', text);
  assert.equal(pictureFor('Drops get heavy and fall'), null);
  assert.equal(pictureFor('The fall of the empire'), null);
  assert.equal(pictureFor('Leaves change colour in the fall'), '🍃');
  assert.equal(pictureFor('School starts in the fall', 'School'), '🍂');
  assert.equal(pictureFor('They store it inside'), null);
  assert.equal(pictureFor('She goes to the store'), '🏪');
  for (const text of ['Fall', 'Fall begins in September', 'The fall season', 'During the fall']) assert.equal(pictureFor(text), '🍂', text);
  for (const text of ['Grocery store', 'Store', 'A toy store']) assert.equal(pictureFor(text), '🏪', text);
  for (const text of ['The stored energy is released', 'This stores energy', 'It can store energy']) assert.equal(pictureFor(text), '⚡', text);
  assert.equal(pictureFor('A digital watch'), '⌚');
  assert.equal(pictureFor('His watch broke'), '⌚');
  assert.equal(pictureFor('Watch the video'), null);
  assert.equal(pictureFor('Plants store it'), '🌿');
  assert.equal(pictureFor('The dough rises'), '🥣');
  for (const word of ['plant', 'rock', 'wood', 'nest', 'wing', 'student', 'teacher', 'scientist']) assert.ok(pictureFor(word), word);
  // These came with emoji version 13 and later: an empty box on Windows 10.
  const drawn = Object.values(PICTURES).join('');
  for (const box of ['🪴', '🪨', '🪵', '🪺', '🪽', '🫁', '🫓', '🫧', '🧑‍🎓', '🧑‍🏫']) assert.ok(!drawn.includes(box), box);
});

test('sentences read from the page become short ideas', () => {
  assert.deepEqual(sentenceIdeas('First, on a trip, you are the leader. You choose the road, and you decide where to sleep at night. Why?', { read: true }), ['you are the leader', 'You choose the road']);
  assert.ok(sentenceIdeas("First, on a trip you're the leader."));
  for (const said of ['You choose the road.', 'First, open your books.', 'Then we go home.', 'First, talk to your partner.', 'Next one is Junho.', 'Next, I will call a student.', 'Finally, you are ready.', 'Next, Mina.']) assert.equal(sentenceIdeas(said), null, said);
});
