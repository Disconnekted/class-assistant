// A whole lesson, from opening the book to saving it, spoken the way the teacher speaks. Every line must pass before an update goes out.
// Each line is [what was heard, what the app must answer (null: it must do nothing), and a check of what is on the screen or saved].
// Usage: npm run test:lesson
import assert from 'node:assert/strict';
import { existsSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'lesson');
rmSync(profile, { recursive: true, force: true });
const t = await launch({ profile });
const book = path.join(out, 'Lesson.pdf');
await printFile(t.app, path.join(root, 'tools', 'passage.html'), book);
await t.openFile(book);

const words = (mark) => (mark.text ?? '').replace(/\s+/g, ' ').trim();
const last = async (type, start) => { const mark = (await t.marks()).at(-1); assert.equal(mark?.type, type); assert.ok(words(mark).startsWith(start), `marked “${words(mark).slice(0, 60)}”`); };
const total = async (count) => assert.equal((await t.marks()).length, count);
const boxes = () => t.page.locator('#board .box .words > span:last-of-type').allTextContents();
const shown = () => t.page.locator('.page:visible').count();

const LESSON = [
  '1. Ordinary talk does nothing',
  ['Good morning everyone.', null], ['Open your books, please.', null], ['How was your weekend?', null], ['Mina, sit down please.', null],
  ['Yesterday we highlighted the important parts, remember?', null], ['I will underline the good points in your essays tomorrow.', null],
  '2. The teacher\'s own try-out: places by counting',
  ['Underline paragraph two.', /^Underlined/, () => last('underline', 'Inside the hive')],
  ['Undo.', /^Undid/, () => total(0)],
  ['Underline paragraph 1, line 1.', /^Underlined line 1 of paragraph 1/, () => last('underline', 'Honeybees are among')],
  ['Highly', null], ['Line 2.', /^Highlighted line 2/, () => last('highlight', 'flower, which helps')],
  ['Paragraph 2, highlight line 1.', /^Highlighted line 1 of paragraph 2/, () => last('highlight', 'Inside the hive')],
  ['Pack of two, highlight line two.', /^Highlighted line 2 of paragraph 2/, () => last('highlight', 'bees build new rooms')],
  ['Highlight the last paragraph.', /^Highlighted/, () => last('highlight', 'Today, many hives')],
  ['underline it too.', /^Underlined/, () => last('underline', 'Today, many hives')],
  ['Delete all.', /^$/, () => total(6)],
  ['Okay.', null, () => total(6)],
  ['Delete it.', /^Deleted 6 marks/, () => total(0)],
  ['Undo', /^Undid/, () => total(6)],
  '3. Words and ideas in the passage',
  ['Underline danger and write some synonyms.', /Wrote “= /],
  ['Synonym for useful', /Wrote “= |don't know an everyday/],
  ['Underline the transition words.', /transition words? on page 1/],
  ['Highlight the main ideas.', /main ideas? on page 1/],
  ['Does everyone understand this word?', null], ['Look at me, please.', null],
  ['Underline paragraph one.', /^Underlined/, () => t.say('write a note: remember homework', /^Note added/)], // typed in between
  ['Line three.', /./, async () => assert.ok((await t.marks()).some((mark) => mark.type === 'note' && /remember homework/i.test(mark.text)), 'the note is gone')],
  '4. Two pages at once',
  ['Show pages 1 and 2 together.', /^Showing pages 1 and 2/, async () => assert.equal(await shown(), 2)],
  ['On the right page, underline paragraph 3, line 1.', /on page 2/, () => last('underline', 'Maps became better')],
  ['Back to one page.', /^Showing page/],
  ['Go to page one.', /^Went to page 1/],
  '5. Brainstorming',
  ["Let's brainstorm ideas about summer.", /^Brainstorming about summer/],
  ['Good, swimming.', /^Added “Swimming”/], ['What else?', null], ['Yes, ice cream.', /^Added “Ice cream”/], ['Tom, please be quiet.', null], ['Very good!', null],
  ['Okay, stop.', /^Finished/, async () => assert.deepEqual(await boxes(), ['Swimming', 'Ice cream'])],
  ['Swimming is fun.', null, async () => assert.equal((await boxes()).length, 2)],
  '6. Explaining an example, then using it for questions',
  ['Let me explain the homework.', null], ['Let me show you something funny.', null],
  ['Let me explain. Highlight the first sentence.', /highlighted/i],
  ['Let me explain the life cycle of a frog.', /^Listening to your explanation/],
  ['First the frog drinks the water.', 'drawn'], ['Undo.', /^Undid/], ['First the frog lays its eggs in the water.', 'drawn'], ['Then the eggs hatch into tadpoles.', 'drawn'], ['Minsu, please sit down now.', null], ['Undo.', /^Undid/], ['Then the eggs hatch into tiny tadpoles.', 'drawn'], ['Next, they grow legs.', 'drawn'],
  ['Finally, it becomes an adult frog, and the whole thing starts again.', 'drawn'],
  ["That's it.", /^Finished the drawing/, async () => { assert.equal(await t.page.inputValue('#board-kind'), 'cycle'); assert.equal((await boxes()).length, 4); }],
  ['Hide the answers.', /^Hid/, async () => assert.equal(await t.count('#board .covered'), 4)],
  ['What happens first?', null], ['Show the next one.', /^Showing “The frog lays/, async () => assert.equal(await t.count('#board .covered'), 3)],
  ['Put your phones away.', null], ['We have five minutes left.', null],
  ['Can you erase the board?', /^$/, async () => assert.equal((await boxes()).length, 1)], ['No.', /^Kept/],
  ['Close the board.', /^Closed/],
  ['Compare cats and dogs.', /^Started/], ['Remove cats.', /heading/], ['Change cats to lions.', /^Changed/, async () => assert.match(await t.page.textContent('#board-sheet'), /Lions/)],
  ['Delete the board.', /^$/], ['Yes, delete it.', /^Deleted the drawing/],
  '7. Homework',
  ["We'll look at page two tomorrow.", null], ["What's on the next page?", null],
  ['For homework, finish page two for Friday.', /./, async () => assert.match(await t.page.textContent('#show-tasks'), /1/)],
];

const failed = [];
let lines = 0;
for (const line of LESSON) {
  if (typeof line === 'string') { console.log(`\n${line}`); continue; }
  const [heard, reply, check] = line;
  lines += 1;
  const before = JSON.stringify(await t.marks());
  let answer = '';
  try {
    answer = await t.hear(heard);
    await t.page.waitForTimeout(250);
    if (reply === null) { assert.equal(answer, '', `it should do nothing, but said “${answer}”`); assert.equal(JSON.stringify(await t.marks()), before, 'the marks changed'); }
    else if (reply === 'drawn') assert.equal(answer, 'Part of the drawing');
    else assert.match(answer, reply);
    await check?.();
    console.log(`  ok    ${heard}`);
  } catch (error) { failed.push(heard); console.log(`  WRONG ${heard}\n        answered “${answer}”; ${error.message.split('\n')[0]}`); }
}

// Saving, closing and opening again keeps the marks and the drawings.
console.log('\n8. Saving and coming back');
const kept = (await t.marks()).length;
const copy = path.join(out, 'lesson-copy.pdf');
rmSync(copy, { force: true });
await t.saveAs(copy);
assert.ok(existsSync(copy) && statSync(copy).size > 1000);
await t.app.close();
const again = await launch({ profile });
await again.page.click('#library .entry >> text=Lesson');
await again.ready();
assert.equal((await again.marks()).length, kept);
assert.match(await again.hear('Show the board.'), /life cycle of a frog/i);
await again.app.close();
console.log(`  ok    ${kept} marks and the drawings are still there`);
assert.deepEqual(errors, []);
console.log(`\n${lines - failed.length} of ${lines} lines right`);
process.exit(failed.length ? 1 : 0);
