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
// The topic says which drawing fits, also after a pause.
const kindNow = () => t.page.inputValue('#board-kind');
for (const [kind, ...talk] of [['cycle', 'Let me explain the life cycle of a frog.'], ['cycle', 'Let me explain.', 'This is the life cycle of a butterfly.'], ['timeline', 'Let me explain the history of trains.'], ['cycle', 'Let me explain.', "It's a cycle."]]) {
  for (const said of talk) await t.hear(said);
  assert.equal(await kindNow(), kind, talk.join(' '));
  await t.hear('The seeds grow in the soil.');
  await t.hear('The plant makes new seeds.');
  assert.equal(await kindNow(), kind, 'it stays that kind');
  assert.ok(await t.count('#board .box') >= 2);
  await t.hear("That's it.");
}
await t.hear('I want a mind map.');
assert.equal(await kindNow(), 'map');
await t.hear('Change the type to cycle.');
assert.equal(await kindNow(), 'cycle');
// The branches come back with the mind map.
await t.hear('Brainstorm about frogs.');
for (const said of ['Habitat.', 'Go to habitat.', 'Ponds.']) await t.hear(said);
await t.hear("That's it.");
await t.hear('I want a cycle.');
await t.hear('The comparison.');
assert.equal(await kindNow(), 'cycle', 'a heading that is read aloud changes nothing');
await t.hear('I want a mind map.');
assert.match(await t.hear('Show only habitat.') ?? await t.page.textContent('#message'), /Habitat/);
assert.equal(await t.count('#board .box'), 2);
// Another topic before anything was explained, and another kind in the middle of it.
await t.hear('Let me explain the life cycle of a frog.');
await t.hear('Let me explain the history of Korea.');
assert.equal(await kindNow(), 'timeline');
await t.hear('People lived in small villages.');
await t.hear('In 1443 King Sejong made Hangul.');
assert.equal(await t.count('#board .box'), 2);
await t.hear('Let me explain with a flow chart.');
assert.equal(await kindNow(), 'steps');
assert.equal(await t.count('#board .box'), 2, 'the same drawing');
await t.hear("That's it.");

await t.app.close();
assert.deepEqual(errors, []);
console.log('Passed');
