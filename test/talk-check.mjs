// Instructions said the way one talks to a class, a picture of something, the time for a question, and the topic of a drawing. Usage: npm run test:talk
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'talk'), book = path.join(out, 'Session.pdf');
rmSync(profile, { recursive: true, force: true });
const t = await launch({ profile }), { page } = t;
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
await t.app.evaluate(({ ipcMain }, data) => {
  global.photoAsks = [];
  ipcMain.removeHandler('photo');
  ipcMain.handle('photo', (_event, topic, no, bad) => { global.photoAsks.push([topic, no, bad]); return /freedom/.test(topic) ? { unfit: true } : { picture: data.replace(';base64', `;topic=${topic};file=${no ? 'b' : 'a'}.jpg;base64`), title: topic, url: '' }; });
}, image);
await printFile(t.app, path.join(root, 'tools', 'session.html'), book);
await t.openFile(book);
const check = (name) => console.log(`  ok    ${name}`);
const message = () => page.textContent('#message');
const styles = async () => (await t.marks()).map((mark) => mark.style ?? mark.type ?? mark.kind);

// The two that the teacher asked for
await t.hear("Alright, let's draw a mind map.");
assert.ok(await page.isVisible('#board'));
await t.hear('Okay, we can close the board now.');
assert.ok(!await page.isVisible('#board'), await message());
await t.hear('Go ahead and underline paragraph 2.');
assert.deepEqual(await styles(), ['underline'], await message());
await t.hear("Alright everyone, let's go ahead and highlight the topic sentence together, okay?");
const ours = (await t.marks()).filter(({ type }) => type === 'highlight').map(({ text }) => text);
await t.hear('Undo.');
await t.hear('Highlight the topic sentence.');
assert.deepEqual((await t.marks()).filter(({ type }) => type === 'highlight').map(({ text }) => text), ours, 'the same as the plain words');
assert.ok(ours.length);
await t.hear('Undo.');
await t.hear("Let's find the topic sentence of paragraph one and highlight it.");
const before = (await t.marks()).length;
for (const said of ['Everyone, write your name on the paper.', 'Who can read the first sentence?', "Let's talk about your homework.", 'We drew a mind map last week.', 'I want you to write three sentences about your family.', 'Good job, everyone.']) await t.hear(said);
assert.equal((await t.marks()).length, before);
assert.ok(!await page.isVisible('#board') && !await page.isVisible('#card') && !await page.isVisible('#timer'), 'talk to the class starts nothing');
await t.hear("Oops, let's take that back.");
assert.ok((await t.marks()).length < before, await message());
check('instructions as they are said to a class');

// A picture
await t.hear('Show a picture of puzzles.');
await page.waitForSelector('#card .large-photo img');
assert.match(await page.textContent('#card figcaption'), /Puzzles/);
assert.ok(!await page.isVisible('#lookup'), 'no definition');
await t.shot('talk-picture');
assert.ok((await page.locator('#card .large-photo img').boundingBox()).height > 350, 'large enough for the back of the class');
const shown = async () => (await page.getAttribute('#card .large-photo img', 'src')).match(/file=([^;]*)/)?.[1];
assert.equal(await shown(), 'a.jpg');
await t.hear('Change the picture.');
await page.waitForFunction(() => /file=b/.test(document.querySelector('#card .large-photo img')?.src));
await t.hear("Let's have a look at a picture of a whale.");
await page.waitForFunction(() => /whale/i.test(document.querySelector('#card figcaption')?.textContent));
await t.hear("That's the wrong picture.");
await page.waitForTimeout(500);
assert.deepEqual(await t.app.evaluate(() => global.photoAsks.map(([topic, no, bad]) => `${topic} ${no} ${Boolean(bad)}`)), ['puzzles  false', 'puzzles a.jpg false', 'a whale  false', 'a whale a.jpg true']);
await t.hear('Close the picture.');
assert.ok(!await page.isVisible('#card'));
// It comes late, and the lesson has gone on.
await t.app.evaluate(({ ipcMain }, data) => { ipcMain.removeHandler('photo'); ipcMain.handle('photo', (_event, topic) => new Promise((resolve) => { setTimeout(resolve, 4000, { picture: data.replace(';base64', `;topic=${topic};file=a.jpg;base64`), title: topic, url: '' }); })); }, image);
await t.hear('Show a picture of a kite.');
await t.hear('Draw a mind map about kites.');
await page.waitForTimeout(4500);
assert.ok(!await page.isVisible('#card'), 'a late picture does not cover the drawing');
await t.hear("That's it.");
await t.hear('Close the board.');
check('a large picture, not a definition');

// Time for a question
await t.hear("Let's try a question about paragraph two.");
await page.waitForFunction(() => !document.querySelector('#card-show').hidden, null, { timeout: 20000 });
await t.hear("I'll give you 30 seconds.");
assert.match(await page.textContent('#card-count'), /^Think… (30|29|28)$/);
assert.ok(!await page.isVisible('#timer'));
await page.hover('#card-show');
const colours = await page.$eval('#card-show', (button) => { const { color, backgroundColor } = getComputedStyle(button); return [color, backgroundColor]; });
assert.deepEqual(colours[0], 'rgb(255, 255, 255)');
assert.notEqual(colours[1], 'rgb(255, 255, 255)', 'the button can be read under the mouse');
await t.shot('talk-time');
await t.hear('Ten more seconds.');
assert.match(await page.textContent('#card-count'), /^Think… (?:3\d|40)$/);
await t.hear('Stop it!');
assert.ok(await page.isVisible('#card-count'), 'that was for a student');
await t.hear('You have two minutes.');
assert.match(await page.textContent('#card-count'), /^Think… (2:00|1:5\d)$/);
await t.hear('Stop the timer.');
assert.ok(!await page.isVisible('#card-count'));
await t.hear("You've got five seconds.");
await page.waitForFunction(() => document.querySelector('#card-count').textContent === 'Time’s up!', null, { timeout: 9000 });
await t.hear("Alright, let's see the answer.");
assert.ok(await page.isVisible('#card-answer'));
await t.hear("Let's move on to the next question.");
if (await page.isVisible('#card-count')) assert.match(await page.textContent('#card-count'), /Think/); // also for the next one
await t.hear('Close the question.');
check('time for a question');

// The topic of a drawing
await t.hear('Draw a mind map about frogs.');
const title = () => page.textContent('#board-sheet .topic');
assert.match(await title(), /Frogs/);
await t.hear("Let's change the topic to ocean animals.");
assert.match(await title(), /Ocean animals/);
await t.hear('Change the topic.');
await t.hear('The rainforest.');
assert.match(await title(), /rainforest/i);
await t.hear('Undo.');
assert.match(await title(), /Ocean animals/);
await t.hear("That's it.");
await t.hear('Close the board.');
await t.hear('Let me explain the life cycle of a frog.');
await t.hear('Actually, change the topic to the life cycle of a butterfly.');
assert.match(await title(), /butterfly/i);
await t.hear('First, the butterfly lays eggs.');
await t.hear('Then the eggs become caterpillars.');
await page.waitForTimeout(800);
assert.match(await title(), /butterfly/i);
assert.ok(await page.locator('#board-sheet .box').count() >= 2);
await t.shot('talk-topic');
check('the topic of a drawing');
await t.app.close();
assert.deepEqual(errors, []);
console.log('Passed');
process.exit(0);
