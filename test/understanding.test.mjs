import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInstruction, toNumber } from '../src/renderer/command.mjs';
import { findBestReading, findPlace, mostOfSentence, normalize, wholeSentence, withPunctuation } from '../src/renderer/match.mjs';

const ONE = 'A frog sat on a stone. The frog leapt above the water. She was dressed in green. Photo-\nsynthesis is how plants make food.\n';
const TWO = 'Don’t touch the cat’s education leaflet. The frog leapt above the water. It weighs 12 grams.\n';
const text = ONE + TWO;
const doc = normalize(text);
const pages = [{ start: 0, end: ONE.length }, { start: ONE.length, end: text.length }];

function mark(command) {
  if (command.place) return command;
  const found = command.readings && findBestReading(doc, command.readings, (n) => (pages[n - 1] ? [pages[n - 1]] : []));
  if (!found) return null;
  const grow = found.reading.wholeSentence ? wholeSentence : withPunctuation;
  return { ...found, texts: found.ranges.map((r) => { const g = grow(text, r); return text.slice(g.start, g.end); }) };
}
function results(input, options) {
  const { commands, message } = parseInstruction(input, options);
  assert.ok(commands.length, message);
  return commands.map(mark);
}
const first = (input) => results(input)[0];
const FROG = 'The frog leapt above the water.';

for (const said of [
  "Everyone highlight the sentence 'The frog leapt above the water'",
  'highlight the sentence “The frog leapt above the water.”',
  'okay class, can you all highlight the frog leapt above the water please',
  'highlight the sentence that says the frog leapt above the water',
  'Highlight the frog lept abov the water',
  'highlight the frog leaped above water',
  'highlight the sentence starting with the frog leapt',
  'high light the line that ends with above the water',
]) test(said, () => assert.equal(first(said).texts[0], FROG));

test('finds both places, and only one on a named page', () => {
  assert.equal(first('highlight the frog leapt above the water').ranges.length, 2);
  assert.equal(first('highlight the frog leapt above the water on page two').ranges.length, 1);
  assert.equal(first('On page 2, highlight "the frog leapt above the water"').ranges.length, 1);
  assert.equal(first('highlight on page 2 the frog leapt above the water').ranges[0].start > ONE.length, true);
  assert.equal(first('On page two highlight the frog leapt above the water').ranges.length, 1);
  assert.equal(first('highlight the frog leapt above the water on page 9'), null);
  assert.equal(first('highlight photosynthesis on page 2'), null);
});
test('colour is a colour, unless it is part of the sentence', () => {
  assert.equal(first('highlight the frog leapt above the water in green').reading.color, 'green');
  const dressed = first('highlight she was dressed in green');
  assert.equal(dressed.reading.color, undefined);
  assert.equal(dressed.texts[0], 'She was dressed in green.');
});
test('all, and several quoted things', () => {
  assert.equal(first("highlight every 'frog'").reading.all, true);
  assert.deepEqual(results("highlight 'stone' and 'grams'").map((r) => r.texts[0]), ['stone.', 'grams.']);
});
test('words split over a line, apostrophes, numbers', () => {
  assert.equal(first('highlight photosynthesis').texts[0], 'Photo-\nsynthesis');
  assert.equal(first("highlight don't touch the cat's education leaflet").texts[0], 'Don’t touch the cat’s education leaflet.');
  assert.equal(first('highlight 12 grams').texts[0], '12 grams.');
});
test('does not match inside words or guess wildly', () => {
  assert.equal(first('highlight cat'), null);
  assert.equal(first('highlight the volcano erupted at midnight'), null);
});
test('refuses what it should not do', () => {
  for (const said of ["don't highlight the frog", 'the frog', 'that was the highlight of my day', 'I asked you to highlight the frog']) assert.equal(parseInstruction(said).commands.length, 0, said);
  assert.equal(parseInstruction('highlight').commands[0].incomplete, true);
});
test('talk around the words that matter', () => {
  assert.equal(first('highlight the frog leapt above the water, and then we will talk about why it did that').texts[0], FROG);
  assert.equal(first('Highlight for me, if you can find it, the frog leapt above the water, okay?').texts[0], FROG);
});
test('misheard speech still finds the sentence, and chat does nothing', () => {
  assert.equal(results('Everyone highlight the sense of the broad left above the water.', { spoken: true })[0].texts[0], FROG);
  assert.equal(results('I like the frog leapt above the water', { spoken: true })[0].texts[0], FROG);
  assert.equal(results('I like pizza more than most things', { spoken: true })[0], null);
  assert.equal(parseInstruction('Frogs live near ponds.', { spoken: true }).commands.length, 0);
});
test('two instructions in one sentence', () => {
  const { commands } = parseInstruction('Go to page two and highlight the frog leapt above the water, then underline 12 grams');
  assert.deepEqual(commands.map((c) => [c.action, c.style ?? c.page]), [['page', 2], ['mark', 'highlight'], ['mark', 'underline']]);
  assert.equal(mark(commands[1]).ranges.length, 1);
  assert.equal(mark(commands[2]).texts[0], '12 grams.');
});
test('pages and numbers', () => {
  assert.deepEqual(['twenty-three', 'a hundred and five', 'two hundred twelve', '47'].map(toNumber), [23, 105, 212, 47]);
  const page = (said) => { const [c] = parseInstruction(said).commands; return c?.page ?? c?.step; };
  assert.equal(page('Turn to page 2, everyone.'), 2);
  assert.equal(page('Open your books to page one hundred and five'), 105);
  assert.equal(page('Page twelve, please.'), 12);
  assert.equal(page('go to the next page'), 1);
  assert.equal(page('go back to the previous page'), -1);
  assert.equal(parseInstruction('there is a lot on page 12 to read').commands.length, 0);
});
test('notes', () => {
  const note = (said) => { const { anchor, text: body } = parseInstruction(said).commands[0]; return [anchor, body]; };
  assert.deepEqual(note('Write a note next to amphibians that says, lives on land and in water.'), ['amphibians', 'lives on land and in water']);
  assert.deepEqual(note('Add a note saying test on Friday'), [undefined, 'test on Friday']);
  assert.deepEqual(note('Make a note that the test is on Friday.'), [undefined, 'the test is on Friday']);
  assert.deepEqual(note("write 'main idea' next to a frog sat on a stone"), ['a frog sat on a stone', 'main idea']);
  assert.deepEqual(note('add a note beside stone: hard'), ['stone', 'hard']);
});
test('looking things up', () => {
  const topic = (said) => parseInstruction(said).commands[0]?.topic;
  assert.equal(topic("Let's look up how long a tadpole takes to become a frog."), 'how long a tadpole takes to become a frog');
  assert.equal(topic('Can you show us a picture of a dragonfly please'), 'a dragonfly');
  assert.equal(topic('Look up at the board everyone'), undefined);
  assert.equal(topic('Okay, look up.'), undefined);
});
test('sentences and paragraphs by position', () => {
  const page = 'My Title\n\nOne is here now. Two is here now.\nThree is here now.\n\nFour is the second paragraph here. Five ends it, Dr. Smith said.\n\n7';
  const at = (said) => { const r = findPlace(page, { start: 0, end: page.length }, parseInstruction(said).commands[0].place); return r && page.slice(r.start, r.end); };
  assert.equal(at('highlight the second sentence'), 'Two is here now.');
  assert.equal(at('underline the first sentence of the second paragraph please'), 'Four is the second paragraph here.');
  assert.equal(at('highlight the last sentence in green'), 'Five ends it, Dr. Smith said.');
  assert.equal(at('highlight paragraph one on this page').startsWith('One'), true);
  assert.equal(at('highlight the ninth paragraph'), null);
});
test('stays quick on a long book', () => {
  const book = normalize('Some words that go on and on about nothing much at all, page after page.\n'.repeat(6000));
  const { commands } = parseInstruction('highlight the part about the boy, who went to the school, and then he sat down, because it was late');
  const began = performance.now();
  findBestReading(book, commands[0].readings, () => []);
  const took = performance.now() - began;
  console.log(`book search: ${Math.round(took)} ms for ${commands[0].readings.length} readings`);
  assert.ok(took < 4000, `${took} ms`);
});

