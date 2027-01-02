import test from 'node:test';
import assert from 'node:assert/strict';
import lookupModule from '../src/lookup.js';
import picks from '../src/photo-picks.json' with { type: 'json' };
const { createLookup, isPicked, photoKey, searchWords } = lookupModule;

test('searches for the words that matter', () => {
  assert.equal(searchWords('how long a tadpole takes to become a frog'), 'a tadpole takes to become a frog');
  assert.equal(searchWords('what is photosynthesis?'), 'photosynthesis');
});
test('puts results in order, with only pictures from Wikimedia', async () => {
  const asked = [];
  const lookup = createLookup(async (url) => {
    asked.push(url);
    if (url.startsWith('https://thumb.')) return new Response(Buffer.from('x'), { headers: { 'content-type': 'image/png' } });
    return Response.json({ query: { pages: [
      { index: 2, title: 'Frog', extract: 'B', fullurl: 'https://en.wikipedia.org/wiki/Frog', thumbnail: { source: 'https://elsewhere.example/a.png' } },
      { index: 1, title: 'Tadpole', extract: 'A', pageimage: 'Tadpole.jpg', fullurl: 'https://en.wikipedia.org/wiki/Tadpole', thumbnail: { source: 'https://thumb.wikimedia.org/a.png' } }] } });
  });
  const results = await lookup('tadpoles');
  assert.deepEqual(results.map((r) => [r.title, r.picture]), [['Tadpole', 'data:image/png;base64,eA=='], ['Frog', null]]);
  assert.equal(asked.length, 2);
});
test('nothing found', async () => { assert.deepEqual(await createLookup(async () => Response.json({ batchcomplete: true }))('zzz'), []); });

test('common words get a photo that was chosen by eye, and the next one when it is turned down', async () => {
  const asked = [];
  const lookup = createLookup(async (url) => { asked.push(url); return new Response(Buffer.from('x'), { headers: { 'content-type': 'image/jpeg' } }); });
  const first = await lookup.photo('water'), second = await lookup.photo('The Water', [first.file]);
  assert.match(first.title, /water/i);
  assert.ok(first.picture && second.picture && first.file !== second.file);
  assert.ok(asked.every((url) => /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//.test(url)), 'no article is asked for');
  for (const [said, title] of [['dogs', 'Golden Retriever'], ['leaves', 'Leaf'], ['puppies', 'Puppy'], ['a potato', 'Yukon Gold potato'], ['potatoes', 'Yukon Gold potato'], ['glasses', 'Glasses']]) assert.equal((await lookup.photo(said)).title, title, said);
});
test('a chosen photo that is gone gives way to the next, a lost connection does not', async () => {
  let calls = 0;
  const gone = createLookup(async () => (calls++ ? new Response(Buffer.from('x'), { headers: { 'content-type': 'image/jpeg' } }) : new Response('', { status: 404 })));
  assert.ok((await gone.photo('water')).picture);
  const busy = createLookup(async () => { calls = -1; return new Response('', { status: 429 }); });
  await assert.rejects(busy.photo('water'), /429/);
});
test('the chosen photos are well formed', () => {
  for (const [word, all] of Object.entries(picks)) {
    assert.equal(word, word.toLowerCase());
    assert.ok(all.length && new Set(all.map(([, place]) => place)).size === all.length, word);
    for (const [title, place] of all) assert.ok(title && /^(?:upload|thumb)\.wikimedia\.org\/wikipedia\/(?:commons|en)\/.+\.(?:jpe?g|png|webp|tiff?)$/i.test(place), `${word}: ${place}`);
  }
});
test('other words that look alike get no chosen photo', () => {
  for (const word of ['leave', 'cares', 'stares', 'hates', 'present', 'plates', 'letter', 'ring', 'constructor']) assert.equal(isPicked(word), false, word);
  for (const word of ['water', 'bikes', 'boxes', 'cherries', 'Wolves', 'burgers', 'shoe']) assert.equal(isPicked(word), true, word);
  for (const [one, other] of [['potatoes', 'a potato'], ['bike', 'bicycles'], ['leaves', 'leaf'], ['cherries', 'cherry']]) assert.equal(photoKey(one), photoKey(other));
});

test('a picture for the whole screen is larger, if there is one', async () => {
  const asked = [];
  const fetchOne = (small) => async (url) => { asked.push(url.match(/\d+px/)?.[0]); return small && /960px/.test(url) ? { ok: false, status: 400 } : { ok: true, headers: new Map([['content-type', 'image/jpeg']]), arrayBuffer: async () => Buffer.from('x') }; };
  const chosen = () => [{ title: 'Whale', file: 'Whale.jpg', address: 'https://thumb.wikimedia.org/a/500px-Whale.jpg' }];
  assert.ok((await createLookup(fetchOne(false), { chosen }).photo('whale', [], true)).picture);
  assert.ok((await createLookup(fetchOne(true), { chosen }).photo('whale', [], true)).picture);
  assert.ok((await createLookup(fetchOne(false), { chosen }).photo('whale')).picture);
  assert.deepEqual(asked, ['960px', '960px', '500px', '500px']);
});
