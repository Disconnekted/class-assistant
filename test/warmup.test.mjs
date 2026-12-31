import test from 'node:test';
import assert from 'node:assert/strict';

globalThis.window ??= { desktop: {} };
const { checkOpeners, checkPairs, guessesFrom, openerStarter, readWarmTalk, readWarmUp } = await import('../src/renderer/warmup-talk.mjs');
const { cluesIn, settleType, typeByRules, typeChoices, TYPES } = await import('../src/renderer/text-type.mjs');

const SLEEP = ['While you are resting, your brain is busy sorting what you learned during the day.', 'Most children need between nine and eleven hours each night.', 'Some people argue that long naps stop headaches because nobody is tired.', 'Good habits make it easier to sleep.'];

test('a warm-up is wished for in many ways, and words to the students start nothing', () => {
  for (const said of ['Warm up.', "Okay, let's do a quick warm-up before we read.", 'Introduce this passage.', 'Get them ready to read.', 'Start the warmup.', 'Warm them up.', 'Warm up for this passage.']) assert.equal(readWarmUp(said), 'start', said);
  for (const said of ['Everyone, warm up your voices.', 'It will warm up later.', 'Introduce yourself.', 'Get ready to read.', 'Look at our ideas about frogs.', 'Were you right?', "Let's see your ideas."]) assert.equal(readWarmUp(said), null, said);
  assert.equal(readWarmUp('Look back at our ideas.'), 'ideas');
  for (const said of ['Check our guesses.', 'Were our guesses right?']) assert.equal(readWarmUp(said), 'guesses', said);
});

test('what is said during a warm-up', () => {
  const does = { next: ['Next.', 'Go on.', 'Next word.'], skip: ['Skip the words.', 'Skip this.'], back: ['Go back.'], show: ['Show the meaning.', 'Show me.', 'Show the answer.'], other: ['Another question.'], take: ['Undo.'], read: ['Now read.', "Now let's read the passage.", 'Stop the warm-up.', 'Now we can read.'] };
  for (const [name, all] of Object.entries(does)) for (const said of all) assert.equal(readWarmTalk(said)?.do, name, said);
  assert.deepEqual(readWarmTalk('Number three, most of you say no.'), { do: 'vote', number: 3, yes: false });
  assert.equal(readWarmUp('Were we right?'), 'right');
  for (const said of ['What do you think these words mean?', 'What do you think of?', 'So, what do we know about bees?']) assert.equal(readWarmTalk(said)?.do, 'asks', said);
  assert.equal(readWarmTalk('What does this word mean?')?.do, 'show');
  for (const said of ['Can you read it?', 'Read it.', 'You can read.', 'They eat fish.', 'Read paragraph 2.', 'One frog is right there.']) assert.equal(readWarmTalk(said), null, said);
});

test('first questions are about the students, and tell nothing of the passage', () => {
  const about = { title: 'Why Do We Need Sleep?', about: 'sleep', text: SLEEP.join(' ') };
  assert.deepEqual(checkOpeners(['Have you ever slept in a tent?', 'What does the passage say about you?', 'Do you know that your resting brain is sorting what you learned?', 'Is sleep good', 'Have you ever slept in a tent?'], about), ['Have you ever slept in a tent?']);
  assert.match(openerStarter('Have you ever seen a bee?'), /^Yes/);
});

test('a guess is only kept when it is clear which sentence the passage says', () => {
  const kept = (right, wrong) => checkPairs([{ right, wrong }], SLEEP).length;
  assert.equal(kept('Your brain sorts what you learned.', 'Your brain forgets what you learned.'), 1);
  assert.equal(kept('Good habits make it easier to sleep.', 'Bad habits make it harder to sleep.'), 0, 'both are true');
  assert.equal(kept('Long naps do not stop headaches.', 'Long naps stop headaches.'), 0, 'somebody in the passage says it');
  assert.equal(kept('Children need nine hours each night.', 'It is a small house.'), 0);
  assert.equal(kept('Dragons need gold.', 'Dragons need silver.'), 0, 'not in the passage');
});

test('sentences that only seem right or wrong are left out', () => {
  const passage = ['Penguins cannot fly, but they swim very well.', 'At night deserts are cold.', 'Honeybees live in large hives.', 'The father keeps the egg warm.'];
  const known = new Map([['large', { same: new Set(['big']), opposite: new Set(['small']) }], ['mother', { same: new Set(), opposite: new Set(['father']) }]]);
  const kept = (right, wrong) => checkPairs([{ right, wrong }], passage, known).length;
  assert.equal(kept('Penguins fly very well.', 'Penguins fly badly.'), 0);
  assert.equal(kept('Deserts are hot at night.', 'Deserts are cold at night.'), 0);
  assert.equal(kept('The mother keeps the egg warm.', 'The mother eats the egg.'), 0);
  assert.equal(kept('Honeybees live in large hives.', 'Honeybees live in big hives.'), 0);
  assert.equal(kept('Honeybees live in large hives.', 'Honeybees live in small hives.'), 1);
});

test('the class sees at least one of each kind', () => {
  const pairs = ['a', 'b', 'c'].map((name, i) => ({ right: `${name} yes`, wrong: `${name} no`, sentence: i }));
  for (const random of [() => 0, () => 0.99]) { const made = guessesFrom(pairs, random); assert.ok(made.some(({ yes }) => yes) && made.some(({ yes }) => !yes)); for (const one of made) assert.equal(one.says.endsWith('yes'), one.yes); }
  assert.deepEqual(guessesFrom([]), []);
});

test('the kind of text, from its title and words', () => {
  assert.equal(typeByRules('How to Make a Kite', 'First, cut the paper.'), 'steps');
  assert.equal(typeByRules('Should We Have Pets?', 'In my opinion, yes.'), 'opinion');
  assert.equal(typeByRules('Bees', 'Bees live in hives. They make honey.'), 'facts');
  assert.equal(settleType('cause', 'Floods', 'Floods come after rain.'), 'cause');
  assert.equal(settleType('two sides', 'Should Children Work?', 'Some people say yes. Others say no.'), 'two sides');
  assert.equal(settleType('nonsense', 'Bees', 'Bees live in hives.'), 'facts');
  assert.equal(settleType('story', 'Lost', '“I think it is a dog,” said Mina.'), 'story');
  for (const type of Object.keys(TYPES)) { const made = typeChoices(type, (list) => list); assert.equal(new Set(made).size, 3); assert.ok(made.includes(type) && !TYPES[type].not.some((one) => made.includes(one))); }
});

test('only words that the passage has are named to look for', () => {
  assert.deepEqual(cluesIn('cause', 'It floods because of rain. Therefore people leave.'), ['because of', 'therefore']);
  assert.deepEqual(cluesIn('story', 'The authentic onethen.'), []);
});