test('a rough match of most of a sentence takes the whole sentence', () => {
  const at = text.indexOf('leapt');
  const { start, end } = mostOfSentence(text, { start: at, end: at + 21 });
  assert.equal(text.slice(start, end), FROG);
});

test('words between two spoken instructions, and a misheard colour', () => {
  const said = 'Now underline the first sentence of the second paragraph, and then highlight the frog leapt above the water and green.';
  const { commands } = parseInstruction(said, { spoken: true });
  assert.deepEqual([commands[0].place.index, commands[0].place.paragraph], [0, 1]);
  assert.equal(mark(commands[1]).reading.color, 'green');
});

test('misheard words at the end are left out', () => {
  assert.equal(results('Okay class on page one please highlight photosynthesis in the brain.', { spoken: true })[0].texts[0], 'Photo-\nsynthesis');
  assert.equal(results('highlight the volcano erupted at midnight and nobody saw it', { spoken: true })[0], null);
});

test('choices of a question, also half heard', () => {
  const read = (said) => { const { commands: [one] } = parseInstruction(said, { spoken: true }); return one?.action === 'answer' ? [one.number, one.text, one.style] : null; };
  for (const said of ['Question two, circle B.', 'Circle B in question two.', 'Question two. Circle the letter B.', 'Question to circle be.', 'Okay, question 2, the answer is B.']) assert.deepEqual(read(said), [2, 'B', 'circle'], said);
  assert.deepEqual(read('Question to answer is A.'), [2, 'A', 'circle']);
  assert.deepEqual(read('Highlight C in question four.'), [4, 'C', 'highlight']);
  assert.deepEqual(read('Circle B.'), [null, 'B', 'circle']);
  const order = (said) => parseInstruction(said, { spoken: true }).commands.map(({ action }) => action);
  assert.deepEqual(order('Go to page two. Question two, circle B.'), ['page', 'answer']);
  assert.deepEqual(order('Go to page two. Question two. Circle B. Underline the title.'), ['page', 'answer', 'mark']);
  assert.deepEqual(order('Delete that. Question two, circle C.'), ['erase', 'answer']);
  for (const said of ['Now write the main idea.', "Let's write down the main idea.", 'Can you see everything?']) assert.ok(order(said).every((action) => action === 'ignore'), said);
  for (const said of ['Pick a.', 'Can you choose B?', 'Everyone, choose A.', 'Circle a frog sat on a stone.', 'The question to answer is number three.', 'Circle the word be careful.']) assert.equal(read(said), null, said);
});
