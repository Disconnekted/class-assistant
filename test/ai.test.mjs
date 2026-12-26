import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { fork } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import tar from 'tar-stream';
import { checkDrawing, checkMeaning, looksLikeComparison } from '../src/renderer/ai-check.mjs';

const { ENGINE, fetchModelFile, unpackPackage } = createRequire(import.meta.url)('../src/ai-model.js');

test('a drawing holds only what the teacher said', () => {
  const said = ['My grandmother was born in 1950.', 'She got married at twenty five.'];
  assert.deepEqual(checkDrawing({ kind: 'timeline', title: 'Grandmother', boxes: ['1950: Grandmother was born', '25: She got married'] }, said), { kind: 'timeline', title: 'Grandmother', items: [{ text: 'Grandmother was born', when: '1950' }, { text: 'She got married', when: '25' }] });
  assert.equal(checkDrawing({ kind: 'timeline', title: 'x', boxes: ['1950: Grandmother was born', '1975: She got married'] }, said), null, 'a date nobody said');
  assert.equal(checkDrawing({ kind: 'map', title: 'x', boxes: ['Whales sing songs', 'Volcanoes erupt often'] }, said), null);
  for (const bad of [null, {}, { boxes: 'x', title: '' }, { boxes: [], title: '' }, { boxes: [1, null], title: 'x' }]) assert.equal(checkDrawing(bad, said), null);
});

test('comparisons, and causes after a wrong box is left out', () => {
  const made = checkDrawing({ kind: 'compare', title: 'Book and film', boxes: ['Book: takes days', 'Film: done in two hours', 'Both: tell a story'] }, ['A book takes days.', 'A film is done in 2 hours.', 'They tell a story.']);
  assert.deepEqual([made.sides, made.items.map(({ side }) => side)], [['Book', 'Film'], [0, 1, 2]]);
  const cause = checkDrawing({ kind: 'cause', title: 'Milk', boxes: ['The milk was left out', 'The milk smelled bad', 'order_description', 'Nobody had cereal'] }, ['The milk was left out.', 'The milk smelled bad.', 'Nobody had cereal.']);
  assert.deepEqual(cause.items.map(({ after }) => after), [null, 0, 1]);
});

test('meanings', () => {
  assert.equal(checkMeaning('A flying insect with big wings.', 'dragonfly'), 'a flying insect with big wings');
  for (const bad of ['Damp means wet', 'one two three four five six seven eight nine ten eleven twelve thirteen', '', undefined]) assert.equal(checkMeaning(bad, 'damp'), null);
});

