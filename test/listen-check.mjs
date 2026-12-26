// Plays a sound file to the app as if it came from the microphone.
// Usage: node test/listen-check.mjs <48 kHz .wav> <folder holding the unpacked speech model> <seconds> [pdf]
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, rmSync, symlinkSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out } from './app-check.mjs';

const [wav, model, seconds, pdf] = process.argv.slice(2);
const name = path.basename(wav, '.wav');
const profile = path.join(out, `profile-${name}`);
rmSync(profile, { recursive: true, force: true });
mkdirSync(profile, { recursive: true });
symlinkSync(path.resolve(model), path.join(profile, 'speech'));
if (process.env.TEACHERS) cpSync(process.env.TEACHERS, path.join(profile, 'teachers.json')); // a voice already learned
const t = await launch({ profile, extra: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${path.resolve(wav)}%noloop`] });
await t.page.evaluate(() => {
  const open = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  window.opened = [];
  navigator.mediaDevices.getUserMedia = async (wish) => { const stream = await open(wish); window.opened.push(stream.getAudioTracks()[0]); return stream; };
});
if (pdf) await t.openFile(path.resolve(pdf)); else { await t.page.click('#sample'); await t.ready(); }
const began = Date.now();
if (process.env.BY_HAND) { await t.page.click('#listen'); await t.page.waitForTimeout(500); await t.page.click('#listen'); } // it starts by itself
await t.page.waitForFunction(() => document.querySelector('#listen').getAttribute('aria-pressed') === 'true', null, { timeout: 30000 });
console.log(`listening after ${Date.now() - began} ms`);
await t.page.waitForTimeout(Number(seconds) * 1000);
const heard = await t.page.locator('#heard-list li').evaluateAll((items) => items.map((i) => [i.classList.contains('done') ? 'DID ' : '    ', i.firstChild.textContent, '=>', i.lastChild.textContent].join(' ')));
console.log(heard.reverse().join('\n'));
await t.shot(`listen-${name}`);
// The app must never move the level of the microphone in Windows, and must let go of it when it stops.
assert.ok(await t.page.evaluate(() => window.opened.length && window.opened.every((track) => track.getSettings().autoGainControl === false)), 'automatic volume is off');
for (let i = 0; i < 5; i++) { await t.page.click('#listen'); await t.page.waitForTimeout(i * 40); } // off and on in a hurry
await t.page.waitForTimeout(1500);
assert.deepEqual(await t.page.evaluate(() => [document.querySelector('#listen').getAttribute('aria-pressed'), window.opened.filter((track) => track.readyState === 'live').length]), ['false', 0], 'every microphone is let go');
await t.app.close();
console.log('errors:', errors);
