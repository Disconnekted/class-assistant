import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInstruction, readPiece } from '../src/renderer/command.mjs';
import { inColumns } from '../src/renderer/columns.mjs';
import { countedParagraphs, titleOf } from '../src/renderer/places.mjs';
import { readPosition } from '../src/renderer/positions.mjs';

const read = (text) => parseInstruction(text, { spoken: true }).commands.map(({ style, place, within, readings }) => ({ style, at: (place ?? within)?.at, page: (place ?? within)?.page, words: readings?.[0].target }));
const one = (text) => read(text)[0];

test('a line inside a paragraph, said in many ways', () => {
  const want = { paragraph: [[1, 1]], line: [[2, 2]] };
  for (const text of ['Underline paragraph 2, line 3', 'Underline line three of the second paragraph.', 'Paragraph two, underline line three.', 'In the second paragraph, underline the third line.',
    'Everyone underline paragraph to line three', 'Pack of two, underline line three.', 'Paragraph 2, line 3, underline']) {
    assert.deepEqual(one(text).at, want, text);
    assert.equal(one(text).style, 'underline', text);
  }
  assert.deepEqual(one('Highlight lines 2 to 4 of the last paragraph on page 6'), { style: 'highlight', at: { line: [[1, 3]], paragraph: [[-1, -1]] }, page: 6, words: undefined });
  assert.deepEqual(one('highlight the last two lines of paragraph one').at, { line: [[-2, -1]], paragraph: [[0, 0]] });
  assert.deepEqual(one('Highlight the word frog in paragraph 2, line 1').at, { paragraph: [[1, 1]], line: [[0, 0]] });
});

test('pieces of an instruction cut by a pause', () => {
  assert.deepEqual(readPiece('Highly'), { cue: 'Highlight' });
  assert.deepEqual(readPiece('Line 2.'), { place: 'Line 2', inner: true });
  assert.equal(readPiece('Paragraph two.').inner, false);
  assert.equal(readPiece('Highlight line one.').marked, true);
  for (const talk of ['The line was long.', 'Two', 'Highlight the frog', 'I bought a pack of two.']) assert.equal(readPiece(talk), null, talk);
});

test('scanned columns read straight across are put back in order, but not word lists', () => {
  const line = (y, ...sides) => ({ baseline: { y0: y }, height: 20, first: y === 0, words: sides.flatMap(([x, text]) => text.split(' ').map((word, i) => ({ text: word, bbox: { x0: x + i * 60, x1: x + i * 60 + 52 } }))) });
  const text = (lines) => lines.map(({ words }) => words.map((word) => word.text).join(' '));
  assert.deepEqual(text(inColumns([line(0, [0, 'a b c d'], [300, 'k l m n']), line(30, [0, 'e f g h'], [300, 'o p q r']), line(60, [0, 'i j x y'], [300, 's t u v'])])),
    ['a b c d', 'e f g h', 'i j x y', 'k l m n', 'o p q r', 's t u v']);
  const list = [line(0, [0, 'frog'], [300, 'a small green animal']), line(30, [0, 'pond'], [300, 'a small lake here']), line(60, [0, 'reed'], [300, 'a tall water plant'])];
  assert.deepEqual(text(inColumns(list)), text(list));
});

test('a printed label, a task and a footer are not part of the passage', () => {
  const blocks = ['L SET C (LEVEL 2) · WALKING OR RIDING', 'Underline main ideas. Circle transition words. Star examples.', 'Key words: exercise, traffic, weather', 'Walking to School or Taking the Bus?',
    'Imagine waking up on a cold morning. Should you walk or should you ride?', 'Some students believe that walking is better. It is free, and it wakes up the body.', 'W R I T I N G S E S S I O N 6'];
  const text = blocks.join('\n\n'), page = { start: 0, end: text.length };
  const words = (range) => text.slice(range.start, range.end);
  assert.deepEqual(countedParagraphs(text, page).map(words), blocks.slice(4, 6));
  assert.equal(words(titleOf({ text, pieces: [] }, page)), blocks[3]);
  for (const said of ['first line of the paragraph', 'the first line of this paragraph']) assert.deepEqual(readPosition(said), [{ at: { line: [[0, 0]], paragraph: 'here' } }]);
  assert.equal(readPosition('the paragraph'), null);
});

test('poems, talk and bullets still count as paragraphs', () => {
  const counted = (...blocks) => { const text = blocks.join('\n\n'); return countedParagraphs(text, { start: 0, end: text.length }).map(({ start, end }) => text.slice(start, end)); };
  const poem = ['The sun is warm\nThe sky is blue\nI walk with you today', 'The day is long.\nThe night is near.\nWe sing a song for all to hear.'];
  assert.deepEqual(counted(...poem), poem);
  const talk = ['“Where are you going so early today?” asked Tom', 'I am going to the market with my mother.', 'Who is the old man there with the dog?'];
  assert.deepEqual(counted(...talk), talk);
  const cut = ['Bees are busy all day long in the summer. They never seem to rest.', 'In the winter they stay together in the hive and keep the queen'];
  assert.deepEqual(counted(...cut), cut);
});

