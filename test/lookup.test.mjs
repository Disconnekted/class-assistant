import test from 'node:test';
import assert from 'node:assert/strict';
import lookupModule from '../src/lookup.js';
const { createLookup, searchWords } = lookupModule;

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
      { index: 1, title: 'Tadpole', extract: 'A', pageimage: 'Tadpole.png', fullurl: 'https://en.wikipedia.org/wiki/Tadpole', thumbnail: { source: 'https://thumb.wikimedia.org/a.png' } }] } });
  });
  const results = await lookup('tadpoles');
  assert.deepEqual(results.map((r) => [r.title, r.picture]), [['Tadpole', 'data:image/png;base64,eA=='], ['Frog', null]]);
  assert.equal(asked.length, 2);
});
test('nothing found', async () => { assert.deepEqual(await createLookup(async () => Response.json({ batchcomplete: true }))('zzz'), []); });
