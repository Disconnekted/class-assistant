import test from 'node:test';
import assert from 'node:assert/strict';
import nlp from 'compromise';

globalThis.window ??= { desktop: {} };
const { readKind, readSubject, readTopic } = await import('../src/renderer/drawing-kind.mjs');
const { readBoardTalk } = await import('../src/renderer/board-talk.mjs');
const { explain } = await import('../src/renderer/explain.mjs');

test('the topic says which drawing fits', () => {
  const kinds = { cycle: ['the life cycle of a frog', 'The water cycle', 'life circle of a frog', 'the life of a butterfly', 'the stages of the life cycle of a bee', 'the four seasons'], timeline: ['the history of trains', 'the life of Marie Curie'], steps: ['how to make tea', 'the steps of making bread', 'how we make paper'], compare: ['the difference between cats and dogs', 'the difference between the water cycle and the rock cycle', 'how frogs and toads are different'], cause: ['the causes and effects of floods', 'what happens when it rains'], map: ['the parts of a plant', 'three kinds of sharks', 'the types of history books'] };
  for (const [kind, all] of Object.entries(kinds)) for (const topic of all) assert.equal(readTopic(topic).kind, kind, topic);
  for (const topic of ['why rivers flood', 'frogs', 'my bicycle', 'a cycle lane', 'how plants grow', 'the life of a farmer in the Middle Ages', '']) assert.equal(readTopic(topic).kind, undefined, topic);
  assert.deepEqual(readTopic('the moon with a cycle'), { topic: 'the moon', kind: 'cycle' });
  assert.deepEqual([readBoardTalk('Let me explain the life cycle of a frog.')].map(({ topic, kind }) => [topic, kind]), [['the life cycle of a frog', 'cycle']]);
});

test('after "Let me explain", the first words may say what it is about', () => {
  for (const said of ['The life cycle of a frog.', 'This is the life cycle of a frog.', 'Okay, today we will look at the life cycle of a frog.', 'The life cycle of a frog has four stages.']) { const subject = readSubject(said); assert.equal(subject?.kind, 'cycle', said); assert.match(subject.topic, /^the life cycle of a frog$/i); assert.equal(subject.alone, true); }
  assert.equal(readSubject('The life cycle of a frog. First, it lays eggs.').alone, false);
  for (const said of ['First, the frog lays eggs.', 'The water goes up in the cycle.', 'A volcano erupts.', 'He rides a cycle to school.', 'Dogs are friendly.', 'Frogs live in many parts of the world.', 'What happens when the egg hatches?', 'Water moves in a cycle.', 'Bears eat different kinds of food.', 'People make history.', 'Do you know the life cycle of a frog?', 'The parts of a plant need water.']) assert.equal(readSubject(said), null, said);
});

test('the kind of a drawing is chosen in many ways', () => {
  for (const said of ['I want a cycle.', "I'd like a cycle.", 'Can we have a cycle?', 'Cycle.', 'Use a cycle.', 'Change the type to cycle.', 'Switch to a cycle diagram.', 'It should be a cycle.', 'No, I mean a cycle.', 'Make it a circle.', 'Cycle mind map.', 'We need a cycle for this.']) { assert.equal(readKind(said), 'cycle', said); assert.deepEqual(readBoardTalk(said, { open: true }), { do: 'turn', kind: 'cycle' }, said); }
  for (const said of ['Circle the answer.', 'The cycle starts again.', 'It is a long process.', 'Make steps to the door.', 'The steps.', 'Now the steps.', "That's a circle.", 'We need a circle.', 'The comparison.', 'Cause and effect.', "It's a cycle."]) assert.equal(readKind(said), null, said);
});

test('words that are for the students start nothing', () => {
  assert.equal(readKind("It's a cycle.", { explaining: true }), 'cycle');
  for (const said of ['Use a mind map for your homework.', 'Use a venn diagram with your partner.', 'Use the steps on page five.', 'Use the process of elimination.', 'Use the web.', 'Give me the steps.', 'Can you draw the water cycle?', "Let's do the water cycle.", 'Show me the history of Korea on the map.', 'Draw the life cycle of a frog in your notebook.', 'Make the history of your family.']) assert.equal(readBoardTalk(said, { spoken: true }), null, said);
  assert.deepEqual(readBoardTalk('I want a timeline about trains.'), { do: 'start', kind: 'timeline', topic: 'trains' });
});

test('boxes stay when the first date comes, and both sides have a name', () => {
  const korea = explain(nlp, ['People lived in small villages.', 'They grew rice.', 'In 1443, King Sejong made Hangul.'], { topic: 'the history of Korea', kind: 'timeline' });
  assert.equal(korea.items.length, 3);
  const { topic, kind } = readTopic('how cats and dogs are different');
  assert.deepEqual(explain(nlp, ['Cats are quiet.', 'Dogs are loud.'], { topic, kind }).sides, ['Cats', 'Dogs']);
});

test('a short step counts when the kind is known', () => {
  const made = explain(nlp, ['The sun heats the sea.', 'Water goes up into the air.', 'Clouds form.', 'You see?', 'Pretty cool.', 'Look here.', 'No talking.', 'Then it rains.'], { topic: 'the water cycle', kind: 'cycle' });
  assert.deepEqual(made.items.map(({ text }) => text), ['The sun heats the sea', 'Water goes up into the air', 'Clouds form', 'It rains']);
});