test('the model is checked, and carries on after a break', async () => {
  const bytes = Buffer.from('a model of some length'), root = mkdtempSync(path.join(tmpdir(), 'ai-'));
  const model = { name: 'm.gguf', url: 'https://x/m', size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  writeFileSync(path.join(root, 'm.gguf.part'), bytes.subarray(0, 7));
  let asked;
  await fetchModelFile(root, async (_url, { headers }) => { asked = headers.Range; return new Response(bytes.subarray(7), { status: 206 }); }, () => {}, model);
  assert.equal(asked, 'bytes=7-');
  assert.deepEqual(readFileSync(path.join(root, 'm.gguf')), bytes);
  const other = mkdtempSync(path.join(tmpdir(), 'ai-'));
  await assert.rejects(fetchModelFile(other, async () => new Response(Buffer.from('b model of some length')), () => {}, model), /damaged/);
  assert.ok(!existsSync(path.join(other, 'm.gguf')));
});

test('the engine only comes from npm with fingerprints, and unpacks inside its folder', async () => {
  for (const { url, integrity, to } of ENGINE.files) { assert.match(url, /^https:\/\/registry\.npmjs\.org\//); assert.match(integrity, /^sha512-.{88}$/); assert.match(to, /^node_modules\/[\w@./-]+$/); assert.ok(!to.includes('..')); }
  const pack = tar.pack(), root = mkdtempSync(path.join(tmpdir(), 'ai-'));
  pack.entry({ name: 'package/index.js' }, 'ok'); pack.entry({ name: 'package/../../evil.js' }, 'bad'); pack.finalize();
  const parts = []; for await (const part of pack) parts.push(part);
  await unpackPackage(gzipSync(Buffer.concat(parts)), path.join(root, 'in', 'here'));
  assert.ok(existsSync(path.join(root, 'in/here/index.js')) && !existsSync(path.join(root, 'evil.js')) && !existsSync(path.join(root, 'in/evil.js')) && !existsSync(path.join(root, 'in/here/evil.js')));
});

test('numbers, "not", and facts that nobody said', () => {
  const ok = (box, ...said) => Boolean(checkDrawing({ kind: 'map', title: '', boxes: [box] }, said));
  for (const [box, said] of [['Born in 1950', 'She was born in nineteen fifty.'], ['It costs 100 dollars', 'It costs one hundred dollars.'], ['He was 15', 'He was fifteen.'], ['The town has 1000 people', 'The town has 1,000 people.'], ['One person hides', 'A person hides.'], ['The roof falls down without walls', 'Without walls the roof falls down.'], ['Birds can fly', "Penguins can't fly, but birds can fly."], ['Nobody had cereal', 'Nobody could have cereal.']]) assert.ok(ok(box, said), box);
  for (const [box, said] of [['He has 100 coins', 'He has 10 coins.'], ['Born in 1900', 'Born in 190.'], ['He was fifteen', 'He was young.'], ['Penguins can fly', "Penguins can't fly."], ['Spiders are insects', 'Spiders are not insects.'], ['Dinosaurs were killed by an asteroid', 'The dinosaurs died.']]) assert.ok(!ok(box, said), box);
  const toads = checkDrawing({ kind: 'compare', title: '', boxes: ['Frog: smooth skin', 'Toad: dry skin', 'Toads: live on land'] }, ['A frog has smooth skin.', 'Toads have dry skin and live on land.']);
  assert.deepEqual(toads.items.map(({ side }) => side), [0, 1, 1]);
  assert.equal(checkDrawing({ kind: 'timeline', title: '', boxes: ['Eggs hatch', 'Tadpoles grow'] }, ['Eggs hatch.', 'Tadpoles grow.'], { chosen: 'timeline' }).kind, 'timeline');
});

test('a web page instead of the model is refused, and nothing is lost', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'ai-'));
  writeFileSync(path.join(root, 'm.part'), 'abc');
  await assert.rejects(fetchModelFile(root, async () => new Response('<html>', { status: 206, headers: { 'content-length': '6' } }), () => {}, { name: 'm', url: 'https://x', size: 100, sha256: '' }), /web filter/);
  for (const headers of [{ 'content-type': 'text/html' }, { 'content-length': '6' }, {}]) await assert.rejects(fetchModelFile(root, async () => new Response('<html>', { status: 200, headers }), () => {}, { name: 'm', url: 'https://x', size: 100, sha256: '' }), /web filter/);
  assert.equal(readFileSync(path.join(root, 'm.part'), 'utf8'), 'abc');
});

test('the worker starts from the folder of a small update', async () => {
  const base = path.join(import.meta.dirname, '..'), update = mkdtempSync(path.join(tmpdir(), 'update-'));
  cpSync(path.join(base, 'src'), path.join(update, 'src'), { recursive: true, filter: (file) => !file.includes('models') });
  const worker = fork(path.join(update, 'src/ai-worker.js'), [], { env: { ...process.env, CLASS_ASSISTANT_BASE: base }, silent: true });
  const answer = await new Promise((resolve) => { worker.on('message', resolve); worker.on('exit', (code) => resolve({ type: `exit ${code}` })); worker.send({ type: 'load', root: '/nowhere' }); });
  worker.kill();
  assert.equal(answer.type, 'load-failed');
});

test('each fact is on the side that the teacher put it on', () => {
  const said = ['Think about a book and a film.', 'With the book you make the pictures in your own head.', 'The film gives you the pictures.', 'A book takes days.', 'A film is done in two hours.'];
  const made = checkDrawing({ kind: 'compare', title: 'Film and book', boxes: ['Film: Make pictures in your head', 'Film: Gives you the pictures', 'Book: Book takes days', 'Film: Film is done in two hours'] }, said);
  assert.deepEqual(made.items.map(({ side }) => made.sides[side]), ['Book', 'Film', 'Book', 'Film']);
  for (const [text, topic] of [['Whales breathe air. Fish breathe under water.', 'whales and fish'], ['Cats like to be alone. Dogs want people. Cats wash themselves. Dogs need a bath.', ''], ['A heart is like a pump. The blood is the water.', '']]) assert.ok(looksLikeComparison([text], topic), text);
  for (const [text, topic] of [['You need good food. You need sleep. You need friends.', 'a healthy life'], ['It gets warm. The days get long. Leaves drop.', 'the seasons'], ['The boy fell. He broke his arm.', '']]) assert.ok(!looksLikeComparison([text], topic), text);
});

