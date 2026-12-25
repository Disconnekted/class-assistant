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

test('what the sentences of a book mean is kept, and a damaged copy is worked out again', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'library-')), library = createLibrary(root);
  const { id } = await library.add('Book.pdf', Buffer.from('pdf'));
  assert.equal(await library.readMeanings(id), null);
  await library.writeMeanings(id, { texts: ['Bees dance.', '“꿀벌”'], vectors: Float32Array.from([1, 0.5, -1, 0.25]) });
  const kept = await library.readMeanings(id);
  assert.deepEqual([kept.texts, [...kept.vectors]], [['Bees dance.', '“꿀벌”'], [1, 0.5, -1, 0.25]]);
  writeFileSync(path.join(root, id, 'meanings.bin'), Buffer.from([9, 9, 9, 9, 9]));
  assert.equal(await library.readMeanings(id), null);
  await library.remove(id);
  await library.writeMeanings(id, { texts: ['a'], vectors: Float32Array.from([1]) });
  assert.ok(!existsSync(path.join(root, id)), 'a removed PDF does not come back');
});

test('files that a newer version replaced are removed, and nothing else', async () => {
  const need = createRequire(import.meta.url);
  const { MODEL, ENGINE, tidyAi } = need('../src/ai-model.js'), speech = need('../src/speech-model.js'), { createUpdates } = need('../src/updates.js');
  const root = mkdtempSync(path.join(tmpdir(), 'tidy-')), make = (name) => { mkdirSync(path.dirname(path.join(root, name)), { recursive: true }); writeFileSync(path.join(root, name), 'x'); };
  const has = (...names) => names.map((name) => existsSync(path.join(root, name)));
  const engine = `engine-${ENGINE.version}/complete`;
  for (const name of [engine, 'engine-1.0.0/complete', 'old.gguf', 'old.gguf.part', 'notes.txt']) make(name);
  await tidyAi(root);
  assert.deepEqual(has('engine-1.0.0', 'old.gguf'), [true, true], 'the new model is not here yet');
  make(MODEL.name);
  await tidyAi(root);
  assert.deepEqual(has(engine, MODEL.name, 'notes.txt', 'engine-1.0.0', 'old.gguf', 'old.gguf.part'), [true, true, true, false, false, false]);
  for (const name of [`${speech.MODEL.name}/complete`, 'sherpa-onnx-older/tokens.txt', 'sherpa-onnx-older.part']) make(name);
  await speech.tidySpeech(root);
  assert.deepEqual(has(`${speech.MODEL.name}/complete`, 'sherpa-onnx-older', 'sherpa-onnx-older.part', 'notes.txt'), [true, false, false, true]);
  for (const name of ['1.0.0/a', '1.1.0/a', '1.2.0/a', '1.3.0/a', '1.4.0.new/a', '1.5.0/a']) make(name);
  writeFileSync(path.join(root, 'state.json'), JSON.stringify({ tries: { '1.3.0': 2 } }));
  await createUpdates({ version: '1.2.0', folder: root, fetch: null }).tidy();
  assert.deepEqual(has('1.0.0', '1.1.0', '1.2.0', '1.3.0', '1.4.0.new', '1.5.0', 'notes.txt'), [false, true, true, false, false, true, true]);
});

test('a model that was downloaded before is taken in, but never over the app\'s own', () => {
  const { carryOver } = createRequire(import.meta.url)('../src/files.js');
  const root = mkdtempSync(path.join(tmpdir(), 'carry-')), [from, to] = [path.join(root, 'carry-over'), path.join(root, 'own')];
  mkdirSync(path.join(from, 'ai'), { recursive: true }); mkdirSync(to);
  writeFileSync(path.join(from, 'ai', 'model'), 'm'); writeFileSync(path.join(from, 'boards.json'), 'old'); writeFileSync(path.join(to, 'boards.json'), 'own');
  carryOver(from, to);
  assert.equal(readFileSync(path.join(to, 'ai', 'model'), 'utf8'), 'm');
  assert.equal(readFileSync(path.join(to, 'boards.json'), 'utf8'), 'own');
  assert.ok(existsSync(path.join(from, 'boards.json')), 'what is not needed stays where it was');
  carryOver(path.join(root, 'nothing'), to);
  for (const name of ['ai/engine-1/complete', 'ai/engine-1/new', 'ai/model', 'ai/big.gguf']) { mkdirSync(path.dirname(path.join(from, name)), { recursive: true }); writeFileSync(path.join(from, name), 'carried'); }
  mkdirSync(path.join(to, 'ai', 'engine-1')); writeFileSync(path.join(to, 'ai', 'engine-1', 'half'), '');
  carryOver(from, to);
  assert.deepEqual(['engine-1/new', 'engine-1/half', 'big.gguf'].map((name) => existsSync(path.join(to, 'ai', name))), [true, false, true], 'a broken-off download is completed');
  assert.equal(readFileSync(path.join(to, 'ai', 'model'), 'utf8'), 'm');
});
