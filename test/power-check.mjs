// Checks that the app rests when nobody uses it, and is ready again as soon as somebody does. Usage: npm run test:power
import assert from 'node:assert/strict';
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out } from './app-check.mjs';

const profile = path.join(out, 'power');
rmSync(profile, { recursive: true, force: true });
const t = await launch({ profile });
await t.app.evaluate(({ ipcMain, BrowserWindow }) => {
  const send = (message) => BrowserWindow.getAllWindows()[0].webContents.send('ai', message);
  globalThis.pretend = { loads: 0, rests: 0 };
  ipcMain.removeHandler('ai-status');
  ipcMain.handle('ai-status', () => ({ ready: true, possible: true, gigabytes: 3 }));
  for (const name of ['ai-load', 'ai-rest']) ipcMain.removeAllListeners(name);
  ipcMain.on('ai-load', () => { pretend.loads += 1; setTimeout(send, 50, { type: 'loaded', on: 'pretend' }); });
  ipcMain.on('ai-rest', () => { pretend.rests += 1; });
});
await t.page.evaluate(() => localStorage.setItem('quiet-minutes', '0.1')); // six seconds
await t.page.reload();
await t.page.waitForSelector('#welcome');
await t.page.click('#sample');
await t.ready();
const count = () => t.app.evaluate(() => ({ loads: pretend.loads, rests: pretend.rests }));
const workers = () => t.page.workers().filter((one) => one.url().includes('meaning-worker')).length;
const until = async (check, what) => { for (let i = 0; i < 100; i += 1) { if (await check()) return console.log(`  ok    ${what}`); await t.page.waitForTimeout(200); } assert.fail(what); };

const library = path.join(profile, 'library');
const kept = () => readdirSync(library, { recursive: true }).map(String).find((file) => file.endsWith('meanings.bin'));
await until(() => Boolean(kept()), 'what the sentences mean is kept');
await until(async () => (await count()).rests === 1 && workers() === 0, 'the AI model and the meaning model rest after a quiet time');
await t.page.mouse.move(300, 300);
await until(async () => (await count()).loads === 2 && workers() === 1, 'they come back when the mouse moves');
await t.say('underline the main idea of the first paragraph', /^Underlined/);
await until(async () => (await count()).rests === 2, 'they rest again');
await t.say('highlight the part about breathing', /./);
await until(async () => (await count()).loads === 3, 'they come back for an instruction');

const file = path.join(library, kept()), written = statSync(file).mtimeMs;
await t.page.click('#home');
await t.page.waitForTimeout(400);
await t.page.click('#library .entry');
await t.ready();
await t.page.waitForTimeout(2500);
assert.ok(existsSync(file));
assert.equal(statSync(file).mtimeMs, written, 'nothing is worked out twice');
console.log('  ok    a book that was open before is not worked through again');
await t.app.close();
assert.deepEqual(errors, []);
console.log('Passed');
process.exit(0);