test('one sentence about two things', () => {
  const sides = (said, ...boxes) => { const made = checkDrawing({ kind: 'compare', title: '', boxes }, said); return made && made.items.map(({ side }) => (side === 2 ? 'both' : made.sides[side])); };
  assert.deepEqual(sides(['Frogs have smooth skin but toads have dry skin.'], 'Frogs: Smooth skin', 'Toads: Dry skin'), ['Frogs', 'Toads']);
  assert.deepEqual(sides(['Unlike frogs, toads have dry skin.', 'Frogs jump far.'], 'Toads: Dry skin', 'Frogs: Jump far'), ['Toads', 'Frogs']);
  assert.deepEqual(sides(['Toads are bigger than frogs.', 'Frogs jump far.'], 'Toads: Bigger than frogs', 'Frogs: Jump far'), ['Toads', 'Frogs']);
  assert.deepEqual(sides(['Whales breathe air, while fish breathe under water.', 'They both live in the sea.'], 'Whales: Breathe air', 'Fish: Breathe under water', 'Both: Live in the sea'), ['Whales', 'Fish', 'both']);
});

test('small words that the model adds do no harm', () => {
  const said = ['Imagine the king prints lots of new coins.', 'Everybody feels rich.', 'They all run to the market.'];
  assert.equal(checkDrawing({ kind: 'cause', title: 'Coins', boxes: ['King prints many new coins.', 'Everybody feels very rich.', 'People run to the market now.'] }, said)?.items.length, 3);
});

test('small words still count when "not" is checked', () => {
  const ok = (box, ...said) => Boolean(checkDrawing({ kind: 'map', title: '', boxes: [box] }, said));
  assert.ok(!ok('The people got well', 'The people did not get well.'));
  assert.ok(!ok('Everyone could go', 'Nobody could go.'));
  assert.equal(checkMeaning('to go', 'go'), null);
});

test('sides stay in place, and an added word is left out', () => {
  const said = ['A book takes days.', 'A film is done in two hours.'];
  const boxes = ['Film: Is done in two hours', 'Book: Takes days'];
  assert.deepEqual(checkDrawing({ kind: 'compare', title: '', boxes }, said).sides, ['Book', 'Film']);
  assert.deepEqual(checkDrawing({ kind: 'compare', title: '', boxes: boxes.slice().reverse() }, said).sides, ['Book', 'Film']);
  const rich = checkDrawing({ kind: 'cause', title: '', boxes: ['People feel rich and happy', 'They buy bread and milk'] }, ['Everybody feels rich.', 'They buy bread and milk.']);
  assert.deepEqual(rich.items.map(({ text }) => text), ['People feel rich', 'They buy bread and milk']);
});

test('words the teacher said in another form stay', () => {
  const texts = (boxes, ...said) => checkDrawing({ kind: 'steps', title: '', boxes }, said)?.items.map(({ text }) => text);
  assert.deepEqual(texts(['Leaves turn brown and fall'], 'The leaves turned brown and fell.'), ['Leaves turn brown and fall']);
  assert.deepEqual(texts(['Winter is cold and snowy'], 'Winter is cold.', 'There is a lot of snow.'), ['Winter is cold and snowy']);
  assert.deepEqual(texts(['It costs one hundred and five'], 'It costs one hundred and five.'), ['It costs one hundred and five']);
  for (const boxes of [['Hot water: burns', 'Cold water: feels nice'], ['Cold water: feels nice', 'Hot water: burns']]) assert.deepEqual(checkDrawing({ kind: 'compare', title: '', boxes }, ['Water can be hot or cold.', 'Hot water burns.', 'Cold water feels nice.'], { topic: 'water' }).sides, ['Hot water', 'Cold water']);
});

test('a side with an everyday word in its name only gets what is about it', () => {
  const said = ['Playing at home is better because it is cheap and safe.', 'A ball can feed the fun of a whole street for years.', "So children who can't pay for a club still play well.", 'However, going out is exciting.', 'You go to new places.'];
  const made = checkDrawing({ kind: 'compare', title: 'Playing', boxes: ['Playing home: Cheap and safe.', 'Playing home: A ball feeds the fun for years.', 'Going out: Exciting.', 'Going out: You go to new places.'] }, said);
  assert.deepEqual(made.items.map(({ side }) => side), [0, 0, 1, 1]);
});

test('part of a side\'s name is no reason to move a box', () => {
  const made = checkDrawing({ kind: 'compare', title: 'Life', boxes: ['Life in the city: Busy.', 'Life in the city: Many cinemas.', 'Life in the country: Calm.'] }, ['Life in the city is busy.', 'Life in the country is calm.', 'The city has many cinemas.']);
  assert.deepEqual(made.items.map(({ side }) => side), [0, 0, 1]);
  const eating = checkDrawing({ kind: 'compare', title: 'Dinner', boxes: ['Cooking: Costs less.', 'Eating out: No dishes.'] }, ['Cooking costs less.', 'When you eat out there are no dishes.']);
  assert.deepEqual(eating.items.map(({ side }) => side), [0, 1]);
});
