// The warm-up before a passage, with a pretend AI model and then without one. Usage: npm run test:warmup
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'warmup');
rmSync(profile, { recursive: true, force: true });
const t = await launch({ profile });
const { page } = t;
await page.setViewportSize({ width: 1536, height: 864 });
const book = path.join(out, 'Passages.pdf');
await printFile(t.app, path.join(root, 'tools', 'passages.html'), book);
const pretend = (answers) => t.app.evaluate(({ ipcMain, BrowserWindow }, made) => {
  const send = (message) => BrowserWindow.getAllWindows()[0].webContents.send('ai', message);
  ipcMain.removeHandler('ai-status');
  ipcMain.handle('ai-status', () => ({ ready: Boolean(made), possible: true, gigabytes: 3 }));
  ipcMain.removeHandler('photo');
  ipcMain.handle('photo', () => null);
  for (const name of ['ai-load', 'ai-ask', 'ai-rest']) ipcMain.removeAllListeners(name);
  ipcMain.on('ai-load', () => setTimeout(send, 300, { type: 'loaded', on: 'pretend' }));
  ipcMain.on('ai-ask', (_event, { id, job }) => setTimeout(send, 300, { type: 'answer', id, took: 100, answer: made?.[job] ?? null }));
}, answers);
const text = (id) => page.textContent(`#${id}`);
const open = () => page.isVisible('#warmup');
const check = (name) => console.log(`  ok    ${name}`);
const chips = () => page.locator('.warm-ideas button').allTextContents();

await pretend({
  warmup: { about: 'a lost kite', see: ['kite', 'wind', 'park'], asks: ['Have you ever lost a toy outside?', 'How do you feel when you lose something?'], kind: 'story' },
  guess: { pairs: [
    { right: 'Mina waited for a windy day.', wrong: 'Mina waited for a rainy day.' },
    { right: 'The kite flew over the river.', wrong: 'The kite never flew over the river.' },
    { right: 'Joon drew a map to find the kite.', wrong: 'Joon bought a map to find the kite.' },
    { right: 'The farmer repaired the kite with tape.', wrong: 'The farmer threw the kite away.' },
  ] },
});
await t.openFile(book);

await t.hear('Everyone, warm up your voices.');
assert.equal(await open(), false, 'words for the students');
await t.hear('Okay, let\'s warm up.');
assert.equal(await open(), true);
await page.waitForFunction(() => /lost a toy/.test(document.querySelector('#warm-body').textContent), null, { timeout: 15000 });
assert.ok(!/grandfather|barn/.test(await text('warm-body')), 'nothing of the passage is told');
assert.ok(await page.evaluate(() => { const a = document.querySelector('#warmup').getBoundingClientRect(), b = document.querySelector('#viewer').getBoundingClientRect(); return a.left <= b.left && a.right >= b.right && a.top <= b.top && a.bottom >= b.bottom; }), 'the page is covered');
await t.hear('Good, my phone.');
await t.hear('Yes, a red ball.');
await t.hear('What else have you lost?');
await t.hear('Sit down please.');
assert.equal((await chips()).length, 2, (await chips()).join());
await t.shot('warm-1');
for (const said of ['Look at the title.', 'Read the title.', 'Can you read it?', 'What do you think of?', 'Very interesting.', 'Were you right?']) { await t.hear(said); assert.equal(await open(), true, said); }
assert.equal((await chips()).length, 2, 'what the teacher says to the class is not an idea');
await t.hear('Undo that.');
assert.equal((await chips()).length, 1);
await t.hear('Another question.');
assert.match(await text('warm-body'), /How do you feel/);
check('a question about the students, and their ideas');

