// The teacher's own first try-out with a class book, on a page laid out the same way: a blue label, a task, key words,
// a centred title, a passage and a footer. Every line must pass before an update goes out.
// Each line is [what was heard, what the app must answer (null: it must do nothing), and a check of the marks].
// Usage: npm run test:tryout
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'tryout');
rmSync(profile, { recursive: true, force: true });
const t = await launch({ profile });
const book = path.join(out, 'Session.pdf');
await printFile(t.app, path.join(root, 'tools', 'session.html'), book);
await t.openFile(book);

const words = (mark) => (mark.text ?? '').replace(/\s+/g, ' ').trim();
const last = async (type, start) => { const mark = (await t.marks()).at(-1); assert.equal(mark?.type, type); assert.ok(words(mark).startsWith(start), `marked “${words(mark).slice(0, 60)}”`); };
const total = async (count) => assert.equal((await t.marks()).length, count);
const note = async (text) => { const mark = (await t.marks()).at(-1); assert.equal(mark?.type, 'note'); assert.match(mark.text, text); return mark; };
/** Where some words are on the page, in the same units as notes. */
const place = (id) => t.page.evaluate((wanted) => {
  const text = document.querySelector(`[data-note="${wanted}"]`).getBoundingClientRect();
  const other = [...document.querySelectorAll('.marks polygon, svg polygon')].at(-1)?.getBoundingClientRect();
  return { text: text.toJSON(), other: other?.toJSON() };
}, id);
const nearby = async (check) => { const mark = (await t.marks()).at(-1); await t.page.waitForTimeout(300); const { text, other } = await place(mark.id); assert.ok(other, 'nothing to compare with'); assert.ok(check(text, other), `note ${Math.round(text.x)},${Math.round(text.y)} word ${Math.round(other.x)},${Math.round(other.y)}`); };
const above = (text, word) => text.bottom <= word.top + word.height * 0.45 && word.top - text.bottom < 12 && text.left < word.right + 5 && text.right > word.left - 5;
const beside = (text, word) => Math.hypot(Math.max(0, text.left - word.right, word.left - text.right), Math.max(0, text.top - word.bottom, word.top - text.bottom)) < 90;
const pageShown = async (number) => { await t.page.waitForTimeout(700); assert.match(await t.page.textContent('#page-number, .page-number, #where').catch(() => t.page.textContent('body')), new RegExp(`Page ${number} of`)); };

