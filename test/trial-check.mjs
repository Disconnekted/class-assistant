// What went wrong in the teacher's try-out of version 0.25, on a practice essay: every line must pass before an update goes out.
// Usage: npm run test:trial
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'trial');
rmSync(profile, { recursive: true, force: true });
const t = await launch({ profile });
const { page } = t;
const book = path.join(out, 'Essay.pdf');
await printFile(t.app, path.join(root, 'tools', 'essay.html'), book);
await t.openFile(book);
await t.app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('lookup'); ipcMain.handle('lookup', (_event, topic) => [{ title: topic, text: `All about ${topic}.`, url: 'https://example.org', picture: null }]); });

const words = (mark) => (mark.text ?? '').replace(/\s+/g, ' ').trim();
const since = async (work) => { const had = new Set((await t.marks()).map(({ id }) => id)); await work(); return (await t.marks()).filter(({ id }) => !had.has(id)); };
const wide = () => page.evaluate(() => { const box = (id) => document.querySelector(id).getBoundingClientRect(); return { card: box('#card').left, pages: box('#viewer').right }; });
const boxes = async () => (await page.locator('#board .box .words').allTextContents()).join(' ; ');
const clean = async () => { await t.hear('Delete everything in the whole book.'); await t.hear('Yes, delete.'); assert.equal((await t.marks()).length, 0); };

let count = 0;
const failed = [];
async function check(name, work) { count += 1; try { await work(); console.log(`  ok    ${name}`); } catch (error) { failed.push(name); console.log(`  WRONG ${name}  ${error.message.split('\n').slice(0, 6).join(' ')}`); } }
const says = async (said, answer) => {
  let got = await t.hear(said);
  for (let i = 0; i < 60 && !got; i += 1) { await page.waitForTimeout(250); got = await page.evaluate(() => document.querySelector('#heard-list li .outcome').textContent); } // a slow computer
  assert.match(got, answer, `“${said}” gave “${got}”`); return got; };