await t.hear('Next.');
await page.waitForFunction(() => document.querySelectorAll('.warm-words button').length >= 3, null, { timeout: 30000 });
assert.equal(await t.count('.warm-words .shown'), 0, 'the class thinks first');
await t.shot('warm-2a');
await t.hear('What do you think these words mean?');
assert.equal(await t.count('.warm-words .shown'), 0, 'its own heading, read aloud');
await t.hear('Break up photosynthesis.');
assert.equal(await page.isVisible('#card'), true);
await page.keyboard.press('Escape');
assert.equal(await page.isVisible('#card'), false);
assert.equal(await open(), true, 'the word card closes first');
await t.hear('Show the meaning.');
assert.equal(await t.count('.warm-words .shown'), 1);
await t.hear('Next.');
await t.hear('Next.');
assert.equal(await t.count('.warm-words .shown'), 3);
await t.shot('warm-2b');
check('three words, one meaning at a time');

await t.hear('Next.');
assert.equal(await t.count('.warm-types button'), 3);
assert.equal(await t.count('.warm-parts'), 0);
await t.shot('warm-3a');
await t.hear('Show the answer.');
assert.equal(await text('warm-body').then((all) => /^The Lost KiteA story/.test(all)), true);
assert.match(await page.textContent('.warm-clues'), /At first|at first/);
await t.shot('warm-3b');
check('the kind of text');

await t.hear('Go on.');
await page.waitForFunction(() => document.querySelectorAll('.warm-guesses li').length === 3, null, { timeout: 15000 });
await t.hear('Number one, yes.');
await t.hear('Two is false.');
assert.equal(await t.count('.warm-guesses [aria-pressed="true"]'), 2);
await t.shot('warm-4');
await t.hear('Go back.');
assert.match(await text('warm-label'), /3 of 4/);
await t.hear('Next.');
await t.hear('Now let\'s read the passage.');
assert.equal(await open(), false);
assert.match(await text('message'), /check our guesses/);
check('guesses');

await t.hear('Check our guesses.');
assert.match(await text('card-title'), /Does the passage say this\?/);
await t.hear('Show the answer.');
assert.match(await text('card-answer'), /We guessed yes.*The passage says/);
assert.ok(await t.count('polygon.found') > 0, 'its sentence is shown on the page');
await page.waitForTimeout(700);
await t.shot('warm-5');
await t.hear('Close the card.');
await t.hear('Look back at our ideas.');
assert.equal(await open(), true);
assert.equal((await chips()).length, 1);
await t.shot('warm-6');
await page.keyboard.press('Escape');
assert.equal(await open(), false);
check('after reading');

await t.hear('Were we right?');
assert.match(await text('card-title'), /Does the passage say this\?/);
await t.hear('Close the card.');

// An instruction for the page ends it, because the class has to see the page.
await t.hear('Warm up.');
assert.equal(await open(), true);
await t.hear('Highlight the title.');
assert.equal(await open(), false);
assert.ok((await t.marks()).length > 0);
await t.hear('Go to page 3.');
await page.waitForTimeout(500);
await page.click('#class-view').catch(() => {});
await t.hear('Introduce this passage.');
await page.waitForTimeout(3000);
assert.match(await text('warm-body'), /Should Students Wear Uniforms/);
await t.shot('warm-class');
await t.hear('Stop the warm-up.');
await page.keyboard.press('Escape');
check('an instruction for the page, and Class view');

// The PDF is closed while things are being made: they are made when the class comes back.
await page.reload();
await page.waitForSelector('#welcome');
await t.openFile(book);
await t.hear('Go to page 2.');
await page.waitForTimeout(500);
await page.click('#start-warmup', { timeout: 2000 }).catch(() => t.hear('Warm up.'));
await page.click('#home');
await page.waitForTimeout(1500);
await page.click('#library .entry >> text=Passages');
await page.waitForSelector('.page');
await page.waitForTimeout(1000);
await t.hear('Warm up.');
assert.equal(await open(), true);
await t.hear('Next.');
await page.waitForFunction(() => document.querySelectorAll('.warm-words button').length >= 3, null, { timeout: 30000 });
check('coming back to a warm-up that was not ready');