const LINES = [
  '1. Lines, paragraphs and the title',
  ['Underline.', null], ['first line.', /^Underlined line 1/, () => last('underline', 'Imagine waking up')],
  ['first line of the paragraph.', /./, async () => { await last('underline', 'Imagine waking up'); await total(1); }],
  ['Can you highlight it?', /^Highlighted/, () => last('highlight', 'Imagine waking up')],
  ['underline where it says walking to school or taking the bus.', /^Underlined/, () => last('underline', 'Walking to School or')],
  ['Undo.', /^Undid/],
  ['Can you underline the title of this passage?', /^Underlined/, () => last('underline', 'Walking to School or')],
  ['Highlight paragraph two.', /^Highlighted/, () => last('highlight', 'Some students believe')],
  ['No, paragraph three.', /^Highlighted/, () => last('highlight', 'On the other hand')],
  ['Underline the first line of the last paragraph.', /^Underlined/, () => last('underline', 'On the other hand')],
  ['Highlight the first sentence.', /highlighted/i],
  ['Underline the main ideas.', /^Underlined 3 main ideas/],
  ['Delete all.', null], ['Delete it.', /^Deleted/, () => total(0)],
  '2. Going back',
  ['Highlight quick check.', /^Highlighted/, () => pageShown(3)],
  ['Go back to the previous page.', /page 1/, () => pageShown(1)],
  ['Go to page three.', /page 3/], ['Previous page we were looking at.', /page 1/, () => pageShown(1)],
  ['Go to page three.', /page 3/], ['Find the passage.', /^Here is the passage, on page 1/, () => pageShown(1)],
  ['Go to page two.', /page 2/], ['Go back to the page, the first page.', /page 1/, () => pageShown(1)],
  ['Undo.', /^Undid/, () => total(0)],
  '3. Reading aloud is not an explanation',
  ['Highlight.', /Tell me which/], ['Imagine waking up on a cold rainy Monday morning.', /^Highlighted/, async () => { await last('highlight', 'Imagine waking up'); assert.equal(await t.count('#board:not([hidden])'), 0); }],
  '4. Synonyms and notes',
  ['Highlight the word often.', /^Highlighted/, () => last('highlight', 'often')],
  ['Synonym.', /^Wrote “= /, async () => { await note(/^= /); await nearby(above); }], ['Tell me.', null],
  ['Undo.', /^Undid/],
  ['Make a note above the word often.', /^Note ready/, () => nearby(above)], ['Usually.', /^Note added/, async () => { await note(/^Usually$/); await nearby(above); await total(3); }],
  ['Highlight the word advantages.', /^Highlighted/],
  ['Make a note next to advantages.', /^Note ready/, () => nearby(beside)], ['Good points.', /^Note added/, async () => { await note(/^Good points$/); await nearby(beside); }],
  ['Make a note next to it saying the good side', /^Note added/, async () => { await note(/^The good side$/); await nearby(beside); }],
  ['Make a note.', /^Note ready/], ['Remember to bring your essay on Friday.', /^Note added/, () => note(/^Remember to bring/)],
  ['Undo.', /^Undid/, async () => assert.ok(!(await t.marks()).some((mark) => mark.waiting || /Remember/.test(mark.text)))],
  ['Make a note.', /^Note ready/], ['Over time people change.', /^Note added/, () => note(/^Over time people change$/)],
  ['Make a note.', /^Note ready/], ['Never mind.', /^Took/, async () => assert.ok(!(await t.marks()).some((mark) => mark.waiting))],
  ['Make a note next to photosynthesis.', /couldn't find/],
  ['Highlight paragraph two.', /ighlighted/], ['No, the word often means many times.', null, async () => assert.ok((await t.marks()).some((mark) => words(mark).startsWith('Some students')))],
  '5. An explanation in pieces',
  ['Let me explain about chores and homework.', /^Listening to your explanation/],
  ['Chores are important for children to do.', /drawing/], ['Tores help build responsibility.', /drawing/],
  ['That\'s it.', /^Finished/, async () => assert.doesNotMatch((await t.page.textContent('#board')), /Tores/)],
  ['Let me explain.', /^Listening/], ['You get home and you have to do your homework.', /drawing/], ['That means you want to study less and less.', /drawing/],
  ['And so your grades drop and you quit school.', /drawing/], ['However.', /drawing/],
  ['If you finish your homework in class, that means you have more free time after school.', /drawing/], ['and so you\'ll be happier.', /drawing/],
  ['That\'s it.', /^Finished/],
];

let lines = 0;
const failed = [];
for (const line of LINES) {
  if (typeof line === 'string') { console.log(`\n${line}`); continue; }
  const [said, answer, check] = line;
  lines += 1;
  const got = await t.hear(said);
  let wrong = '';
  if (answer ? !answer.test(got) : got && !/^(?:Continued|Tell me)/.test(got)) wrong = `answered “${got}”`;
  if (!wrong && check) try { await check(); } catch (error) { wrong = error.message.split('\n')[0]; }
  if (wrong) failed.push(said);
  console.log(`  ${wrong ? 'WRONG' : 'ok   '} ${said}${wrong ? `  ${wrong}` : `  → ${got}`}`);
}
await t.shot('tryout');
console.log(await t.page.textContent('#board-kind option:checked').catch(() => ''));
await t.hear('Close the board.');
await t.page.waitForTimeout(600);
await t.shot('tryout-page');
console.log(await t.page.locator('#board .box').allTextContents());
await t.app.close();
assert.deepEqual(errors, []);
console.log(`\n${lines - failed.length} of ${lines} lines right`);
process.exit(failed.length ? 1 : 0);
