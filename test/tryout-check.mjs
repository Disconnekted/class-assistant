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
/** The newest note is just above a paragraph, or beside its first line. In points from the top of the page. */
const over = async (paragraph) => {
  const mark = (await t.marks()).at(-1);
  if (process.env.SHOTS) await t.shot(`note-${paragraph}-${mark.id.slice(0, 4)}`);
  await t.hear(`Cross out the first line of paragraph ${paragraph}.`);
  const { corners } = (await t.marks()).at(-1).boxes[0];
  await t.hear('Undo.');
  const top = 792 - Math.max(...corners.map(([, y]) => y)), bottom = mark.y + mark.size * 1.25 * mark.lines.length;
  assert.ok(Math.abs(top - bottom) < mark.size, `the note ends at ${Math.round(bottom)}, the paragraph starts at ${Math.round(top)}`);
};
const dim = async (count) => { await t.page.waitForTimeout(500); assert.equal(await t.page.locator('.dim').count(), count, 'dimmed pages'); };
const boxesNow = async () => (await t.page.locator('#board .box .words').allTextContents()).join(' ; ');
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
  ['Highlight quick check.', /on this page\. It is on page 3/, async () => { await pageShown(1); await total(0); }],
  ['Highlight quick check on page three.', /^Highlighted/, () => pageShown(3)],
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
  // The teacher's second try-out: every instruction stays on the page that is shown.
  '6. Notes about the parts of the essay',
  ['Close the board.', /^Closed/],
  ['Alright, let\'s take a look at that first paragraph. That\'s called the introduction. Make a note.', /^Note ready/],
  ['above the introduction, introduction.', /^Note added/, async () => { await note(/^Introduction$/); await over(1); }], ['Undo.', /^Undid/],
  ['Make a note.', /^Note ready/], ['Introduction.', /^Note added/, async () => { await note(/^Introduction$/); await over(1); }], ['Undo.', /^Undid/],
  ['Make a note, second paragraph, first body paragraph.', /^Note added/, async () => { await note(/^First body paragraph$/); await over(2); }], ['Undo.', /^Undid/],
  ['Make a note, first body paragraph.', /^Note added/, async () => { await note(/^First body paragraph$/); await over(2); }],
  ['Make a note, second body paragraph.', /^Note added/, async () => { await note(/^Second body paragraph$/); await over(3); }], ['Undo.', /^Undid/],
  ['At the second paragraph, make a note, first body paragraph.', /^Note added/, () => over(2)], ['Undo.', /^Undid/], ['Undo.', /^Undid/],
  '7. Topic sentences and transition words',
  ['Second paragraph.', null], ['underline the topic sentence.', /^Underlined/, async () => { await last('underline', 'Some students believe that walking is the better choice.'); await pageShown(1); }], ['Undo.', /^Undid/],
  ['underline at the third paragraph the topic sentence.', /^Underlined/, () => last('underline', 'On the other hand, taking the bus has many advantages.')], ['Undo.', /^Undid/],
  ['Underline the topic sentence of body paragraph one.', /^Underlined/, () => last('underline', 'Some students believe')], ['Undo.', /^Undid/],
  ['Highlight the topic sentences.', /^Highlighted/, () => last('highlight', 'On the other hand')], ['Undo.', /^Undid/],
  ['Look at the body paragraphs.', /^Here/, () => pageShown(1)],
  ['Highlight the second body paragraph.', /^Highlighted/, () => last('highlight', 'On the other hand')], ['Undo.', /^Undid/],
  ['underline all transition words.', /^Underlined \d+ transition words on page 1/], ['Undo.', /^Undid/],
  ['Let\'s take a look at the', null], ['Transition words. Can you see which ones are there?', null],
  ['underline the first transition word.', /^Underlined “To begin with” on page 1/, async () => { await last('underline', 'To begin with'); await pageShown(1); }],
  ['Undo. Go back to page one.', /^Undid.*page 1/, async () => assert.ok(!(await t.marks()).some((mark) => words(mark) === 'To begin with'))],
  ['Underline the transition word to begin with.', /^Underlined on page 1/, async () => { await last('underline', 'To begin with'); await pageShown(1); }], ['Undo.', /^Undid/],
  ['Underline the word topic sentence on page four.', /^Underlined/, () => pageShown(4)], ['Undo. Go back to page one.', /^Undid.*page 1/, () => pageShown(1)],
  '8. An explanation, and asking about it',
  ['Let me explain.', /^Listening/],
  ['There are two arguments in this passage. One of them says that walking is better because it is free and healthy.', /drawing/],
  ['However, the second argument says that taking the bus is faster.', /drawing/], ['And there is no rain on the bus.', /drawing/],
  ['*That\'s it.', /^Finished/], ['Hide the answers.', /^Hid/],
  ['What was the first one? Can you tell me? That\'s right. Show the next one.', /^Showing/], ['That\'s right, show it.', /^Showing/], ['Show everything.', /^Showing/],
  '9. Going on after "That\'s it"',
  ['Let me explain why people like fast food.', /^Listening/], ["People like fast food because it's addicting.", /drawing/],
  ["It's full of grease and oil. These man made", /drawing/], ['Things artificial ingredients in seasoning.', /drawing/, async () => { assert.match(await boxesNow(), /man made things artificial/); }],
  ["That's it.", /^Finished/], ['It is very hot today.', null], ["Let's continue.", /^Going on with/],
  ["It's cheaper to buy a burger than a steak dinner.", /drawing/, async () => { assert.match(await boxesNow(), /addicting.*cheaper/s); }],
  ["That's it.", /^Finished/], ['Close the board.', /^Closed/],
  ['*Continue the mind map.', /^Going on with/, async () => { assert.match(await boxesNow(), /addicting.*cheaper/s); }], ["That's it.", /^Finished/],
  ['Start a mind map about frogs.', /^Started/], ['Add pond.', /^Added/], ['Continue the mind map.', /^Going on with “Frogs”/], ['They eat insects.', /^Added “Eat insects”/], ["That's it.", /^Finished/],
  ['One more thing, green skin.', /^Added “Green skin”/], ["That's it.", /^Finished/],
  ['Continue the mind map about fast food.', /^Going on with “Why people/], ["That's it.", /^Finished/], ['Continue reading.', null], ['Close the board.', /^Closed/],
  // The third try-out: the words for the place, and "the note is", got into the note.
  '10. Notes said in two parts',
  ['Make a note.', /^Note ready/], ['Third paragraph, second body.', /^Note added/, async () => { await note(/^Second body$/); await over(3); }], ['Undo.', /^Undid/],
  ['Make a note above the third paragraph.', /^Note ready/], ['The note is second body paragraph.', /^Note added/, async () => { await note(/^Second body paragraph$/); await over(3); }], ['Undo.', /^Undid/],
  ['Make a note that says second body paragraph above the third paragraph.', /^Note added/, async () => { await note(/^Second body paragraph$/); await over(3); }], ['Undo.', /^Undid/],
  '11. The spotlight, and the timer',
  ['Focus on paragraph two.', /^The rest of the page is dim/, () => dim(4)], ['Circle the second sentence of paragraph two.', /^Circled/, () => dim(4)], ['Undo.', /^Undid/],
  ['Underline the title.', /^Underlined/, () => dim(0)], ['Undo.', /^Undid/], ['Spotlight the introduction.', /dim/, () => dim(4)], ['Show the whole page.', /whole page/, () => dim(0)],
  ['Focus on your work.', null, () => dim(0)], ["Let's focus on grammar today.", null, () => dim(0)],
  ['Focus on the last paragraph.', /dim/, () => dim(4)], ['Go to page two.', /page 2/, () => dim(0)], ['Go back to page one.', /page 1/],
  ['We have five minutes left.', null], ['Give them five minutes to read it.', /^Timer: 5 minutes/, async () => assert.match(await t.page.textContent('#timer-time'), /^(?:5:00|4:5\d)$/)],
  ['Give them two more minutes.', /^Added 2 minutes/], ['Pause the timer.', /^Paused/], ['Highlight the title.', /^Highlighted/], ['Undo.', /^Undid/], ['Stop the timer.', /^Stopped/, async () => assert.equal(await t.page.isVisible('#timer'), false)],
  '12. Half a sentence, on a drawing that was changed by hand',
  ['Let me explain why people like fast food.', /^Listening/], ["People like fast food because it's addicting.", /drawing/], ['Remove people like fast food.', /^Took out/],
  ['These man made', /drawing/], ['Things are artificial.', /drawing/, async () => { const all = await boxesNow(); assert.match(all, /man made things are artificial/i); assert.doesNotMatch(all, /man made(?: ;|$)/i); }],
  ["That's it.", /^Finished/], ['Close the board.', /^Closed/],
  // The fourth try-out: the paragraph said first, and a photo that was not for children.
  '13. The paragraph before the words',
  ['Delete all.', null], ['Delete it.', /^Deleted/, () => total(0)],
  ['Highlight third paragraph winter.', /^Highlighted/, () => last('highlight', 'winter')], ['Undo.', /^Undid/],
  ['Third paragraph, highlights third paragraph winter.', /^Highlighted/, () => last('highlight', 'winter')], ['Undo.', /^Undid/],
  ['In the third paragraph, highlight everything.', /^Highlighted/, () => last('highlight', 'On the other hand')], ['Undo.', /^Undid/],
  ['Highlight everything in paragraph two.', /^Highlighted/, () => last('highlight', 'Some students believe')], ['Undo.', /^Undid/],
  ['Underline third paragraph all transition words.', /^Underlined [2-9]/, () => last('underline', 'As a result')], ['Undo.', /^Undid/],
  '14. Photos that suit children, or none',
  ['Start a mind map about dragons.', /^Started/], ['Add a picture of a dragon.', /can't be sure.*small drawing/, async () => assert.equal(await photos(), 0)],
  ['Add a picture of a frog.', /^Added a picture/, async () => assert.equal(await photos(), 1)], ['Take that picture away.', /^Removed the photo/, async () => assert.equal(await photos(), 0)],
  ['Undo.', /^Undid/, async () => assert.equal(await photos(), 1)], ['Remove the picture of the frog.', /^Removed the photo/, async () => assert.equal(await photos(), 0)], ['Close the board.', /^Closed/],
];

// Wikipedia itself is not asked in this test; whether a topic is fit is decided by the real code.
await t.app.evaluate(({ ipcMain }) => {
  const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  ipcMain.removeHandler('photo');
  ipcMain.handle('photo', (_event, topic) => (/frog/i.test(topic) ? { picture: image, title: 'Frog', url: '' } : { unfit: true }));
});
const photos = () => t.page.locator('#board-sheet img.photo').count();

let lines = 0;
const failed = [];
for (const line of process.env.FROM ? LINES.slice(LINES.findIndex((one) => typeof one === 'string' && one.startsWith(process.env.FROM))) : LINES) {
  if (typeof line === 'string') { console.log(`\n${line}`); continue; }
  const [said, answer, check] = line;
  lines += 1;
  const got = await t.hear(said.replace('*', ''), !said.startsWith('*')); // * is a voice the app doesn't know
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
