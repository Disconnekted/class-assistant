// Reading aloud, with a pretend voice: which sentences, the words that stop it, and its own voice coming back through the microphone.
// Usage: npm run test:reading
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'reading');
rmSync(profile, { recursive: true, force: true });
const t = await launch({ profile });
const book = path.join(out, 'Session.pdf');
await printFile(t.app, path.join(root, 'tools', 'session.html'), book);
await t.openFile(book);
await t.page.evaluate(() => {
  let going;
  window.spoken = [];
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(text) { this.text = text; } } });
  Object.defineProperty(window, 'speechSynthesis', { value: {
    getVoices: () => window.noVoice ? [] : [{ name: 'Microsoft Zira', lang: 'en-US', localService: true }],
    speak(words) { window.spoken.push(words.text); going = setTimeout(() => words.onend(), window.each ?? 400); },
    cancel() { clearTimeout(going); },
  } });
  window.each = 400;
});
const spoken = () => t.page.evaluate(() => window.spoken);
const forget = () => t.page.evaluate(() => { window.spoken = []; });
const wait = (ms) => t.page.waitForTimeout(ms);
const shown = () => t.page.isVisible('#reading');
// Words heard while it reads get no line of their own.
const whisper = (text) => t.app.evaluate(({ BrowserWindow }, message) => BrowserWindow.getAllWindows()[0].webContents.send('speech', message), { type: 'heard', id: Date.now(), text, teacher: true });

assert.match(await t.hear('Read paragraph two.'), /^Reading aloud/);
assert.equal(await shown(), true);
await t.shot('reading');
const lines = await t.page.locator('#heard-list li').count();
await whisper('Highlight the title.');
await whisper('Some students believe that walking is the better choice.');
await wait(500);
assert.equal(await t.page.locator('#heard-list li').count(), lines, 'nothing is acted on while it reads');
assert.equal((await t.marks()).length, 0);
await t.page.waitForSelector('#reading', { state: 'hidden', timeout: 15000 });
let said = await spoken();
assert.match(said[0], /^Some students believe that walking is the better choice\.$/);
assert.ok(said.length >= 5 && !/On the other hand/.test(said.join(' ')), said.join(' | '));
assert.equal(await shown(), false, 'it ends by itself');

await forget();
await wait(2600);
assert.match(await t.hear('Read this page aloud.'), /^Reading aloud/);
await wait(1500);
await whisper('Stop.');
await wait(500);
assert.equal(await shown(), false);
said = await spoken();
assert.match(said[0], /^Imagine waking up/);
assert.ok(said.length < 5);
await wait(2600);

await forget();
await t.hear('Read the topic sentence of body paragraph two.');
assert.match((await spoken())[0], /^On the other hand, taking the bus/);
await t.page.click('#reading-pause');
await wait(1500);
assert.equal(await shown(), true);
await t.page.click('#reading-pause');
await wait(200);
assert.equal((await spoken()).length, 2, 'goes on with the same sentence');
await t.page.keyboard.press('Escape');
await wait(2700);
assert.equal(await shown(), false);
assert.equal(await t.hear('Can you read paragraph two?'), '', 'a question to a student');
assert.match(await t.hear('Highlight the title.'), /^Highlighted/);
await t.page.evaluate(() => { window.noVoice = true; });
await t.hear('Read paragraph two.');
await wait(2000);
assert.match(await t.page.textContent('#heard-list li:first-child .outcome'), /no English voice/);
await t.app.close();
assert.deepEqual(errors, []);
console.log('Passed');
process.exit(0);
