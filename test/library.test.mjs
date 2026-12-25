import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const { createLibrary, readSaved, writeSaved } = createRequire(import.meta.url)('../src/library.js');
const marks = [{ id: 'a' }, { id: 'b' }];

test('a saved file that cannot be read is never written over', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'library-')), library = createLibrary(root);
  const { id } = await library.add('Book.pdf', Buffer.from('pdf'), 'class');
  await library.save(id, { marks, page: 2 });
  const file = path.join(root, id, 'info.json'), saved = readFileSync(file);
  rmSync(file); mkdirSync(file); // reading it now fails, and not because it isn't there
  await assert.rejects(library.open(id));
  rmSync(file, { recursive: true }); writeFileSync(file, saved);
  assert.deepEqual((await library.open(id)).marks, marks);
});

test('a damaged file is set aside, and the copy before it is used', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'library-')), library = createLibrary(root);
  const { id } = await library.add('Book.pdf', Buffer.from('pdf'));
  await library.save(id, { marks, page: 2 });
  await library.save(id, { marks, page: 3 });
  const file = path.join(root, id, 'info.json');
  writeFileSync(file, '\0\0\0');
  const opened = await library.open(id);
  assert.deepEqual([opened.marks, opened.page], [marks, 2]);
  assert.ok(existsSync(`${file}.damaged`));
});

test('nothing is written over a list or a copy that cannot be read', async () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'lists-')), 'tasks.json');
  mkdirSync(file);
  await assert.rejects(writeSaved(file, [1]));
  rmSync(file, { recursive: true }); writeFileSync(file, '\0'); mkdirSync(`${file}.bak`);
  await assert.rejects(readSaved(file, []));
});

test('a PDF whose name was damaged is still in the list', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'library-')), library = createLibrary(root);
  const { id } = await library.add('Book.pdf', Buffer.from('pdf'));
  rmSync(path.join(root, id, 'info.json.bak'), { force: true });
  writeFileSync(path.join(root, id, 'info.json'), '\0');
  assert.deepEqual((await library.list()).map((pdf) => pdf.id), [id]);
});

test('lists', async () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'lists-')), 'tasks.json');
  assert.deepEqual(await readSaved(file, []), []);
  await writeSaved(file, [1]); await writeSaved(file, [1, 2]);
  assert.deepEqual(await readSaved(file, []), [1, 2]);
  assert.deepEqual(await readSaved(`${file}.bak`, []), [1]);
});
