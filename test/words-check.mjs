// "Break up photosynthesis" in the real app, with a pretend voice. Usage: npm run test:words
import assert from 'node:assert/strict';
import { rmSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'words');
rmSync(profile, { recursive: true, force: true });
const t = await launch({ profile });
const { page } = t;
const book = path.join(out, 'Passages.pdf');
await printFile(t.app, path.join(root, 'tools', 'passages.html'), book);
await t.openFile(book);
await page.evaluate(() => {
  let going;
  window.spoken = [];
  Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: class { constructor(text) { this.text = text; } } });
  Object.defineProperty(window, 'speechSynthesis', { value: {
    getVoices: () => (window.noVoice ? [] : [{ name: 'Microsoft Zira', lang: 'en-US', localService: true }]),
    speak(words) { window.spoken.push(words.text); going = setTimeout(() => words.onend(), 250); },
    cancel() { clearTimeout(going); }, addEventListener() {},
  } });
});
const spoken = () => page.evaluate(() => window.spoken);
const whisper = (text) => t.app.evaluate(({ BrowserWindow }, message) => BrowserWindow.getAllWindows()[0].webContents.send('speech', message), { type: 'heard', id: Date.now(), text, teacher: true });
const whole = () => page.waitForSelector('.word-syllables.whole', { timeout: 15000 });
const tiles = () => page.locator('.word-syllables span').allTextContents();
const check = (name) => console.log(`  ok    ${name}`);

await t.hear('Break up photosynthesis.');
assert.deepEqual(await tiles(), ['pho', 'to', 'syn', 'the', 'sis']);
assert.match(await page.textContent('.word-pieces'), /photolight.*synthesisputting together/);
await page.waitForSelector('.word-syllables .now');
await t.shot('word-1');
await whisper('Photo.'); // its own voice in the microphone
await whole();
await page.waitForTimeout(900);
const said = await spoken();
assert.equal(said.length, 6);
assert.equal(said.at(-1), 'photosynthesis');
await t.shot('word-2');
await page.waitForTimeout(2600);
await t.hear('Say it again slowly.');
await whole();
await page.waitForTimeout(900);
assert.equal((await spoken()).length, 12);
await page.waitForTimeout(2600);
check('a word in its syllables, said part by part');

await t.hear('Break up disapointed into parts.'); // heard a little wrong: the word of the page
assert.deepEqual(await tiles(), ['dis', 'ap', 'point', 'ed']);
await t.hear('Close the card.');
assert.equal(await page.isVisible('#card'), false);
const count = (await spoken()).length;
await page.waitForTimeout(3200);
assert.equal((await spoken()).length, count, 'quiet once it is closed');
await t.hear('What does grandfather mean?');
await t.hear('Break it up.');
assert.deepEqual(await tiles(), ['grand', 'fa', 'ther']);
await t.shot('word-3');
await t.hear('Close the card.');
await page.waitForTimeout(2600);
await t.hear('Break up into groups of three.');
assert.equal(await page.isVisible('#card'), false);
check('a word heard a little wrong, and the word talked about last');

await page.evaluate(() => { window.noVoice = true; });
await t.hear('Break up uncomfortable.');
await whole();
assert.match(await page.textContent('.word-pieces'), /unnot.*comfort.*ablecan be/);
await page.click('#class-view').catch(() => {});
await page.waitForTimeout(600);
await t.shot('word-class');
await page.keyboard.press('Escape');
assert.equal(await page.isVisible('#card'), false);
check('without a voice, and in Class view');

assert.deepEqual(errors, []);
await t.app.close();
console.log('Breaking up words works.');
