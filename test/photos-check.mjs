// Photos on the board: a checked one is still there after closing the app, and one from before the check is not.
// Usage: npm run test:photos
import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'photos'), saved = path.join(profile, 'boards.json'), book = path.join(out, 'Session.pdf');
rmSync(profile, { recursive: true, force: true });
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
let shown = [];
const photosAfterStart = async (steps) => {
  const t = await launch({ profile });
  await t.app.evaluate(({ ipcMain }, picture) => { ipcMain.removeHandler('photo'); ipcMain.handle('photo', (_event, topic) => (/frog/i.test(topic) ? { picture, title: 'Frog', url: '' } : { unfit: true })); }, image);
  if (steps) await printFile(t.app, path.join(root, 'tools', 'session.html'), book);
  await t.openFile(book);
  if (steps) for (const said of steps) await t.hear(said); else await t.page.click('#show-board');
  await t.page.waitForTimeout(800);
  const count = await t.page.locator('#board-sheet img.photo').count();
  shown = await t.page.locator('#board-sheet img.photo').evaluateAll((all) => all.map((one) => `${one.closest('.box') ? 'box' : 'title'} ${one.src.length}`));
  await t.shot(`photos-${count}`);
  await t.app.close();
  return count;
};
assert.equal(await photosAfterStart(['Start a mind map about dragons.', 'Add a picture of a dragon.', 'Add a picture of a frog.']), 1);
assert.equal(await photosAfterStart(), 1, 'a checked photo stays');
const boards = JSON.parse(readFileSync(saved, 'utf8')), list = Array.isArray(boards) ? boards : boards.boards;
delete list[0].photosChecked;
list[0].photo = image; // the dragon of an earlier version
writeFileSync(saved, JSON.stringify(boards));
await photosAfterStart();
console.log(shown); // with internet, a fresh photo of the frog comes back
assert.ok(shown.every((one) => one.startsWith('box') && one !== `box ${image.length}`), 'photos from before the check are gone');
assert.ok(!JSON.parse(readFileSync(saved, 'utf8')).some?.((board) => board.photo), 'and not kept either');
// A wrong photo is swapped, on the board and in the warm-up, and the refused one is not asked for again.
{
  const t = await launch({ profile });
  await t.app.evaluate(({ ipcMain }, data) => {
    global.photoAsks = [];
    ipcMain.removeHandler('photo');
    ipcMain.handle('photo', (_event, topic, no, bad) => { global.photoAsks.push([topic, no, bad]); return no === 'b.jpg' ? { unfit: true } : { picture: data.replace(';base64', `;topic=${topic};file=${no ? 'b' : 'a'}.jpg;base64`), title: topic, url: '' }; });
  }, image);
  await t.openFile(book);
  await t.hear('Start a mind map about water.');
  await t.hear('Add a picture of water.');
  await t.page.waitForTimeout(400);
  const source = () => t.page.locator('#board-sheet img.photo').evaluateAll((all) => all.map(({ src, naturalWidth }) => `${src.match(/file=([^;]*)/)?.[1]} ${naturalWidth}`).join());
  assert.equal(await source(), 'a.jpg 1');
  await t.hear("That's the wrong picture.");
  await t.page.waitForTimeout(400);
  assert.equal(await source(), 'b.jpg 1');
  await t.hear('Change the water picture.');
  await t.page.waitForTimeout(400);
  assert.equal(await source(), 'b.jpg 1', 'the only one left stays, as nobody called it wrong');
  await t.hear("That's the wrong picture.");
  await t.page.waitForTimeout(400);
  assert.equal(await source(), '');
  assert.deepEqual(await t.app.evaluate(() => global.photoAsks), [['water', undefined, undefined], ['water', 'a.jpg', true], ['water', 'b.jpg', undefined], ['water', 'b.jpg', true]]);
  await t.app.close();
}
assert.deepEqual(errors, []);
console.log('Passed');
process.exit(0);