test('notes: where they go, and what is only talk', () => {
  const note = (text) => { const { action, ...rest } = parseInstruction(text, { spoken: true }).commands[0] ?? {}; return action === 'note' ? rest : action ?? null; };
  for (const said of ['Make a note.', 'Can you make a note here?', 'Make a note in the margin please.']) assert.deepEqual(note(said), { blank: true });
  assert.deepEqual(note('Make a note at the top.'), { side: 'top', blank: true });
  for (const said of ['Make a note at the top of the page. Check your spelling.', 'Make a note, check your spelling, at the top of the page.']) assert.equal(note(said).side, 'top', said);
  assert.equal(note('Make a note: the top of the mountain is cold').text, 'the top of the mountain is cold');
  assert.deepEqual(note('Make a note above the word often.'), { anchor: 'often', blank: true, above: true });
  assert.deepEqual(note('Make a note next to it please.'), { anchor: 'it', blank: true });
  assert.deepEqual(note('Make a note next to theory, important idea.'), { anchor: 'theory', text: 'important idea' });
  assert.equal(note('Make a note by Friday.').anchor, undefined);
  assert.equal(note('Make a note next to Mr. Smith.').anchor, 'Mr. Smith');
  for (const said of ['What is a synonym?', 'What is the opposite?', 'Look at the text.', "Let's go over what happened on the first page."]) assert.ok(!note(said) || note(said) === 'ignore', said);
  assert.equal(note('Synonym.'), 'define');
  assert.equal(note('Find the passage.'), 'passage');
  assert.equal(note('Go back to the page, the first page.'), 'page');
  assert.equal(parseInstruction('Go back to page 12, the first page of the unit.', { spoken: true }).commands[0].page, 12);
});

test('the title under a larger blue label, and worksheets', () => {
  const make = (...blocks) => { const text = blocks.map(([words]) => words).join('\n\n'); let at = 0; const pieces = blocks.map(([words, height]) => { const piece = { start: at, end: at + words.length, height }; at += words.length + 2; return piece; }); return { text, pieces, page: { start: 0, end: text.length } }; };
  const title = (read) => { const at = titleOf(read, read.page); return at && read.text.slice(at.start, at.end); };
  const counted = ({ text, page }) => countedParagraphs(text, page).map(({ start, end }) => text.slice(start, end));
  const body = 'Many children like to spend the evening with a screen. Others would rather sit down with a good story. Which one is better for them, and why do people disagree so much about it?';
  for (const name of ['Trains or Planes?', 'Walking to School or Taking the Bus?', 'Will Robots Teach Our Classes']) {
    const read = make(['D SET A (LEVEL 1) · TRAINS OR PLANES', 16.5], ['Underline main ideas. Circle transition words.', 10], [name, 15], [body, 12], ['E S S A Y W R I T I N G 2', 8]);
    assert.equal(title(read), name);
    assert.deepEqual(counted(read), [body]);
  }
  assert.equal(title(make(['Student Book', 8], ['THE LOST DOG', 22], ['By Maria Lopez', 11], [body, 12])), 'THE LOST DOG');
  assert.equal(title(make(['UNIT 3 READING', 14], ['THE WATER CYCLE', 14], [body, 12])), 'THE WATER CYCLE');
  assert.equal(title(make(['Trains and Planes', 20], ['Some people love trains.', 12], ['Fast Food Facts', 20], [body, 12])), 'Trains and Planes');
  assert.deepEqual(counted(make([body, 12], ['1. The boy in the story was sad because his dog had run away from home.', 11])), [body]);
  assert.equal(counted(make(['Good Morning Grandma Rose!', 12], [body, 12])).length, 2);
  assert.match(title(make(['R SET C · PASSAGE ORGANIZER', 16], ['S SET C · COMPREHENSION', 16], ['1. What is it about?', 11])), /^R SET C/);
  assert.deepEqual(counted(make(['E S S A Y W R I T I N G S E S S I O N 2', 8])), []);
  const numbered = ['1. Many pupils carry heavy bags every day. Their backs begin to hurt after a while.', '2. Some pupils buy sweets after school. They are not hungry for dinner later on.'];
  const mixed = [numbered[0], '2. What can schools do about it? They can give every pupil a locker near the classroom.', numbered[1].replace('2.', '3.')];
  assert.deepEqual(counted(make(...mixed.map((words) => [words, 11]))), mixed);
  const short = ['1. School uniforms save time in the morning.', '2. School lunches should be free for everyone.'];
  assert.deepEqual(counted(make(...[...numbered, ...short].map((words) => [words, 11]))), numbered);
  assert.deepEqual(counted(make(...numbered.map((words) => [words, 11]), ['3. What does the writer think?', 11], ['a ) yes it is good b ) no it is not good', 11])), numbered);
});