await check('only the reasons, not the question, the claims and the results', async () => {
  const made = await since(() => says('Highlight the reasons.', /^Highlighted 4 reasons/));
  assert.deepEqual(made.map((mark) => words(mark).split(' ').slice(0, 3).join(' ')), ['First, on a', 'Second, campers must', 'First, the weather', 'Second, small children']);
});
await check('a topic sentence, said fast', async () => { const [mark] = await since(() => says('highlights a topic sentence.', /^Highlighted/)); assert.match(words(mark), /^Many parents|^Some families|^On the other hand/); });
await clean();
await check('number the lines, and use those numbers', async () => {
  const made = await since(() => says('Number the lines.', /^Numbered \d+ lines/));
  assert.ok(made.length > 8 && made.every((mark, i) => mark.text === String(i + 1)), made.map(words).join());
  await t.shot('trial-lines');
  const [line] = await since(() => says('Underline line three.', /^Underlined line 3/));
  const wanted = made[2];
  const top = await page.evaluate(() => 0) || 792 - Math.max(...line.boxes[0].corners.map(([, y]) => y));
  assert.ok(Math.abs(top - wanted.y) < 9, `line at ${top}, its number at ${wanted.y}`);
  await says('Number the lines.', /already/);
  const paragraphs = await since(() => says('Number the paragraphs.', /^Numbered 4/));
  assert.equal(paragraphs.length, 4);
  await t.shot('trial-numbers');
});
await clean();
await check('a synonym in a named paragraph, and then at the next place', async () => {
  const [one] = await since(() => says('Synonym for solve in paragraph three.', /^Wrote “= .*by “solve”/));
  assert.doesNotMatch(one.text, /= work\b(?! out)/);
  const [two] = await since(() => says('Synonym for solve.', /^Wrote/));
  const [three] = await since(() => says('Synonym for solve.', /^Wrote/));
  assert.ok(two.y < one.y && three.y < one.y && two.id !== three.id && Math.hypot(two.x - three.x, two.y - three.y) > 10, JSON.stringify([one, two, three].map(({ x, y }) => [x, y])));
  await says('Synonym for solve.', /already there/);
  await says('Synonym for dragon in paragraph two.', /couldn't find “dragon” in paragraph 2/);
  await t.shot('trial-synonyms');
});
await clean();
await check('the stopwatch starts from “a timer”, and “stop” ends it', async () => {
  for (const end of ['Stop.', 'Stop it.', 'The stopwatch.', 'Stop the Star Watch.']) {
    await says('Start a timer.', /stopwatch is running/);
    await says(end, /^Stopped at/);
    assert.equal(await page.isVisible('#timer'), false);
  }
  await says('Start a timer.', /running/);
  await says('Five minutes.', /^Timer: 5 minutes/);
  await says('Pause the timer.', /Paused/);
  await says('Start the timer.', /goes on/);
  await says('Stop the timer.', /Stopped/);
});
await check('“show everything” ends the spotlight, and pauses don’t matter', async () => {
  await t.hear('Focus on');
  await t.hear('paragraph two.');
  assert.ok(await page.locator('.dim').count());
  await says('Show everything.', /whole page/);
  assert.equal(await page.locator('.dim').count(), 0);
  await says('Focus on paragraph three.', /dim/);
  await says('shows the whole page.', /whole page/);
});
await check('a note at the top of the page', async () => {
  const [note] = await since(() => says('Make a note at the top of the page. Check your spelling.', /^Note added/));
  assert.equal(note.text, 'Check your spelling');
  assert.ok(note.y < 90, `at ${note.y}`);
  const [low] = await since(() => says('Make a note at the bottom of the page, bring your tent.', /^Note added/));
  assert.ok(low.y > 600, `at ${low.y}`);
});
await check('what was looked up is on the screen, also in class view', async () => {
  await says('Circle dragon and look it up.', /Looked up “dragon”/);
  assert.match(await page.locator('#lookup').innerText(), /All about dragon/);
  await page.click('#lookup-close');
  await page.click('#class-view');
  await page.waitForTimeout(700);
  assert.equal(await page.isVisible('#panel'), false);
  await says('Circle phone and look it up.', /Looked up “phone”/);
  assert.equal(await page.isVisible('#lookup'), true);
  assert.equal(await page.isVisible('#heard'), false);
  await t.shot('trial-lookup');
  await says('Close it.', /Closed/);
  assert.equal(await page.isVisible('#panel'), false);
  await says('Circle phone and look it up.', /./);
  await t.hear("Let's make a mind map about camping.");
  assert.equal(await page.isVisible('#panel'), false, 'an empty column beside the board');
  await t.hear("That's it.");
  await t.hear('Close the board.');
  await page.waitForTimeout(400);
  const fills = () => page.evaluate(() => { const viewer = document.querySelector('#viewer'); return [viewer.scrollWidth - viewer.clientWidth, document.querySelector('.page').clientWidth / viewer.clientWidth]; });
  let [over, share] = await fills();
  assert.ok(over < 2 && share > 0.85, `the page fills ${share} of the screen, ${over} too wide`);
  await says('Look up tents.', /Looked up/);
  await page.click('#class-leave', { force: true });
  await page.waitForTimeout(500);
  await page.click('#lookup-close');
  await page.waitForTimeout(300);
  [over] = await fills();
  assert.ok(over < 2, `${over} too wide after class view`);
});
await check('a passage read aloud joins the mind map', async () => {
  await t.hear("Let's make a mind map about camping.");
  await t.hear("That's it.");
  await t.hear('Continue the mind map.');
  await t.hear('First, on a trip, you are the leader. You choose the path and you decide where to sleep.');
  assert.match(await boxes(), /You are the leader ; You choose the path/);
  await t.hear("That's it.");
  await t.shot('trial-map');
  await t.hear('Close the board.');
});
await clean(); // it shows the mark that it asks about
await t.hear('Go to page two.');
await page.waitForTimeout(600);
const circled = async (said, wanted) => { let got; const made = await since(async () => { got = await t.hear(said); }); assert.deepEqual(made.map((mark) => `${mark.shape} ${words(mark)}`).join(), `circle ${wanted}`, `“${said}” gave “${got}”`); };
await check('a choice of a question', async () => {
  await circled('Question two, circle B.', 'B. The tent is old.');
  await circled('Question to answer is A.', 'A. The weather can change.'); // in place of B
  assert.equal((await t.marks()).length, 1);
  await circled('Circle C in question three.', 'C. the car');
  await t.hear('Focus on');
  await says('Question one.', /dim/);
  await t.shot('trial-focus');
  await circled('Circle B.', 'B. camping');
  await says('Show everything.', /whole page/);
  await says('Question two, circle E.', /couldn't find choice E/);
  await t.hear('Question three.');
  await circled('Circle A.', 'A. the path');
  assert.equal((await t.marks()).length, 3);
  await t.hear('Question two.');
  await t.hear('Put your hands up.');
  assert.equal((await t.marks()).length, 3, 'talk to the students is written down');
  await t.shot('trial-choices');
});
await check('the answer card stands beside the page', async () => {
  await t.hear('Check the answers.');
  await page.waitForFunction(() => document.querySelector('#card-title').textContent.includes('What is the essay'), null, { timeout: 40000 });
  const { card, pages } = await wide();
  assert.ok(card >= pages - 1, `the card starts at ${card}, the page ends at ${pages}`);
  await t.shot('trial-card');
  await says('Close the card.', /Closed/);
  assert.equal(await page.isVisible('#card'), false);
});

await t.app.close();
assert.deepEqual(errors, []);
console.log(`\n${count - failed.length} of ${count} right`);
process.exit(failed.length ? 1 : 0);
