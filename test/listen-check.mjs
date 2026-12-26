// Plays a sound file to the app as if it came from the microphone.
// Usage: node test/listen-check.mjs <48 kHz .wav> <folder holding the unpacked speech model> <seconds> [pdf]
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
if (pdf) await t.openFile(path.resolve(pdf)); else { await t.page.click('#sample'); await t.ready(); }
const began = Date.now();
if (process.env.BY_HAND) { await t.page.click('#listen'); await t.page.waitForTimeout(500); await t.page.click('#listen'); } // it starts by itself
await t.page.waitForFunction(() => document.querySelector('#listen').getAttribute('aria-pressed') === 'true', null, { timeout: 30000 });
console.log(`listening after ${Date.now() - began} ms`);
await t.page.waitForTimeout(Number(seconds) * 1000);
const heard = await t.page.locator('#heard-list li').evaluateAll((items) => items.map((i) => [i.classList.contains('done') ? 'DID ' : '    ', i.firstChild.textContent, '=>', i.lastChild.textContent].join(' ')));
console.log(heard.reverse().join('\n'));
await t.shot(`listen-${name}`);
await t.page.click('#listen');
await t.page.waitForTimeout(500);
await t.app.close();
console.log('errors:', errors);
