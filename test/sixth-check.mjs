// What the teacher found in the sixth try-out: new explanations, branches, words above a word, "show another", "next", the own voice.
// Usage: npm run test:sixth
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'sixth');
rmSync(profile, { recursive: true, force: true });
mkdirSync(profile, { recursive: true });
writeFileSync(path.join(profile, 'students.json'), JSON.stringify({ '': { names: ['Ana', 'Ben', 'Cho'], away: [] } }));
const t = await launch({ profile }), { page } = t;
const check = (name) => console.log(`  ok    ${name}`);
const message = () => page.textContent('#message');
const topics = () => page.textContent('#board-sheet .topic');
const boxes = () => page.locator('#board-sheet .box .words').allTextContents();

assert.equal(await page.isVisible('#voice-offer'), true);
await page.click('#voice-later');
assert.equal(await page.isVisible('#voice-offer'), false);
const pdf = path.join(out, 'essay.pdf');
await printFile(t.app, path.join(root, 'tools', 'essay.html'), pdf);
await t.openFile(pdf);

// A new explanation is a new drawing, also when the one before was not ended.
await t.hear('Let me explain why rivers flood.');
await t.hear('It rains a lot because the clouds are heavy.');
await t.hear('Then the river gets full.');
const before = await boxes();
assert.ok(before.length);
await t.hear('Let me explain how to make tea.');
await t.hear('First, boil the water.');
await t.hear('Then put the tea in the cup.');
await page.waitForTimeout(500);
const tea = await boxes();
assert.ok(tea.length && !tea.some((one) => /rain|river/i.test(one)), tea.join(' | '));
assert.match(await topics(), /tea/i);
await t.hear("That's it.");
assert.match(await page.textContent('#board-state-text'), /Say “continue”/);
check('a new explanation is a new drawing');

// Ideas go where the teacher says.
await t.hear('Brainstorm about frogs.');
await t.hear('Habitat');
await t.hear('Food');
await t.hear('Habitat');
assert.match(await page.textContent('#board-state-text'), /Adding to “Habitat”/);
assert.equal(await t.count('#board-sheet .box.into'), 1);
await t.hear('Ponds');
await t.shot('branch');
await t.hear('Under food, insects and worms.');
await t.hear('at another branch.');
assert.ok(!(await boxes()).some((one) => /another/i.test(one)), 'the words are no idea');
await t.hear('Weather');
const depth = async (name) => page.locator('#board-sheet .box', { hasText: name }).getAttribute('data-depth');
assert.deepEqual([await depth('Ponds'), await depth('Insects'), await depth('Weather')], ['2', '2', '1']);
await t.hear("That's it.");
assert.equal(await page.textContent('#board-go'), 'Continue');
await t.hear('More about habitat.');
await t.hear('Rivers');
assert.equal(await depth('Rivers'), '2');
await page.click('#board-go');
await page.locator('#board-sheet .box', { hasText: 'Weather' }).click();
await page.click('.box-editor >> text=Add to this');
await t.hear('Rain');
assert.equal(await depth('Rain'), '2');
await t.hear("That's it.");
await t.hear('Close the board.');
check('ideas go to the branch that was named');

// The synonym stands above the word, also when the line above is underlined.
await t.hear('Underline paragraph two.');
await t.hear('Synonym for phone.');
await t.hear('Synonym for difficult.');
await page.waitForTimeout(600);
await t.shot('above');
const marks = await t.marks(), notes = marks.filter(({ type, by }) => type === 'note' && by);
assert.ok(notes.length >= 1);
for (const note of notes) assert.ok(note.short === note.text, `${note.text} is above its word, not in the margin`);
assert.ok(marks.filter(({ type }) => type === 'underline').length);
check('a synonym above its word');

// "Next" is the next student.
await t.hear('Pick a student.');
const first = await page.textContent('#card-title');
await t.hear('Next.');
assert.notEqual(await page.textContent('#card-title'), first);
await t.hear('Next student.');
assert.deepEqual(await t.marks(), marks, 'the marks stay where they are');
await t.hear('Close the card.');
check('“next” picks another student');

// The teacher's own voice, with a pretend one: the sentences come from it, and nothing is listened to meanwhile.
await page.evaluate(() => { localStorage.setItem('own-voice', 'yes'); });
await t.app.evaluate(({ ipcMain, BrowserWindow }) => {
  globalThis.said = []; globalThis.talking = [];
  ipcMain.removeHandler('own-voice-status');
  ipcMain.handle('own-voice-status', () => ({ ready: true, megabytes: 98, seconds: 12 }));
  ipcMain.removeAllListeners('own-voice-say');
  ipcMain.on('speech-reading', (_event, on) => globalThis.talking.push(on));
  ipcMain.on('own-voice-say', (_event, { id, text }) => {
    globalThis.said.push(text);
    const rate = 8000, length = rate * 0.4, bytes = Buffer.alloc(44 + length * 2);
    bytes.write('RIFF', 0); bytes.writeUInt32LE(36 + length * 2, 4); bytes.write('WAVEfmt ', 8); bytes.writeUInt32LE(16, 16); bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22);
    bytes.writeUInt32LE(rate, 24); bytes.writeUInt32LE(rate * 2, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34); bytes.write('data', 36); bytes.writeUInt32LE(length * 2, 40);
    setTimeout(() => BrowserWindow.getAllWindows()[0].webContents.send('own-voice', { type: 'sound', id, bytes }), 50);
  });
});
await page.reload();
await page.waitForSelector('#welcome');
await page.locator('#library .entry').first().click();
await t.ready();
assert.match(await t.hear('Read paragraph two.'), /^Reading aloud/);
await page.waitForTimeout(2600);
const said = await t.app.evaluate(() => globalThis.said);
assert.ok(said.length >= 3 && new Set(said).size === said.length, said.join(' | '));
await page.keyboard.press('Escape');
await page.waitForTimeout(2700);
assert.deepEqual(await t.app.evaluate(() => globalThis.talking), [true, false]);
check('reads with the own voice');
// "Hear it", under "What I heard".
await t.app.evaluate(() => { globalThis.said = []; globalThis.talking = []; });
await page.evaluate(() => document.getElementById('voice-try').click());
await page.waitForTimeout(4600);
assert.deepEqual(await t.app.evaluate(() => [globalThis.said.length, ...globalThis.talking]), [1, true, false]);
assert.equal(await page.isVisible('#reading'), false);
check('“Hear it” says one sentence and ends');
// A sound that can't be played: Windows reads on, or it ends, but it never hangs.
await t.app.evaluate(({ ipcMain, BrowserWindow }) => {
  ipcMain.removeAllListeners('own-voice-say');
  ipcMain.on('own-voice-say', (_event, { id }) => BrowserWindow.getAllWindows()[0].webContents.send('own-voice', { type: 'sound', id, bytes: Buffer.alloc(60) }));
  globalThis.talking = [];
});
await page.evaluate(() => document.getElementById('voice-try').click());
await page.waitForTimeout(14000);
assert.equal(await page.isVisible('#reading'), false);
assert.deepEqual(await t.app.evaluate(() => globalThis.talking), [true, false]);
check('a broken sound does not hang');
await t.app.close();
assert.deepEqual(errors, []);
console.log('Passed');
process.exit(0);
