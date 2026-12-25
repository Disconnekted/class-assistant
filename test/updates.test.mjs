import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';

const { createUpdates, open, compare, NEEDS } = createRequire(import.meta.url)('../src/updates.js');
const pack = (version, files = { 'src/main.js': '1' }, needs = NEEDS) => gzipSync(JSON.stringify({ version, needs, files: Object.fromEntries(Object.entries(files).map(([name, text]) => [name, Buffer.from(text).toString('base64')])) }));
const place = () => { const root = mkdtempSync(path.join(tmpdir(), 'updates-')); const downloads = path.join(root, 'downloads'), folder = path.join(root, 'updates'); mkdirSync(downloads); return { downloads, folder }; };
const offline = async () => { throw new Error('offline'); };
const site = (info, bytes) => async (url) => (url.endsWith('.json') ? { ok: true, json: async () => info } : { ok: true, arrayBuffer: async () => bytes });

test('versions in order', () => {
  assert.ok(compare('0.10.0', '0.9.1') > 0);
  assert.equal(compare('1.0.0', '1.0.0'), 0);
});

test('an update in Downloads is found, even without the internet', async () => {
  const { downloads, folder } = place();
  for (const name of ['Class Assistant 0.8.0.update', 'Class Assistant 0.10.0 (1).update', 'Class Assistant 0.6.0.update', 'My holiday.update']) writeFileSync(path.join(downloads, name), pack('0.10.0', { 'src/main.js': 'new', 'src/renderer/a b.mjs': 'x' }));
  const updates = createUpdates({ version: '0.7.0', downloads, folder, fetch: offline, feed: 'https://x/latest.json' });
  const { found, problem } = await updates.check();
  assert.equal(found.version, '0.10.0');
  assert.equal(problem, 'offline');
  assert.equal(await updates.install(), '0.10.0');
  assert.equal(readFileSync(path.join(folder, '0.10.0/src/main.js'), 'utf8'), 'new');
  assert.deepEqual(readdirSync(folder), ['0.10.0']);
});

test('an update from the internet is checked before it is installed', async () => {
  const { downloads, folder } = place(), bytes = pack('0.8.0');
  const info = { version: '0.8.0', needs: NEEDS, url: 'https://x/a.update', sha256: createHash('sha256').update(bytes).digest('hex') };
  const make = (more, got = bytes) => createUpdates({ version: '0.7.0', downloads, folder, fetch: site({ ...info, ...more }, got), feed: 'https://x/latest.json' });
  await assert.rejects(make({}, pack('0.8.0', { 'src/main.js': 'other' })).install(), /damaged/);
  await assert.rejects(make({ url: 'http://x/a.update' }).install(), /unsafe/);
  await assert.rejects(make({ needs: NEEDS + 1 }).install(), /full download/);
  assert.equal((await make({ version: '0.7.0' }).check()).found, null);
  assert.ok(!existsSync(path.join(folder, '0.8.0')));
  assert.equal(await make({}).install(), '0.8.0');
  writeFileSync(path.join(folder, 'state.json'), JSON.stringify({ tries: { '0.8.0': 2 } }));
  assert.equal((await make({}).check()).found, null); // it did not start last time
});

test('odd files are refused', () => {
  assert.throws(() => open(Buffer.from('hello')), /damaged/);
  for (const name of ['../evil.js', 'src/../../evil.js', '/etc/x', 'src\\..\\x', 'node_modules/x.js', 'C:/x']) assert.throws(() => open(pack('0.8.0', { 'src/main.js': '1', [name]: 'x' })), /not a Class Assistant/, name);
});