// Without the AI model.
await pretend(null);
await page.reload();
await page.waitForSelector('#welcome');
await t.openFile(book);
await t.hear('Go to page 2.');
await page.waitForTimeout(500);
await t.hear('Start the warm-up.');
await page.waitForTimeout(1500);
assert.match(await text('warm-body'), /Look at the title/);
await t.hear('Skip.');
await page.waitForFunction(() => document.querySelectorAll('.warm-words button').length >= 3, null, { timeout: 30000 });
await t.hear('Skip the words.');
await t.hear('Next.');
await t.shot('warm-plain-type');
await t.hear('Next.');
await page.waitForFunction(() => /What will the passage tell us/.test(document.querySelector('#warm-body').textContent), null, { timeout: 15000 });
await t.hear('Maybe, our brain rests.');
assert.equal((await chips()).length, 1);
await t.shot('warm-plain-guess');
await t.hear('Next.');
assert.equal(await open(), false);
await t.hear('Check our guesses.');
check('without the AI model');

// A book that prints its own warm-up questions and key words on the page before.
await pretend({ warmup: { about: 'pets', see: ['dog', 'cat', 'ball'], asks: ['Have you ever fed an animal?'], kind: 'opinion', words: ['active'] }, guess: null });
await page.reload();
await page.waitForSelector('#welcome');
const preread = path.join(out, 'Preread.pdf');
await printFile(t.app, path.join(root, 'tools', 'preread.html'), preread);
await t.openFile(preread);
await t.hear('Warm up.');
await page.waitForFunction(() => document.querySelectorAll('.warm-tiles figure').length === 3, null, { timeout: 15000 });
assert.match(await text('warm-body'), /from page 1.*Do you have a pet at home/);
for (const said of ['Comic book.', 'He said toys.', 'Okay, sit down.']) await t.hear(said);
assert.deepEqual(await chips(), ['Comic book', 'Toys']);
// A wrong photo: another one by voice, a drawing when there is no other, and a press does the same.
await t.app.evaluate(({ ipcMain }) => { ipcMain.removeHandler('photo'); ipcMain.handle('photo', (_event, topic, no) => (no === 'b.jpg' ? { unfit: true } : { picture: `data:image/png;topic=${topic};file=${no ? 'b' : 'a'}.jpg;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==`, title: topic })); });
await t.hear('Stop the warm-up.');
await t.hear('Warm up.');
await page.waitForFunction(() => document.querySelectorAll('.warm-tiles img[src*="file=a"]').length >= 1, null, { timeout: 15000 });
const dogs = () => page.locator('.warm-tiles figure', { hasText: /dogs/i }).evaluate((one) => one.querySelector('img')?.src.match(/file=(\w)/)?.[1] ?? 'drawing');
if (await dogs() === 'a') {
  await t.hear('Change the dogs picture.');
  await page.waitForTimeout(400);
  assert.equal(await dogs(), 'b');
  await page.locator('.warm-tiles figure', { hasText: /dogs/i }).click();
  await page.waitForTimeout(400);
  assert.equal(await dogs(), 'drawing');
} else assert.fail('no photo of dogs');
await t.hear('Next.');
assert.deepEqual(await page.locator('.warm-words b').allTextContents(), ['loyal', 'train', 'exercise', 'independent']);
await t.hear('Show the meaning.');
await page.waitForTimeout(400);
assert.match(await page.textContent('.warm-words .shown'), /always a true friend to somebody.*loyal/);
assert.ok(await page.evaluate(() => { const body = document.querySelector('#warm-body'); return body.scrollHeight <= body.clientHeight + 1; }), 'everything fits');
await t.shot('warm-book-words');
await t.hear('Show all the meanings.');
assert.equal(await t.count('.warm-words .shown'), 4);
await t.hear('Stop the warm-up.');
check('the questions and key words of the book itself');

assert.deepEqual(errors, []);
await t.app.close();
console.log('The warm-up works.');
