// The cover, the captions, the stopwatch and "look that up" in the real app. Usage: npm run test:screen
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'screen');
rmSync(profile, { recursive: true, force: true });
const t = await launch({ profile });
const { page } = t;
const book = path.join(out, 'Passages.pdf');
await printFile(t.app, path.join(root, 'tools', 'passages.html'), book);
await t.openFile(book);
const talk = async (text, teacher = true) => { await t.app.evaluate(({ BrowserWindow }, message) => BrowserWindow.getAllWindows()[0].webContents.send('speech', message), { type: 'heard', id: Date.now(), text, teacher }); await page.waitForTimeout(400); };
/** Starts again with a voice that has been learned. */
const know = async () => { await page.evaluate(() => window.desktop.teachers.write({ chosen: 'a', list: [{ id: 'a', name: 'Teacher', voice: [0.1, 0.2] }] })); await page.reload(); await page.waitForTimeout(1500); await t.openFile(book); };
const caption = () => page.textContent('#captions');

await t.hear('Hide the screen.');
assert.equal(await page.isVisible('#cover'), true);
assert.ok(await page.evaluate(() => document.elementFromPoint(300, 60).closest('#cover')), 'it covers the buttons too');
await t.hear('Show the screen.');
assert.equal(await page.isVisible('#cover'), false);
await t.hear('Hide the page.');
await page.keyboard.press('Escape');
assert.equal(await page.isVisible('#cover'), false);

await talk('The kite flew over the river.');
assert.equal(await page.isVisible('#captions'), false, 'no captions unless the teacher wants them');
await t.hear('Turn on the captions.');
await talk('The kite flew over the river.');
assert.equal(await page.isVisible('#captions'), false, 'whose voice it is must be known, or students would be shown');
await know();
await t.hear('Turn on the captions.');
await talk('Why did Mina sit down on the wet grass? Talk to your partner, and look for the reason in the second paragraph.');
assert.equal(await page.isVisible('#captions'), true);
assert.match(await caption(), /^Why did Mina/);
await t.shot('captions');
await talk('I think she is sad.', false);
assert.match(await caption(), /^Why did Mina/, 'only the words of the teacher');
await page.click('#class-view');
await page.waitForTimeout(700);
await talk('Look at the last paragraph. What did she learn?');
await t.shot('captions-class-view');
await page.click('#class-leave', { force: true });
await t.hear('Turn the captions off.');
await talk('The farmer repaired it with tape.');
assert.equal(await page.isVisible('#captions'), false);

await t.hear('Start a stopwatch.');
await page.waitForTimeout(1300);
assert.match(await page.textContent('#timer-time'), /^0:0[1-3]$/);
assert.equal(await page.isVisible('#timer-more'), false);
await t.hear('Pause the stopwatch.');
const stopped = await page.textContent('#timer-time');
await page.waitForTimeout(1200);
assert.equal(await page.textContent('#timer-time'), stopped);
await t.hear('Give them five minutes.');
assert.match(await page.textContent('#timer-time'), /^(5:00|4:5\d)$/);
assert.equal(await page.isVisible('#timer-more'), true);
await t.hear('Start the stopwatch.');
assert.match(await page.textContent('#timer-time'), /^0:0/, 'in place of the countdown');
await t.hear('Stop the stopwatch.');

// A question has to be seen, also when the screen is hidden.
await t.hear('Highlight bridge.');
await t.hear('Hide the screen. Delete all the highlights.');
assert.equal(await page.isVisible('#cover'), false);
assert.equal(await page.isVisible('#ask'), true);
await t.hear('Yes.');

await t.app.evaluate(({ ipcMain }) => { globalThis.asked = []; ipcMain.removeHandler('lookup'); ipcMain.handle('lookup', (_event, topic) => { asked.push(topic); return []; }); });
await t.hear('Look that up.');
assert.deepEqual(await t.app.evaluate(() => asked), [], 'nothing is marked yet');
await t.hear('Circle bridge and look it up.');
await page.waitForTimeout(500);
assert.deepEqual(await t.app.evaluate(() => asked), ['bridge']);
await t.app.close();
assert.deepEqual(errors, []);
console.log('Passed');
process.exit(0);
