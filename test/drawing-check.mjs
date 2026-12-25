// Explains things in the real app with a pretend AI model that answers late, to check what happens in between. Usage: npm run test:drawing
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out } from './app-check.mjs';

const profile = path.join(out, 'drawing');
rmSync(profile, { recursive: true, force: true });
const t = await launch({ profile });
// The model writes each sentence it was given with "Well" in front, after a while.
await t.app.evaluate(({ ipcMain, BrowserWindow }) => {
  const send = (message) => BrowserWindow.getAllWindows()[0].webContents.send('ai', message);
  globalThis.pretend = { wait: 900, loads: [] };
  ipcMain.removeHandler('ai-status');
  ipcMain.handle('ai-status', () => ({ ready: true, possible: true, gigabytes: 3 }));
  for (const name of ['ai-load', 'ai-ask', 'ai-stop', 'ai-cancel']) ipcMain.removeAllListeners(name);
  ipcMain.on('ai-load', (_event, { processor }) => { pretend.loads.push(processor); setTimeout(send, 50, processor ? { type: 'loaded', on: 'pretend' } : { type: 'load-failed', message: 'no card' }); });
  ipcMain.on('ai-stop', () => send({ type: 'stopped' }));
  ipcMain.on('ai-ask', (_event, { id, job, ask }) => setTimeout(send, pretend.wait, { type: 'answer', id, took: 100, answer: job === 'explain' ? { kind: 'steps', title: 'Tea', boxes: ask.said.map((text) => `Well ${text.replace(/^(?:First|Then|Next),? /, '').replace(/\.$/, '')}`) } : { meaning: 'an easy word' } }));
});
await t.page.click('#sample');
await t.ready();
for (let i = 0; i < 40 && (await t.app.evaluate(() => pretend.loads.length)) < 2; i += 1) await t.page.waitForTimeout(200);
await t.page.waitForTimeout(300);
assert.deepEqual(await t.app.evaluate(() => pretend.loads), [false, true], 'the graphics card fails, so the processor is tried');

const boxes = () => t.page.locator('#board .box .words > span:last-of-type').allTextContents();
const settle = () => t.page.waitForTimeout(2300);
const explain = async (...sentences) => { await t.hear('Let me explain how to make tea.'); for (const text of sentences) await t.hear(text); };
const check = (name) => console.log(`  ok    ${name}`);

await explain('First, boil some water.', 'Then put tea in the cup.', 'Next, pour the water.', 'Then wait three minutes.', 'Then drink the tea.');
assert.equal((await boxes()).length, 5, 'every sentence is there before the answer');
await settle();
assert.deepEqual((await boxes()).map((text) => text.split(' ')[0]), Array(5).fill('Well'));
check('fast talk never leaves a sentence out, and the model catches up');

await t.hear('Undo.');
assert.equal((await boxes()).length, 4);
await settle();
assert.equal((await boxes()).length, 4);
check('undo takes one sentence back, and it stays back');

await t.hear('Then add sugar.');
await t.hear("That's it.");
await t.hear('Hide the answers.');
await settle();
assert.equal(await t.count('#board .covered'), 5);
assert.equal((await boxes()).length, 0);
check('an answer that comes late shows no hidden box');
await t.page.selectOption('#board-kind', 'map');
await t.page.waitForTimeout(400);
assert.equal(await t.count('#board .covered'), 5, 'they stay hidden in another kind of drawing');
await t.hear('Show all the answers.');
await t.hear('Close the board.');

await explain('First, boil some water.', 'Then put tea in the cup.');
await settle();
await t.hear('Change well boil some water to heat the kettle.');
await t.hear('Next, pour the water.');
await settle();
const mine = await boxes();
assert.ok(mine.includes('Heat the kettle') && mine.length === 3, mine.join());
check("the teacher's own words stay");
await t.hear("That's it.");
await t.hear('Close the board.');

await explain('First, boil some water.', 'Then put tea in the cup.');
await t.hear("That's it.");
await t.hear('Highlight line one.');
await t.hear('Close the board.');
await settle();
assert.ok(!await t.page.isVisible('#board'), 'the board stays closed');
await t.hear('Show the board.');
assert.deepEqual((await boxes()).map((text) => text.split(' ')[0]), ['Well', 'Well']);
check('a drawing that was closed meanwhile is finished when it opens again');

await t.app.evaluate(() => { pretend.wait = 4000; });
const from = Date.now();
await t.say('what does theory mean');
assert.ok(Date.now() - from < 3500, `${Date.now() - from} ms`);
await t.page.waitForFunction(() => /an easy word/.test(document.querySelector('#word-senses').textContent), null, { timeout: 6000 });
check('a slow meaning keeps nobody waiting, and comes later');
await t.app.evaluate(() => { pretend.wait = 60000; });
await t.hear('Close the board.');
await t.hear('Let me explain the difference between frogs and toads.');
for (const text of ['Frogs have smooth skin, but toads have bumpy skin.', 'Frogs jump far.']) await t.hear(text);
await t.hear('Change jump far to leap.');
await t.hear('Toads walk slowly.');
const sideOf = (words) => t.page.locator('#board .box', { hasText: words }).first().getAttribute('data-color');
assert.equal(await sideOf(/walk slowly/i), await sideOf(/bumpy/i));
check('after a change by hand, a new fact goes under the right heading');
await t.hear("That's it.");
await t.app.close();
assert.deepEqual(errors, []);
console.log('Passed');
