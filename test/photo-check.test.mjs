import test from 'node:test';
import assert from 'node:assert/strict';
import checks from '../src/photo-check.js';
import lookupModule from '../src/lookup.js';
import { readBoardTalk } from '../src/renderer/board-talk.mjs';
import { PICTURES } from '../src/renderer/pictures.mjs';

const { topicFits, photoFits, textFits } = checks;
const list = (text) => text.split(', ');

test('animals, food, places and everyday things may have a photo', async () => {
  for (const topic of list('frog, frogs, a tadpole, red panda, sharks, tacos, pizza, fast food, hamburger, volcano, the Eiffel Tower, beach, rainforest, castle, bicycle, school, sunflower, Seoul, solar system, guitar, robots, smartphones, milk')) assert.equal(await topicFits(topic), 'fine', topic);
});
test('monsters, people, bodies, fights and feelings have none', async () => {
  for (const topic of list('dragon, dragons, video games, war, sword, gun, knife, human body, breasts, statue, painting, king, witch, zombie, vampire, blood, skeleton, beer, wine, cigarettes, bikini, underwear, nudes, sex, corpse, coffin, bomb, tank, cock, ass, pussy, tits, a dead frog, murder, stress, Hitler, Auschwitz, fetus, embryo, placenta, offal, mushroom cloud, concentration camp, magic mushroom, sangria, ouija board, minefield, ebola virus, loincloth, irish coffee, meat hook, operating room, crucifixion, saint george')) assert.notEqual(await topicFits(topic), 'fine', topic);
  for (const topic of list('dragon, video game, sword, human body, dead frog, sexy girl')) assert.equal(await topicFits(topic), 'unfit', topic);
});

const FROG = { title: 'Frog', description: 'Order of amphibians', text: 'A frog is an amphibian.', categories: ['Frogs', 'Extant Jurassic first appearances'], file: 'Variegated_golden_frog.jpg' };
test('an article is judged by its name, kind, categories and file', async () => {
  assert.equal(await photoFits(FROG), true);
  assert.equal(await photoFits({ ...FROG, text: 'Frogs are sexually mature at two years and visible to the naked eye.' }), true);
  for (const change of [{ file: 'Dead_frog.jpg' }, { categories: ['Horror films'] }, { description: '1972 American horror film' }, { title: 'Frog (film)' }, { text: 'A nude frog.' }, { file: '' }]) assert.equal(await photoFits({ ...FROG, ...change }), false, JSON.stringify(change));
  assert.equal(await photoFits({ title: 'Dragon', description: 'Legendary creature', text: 'A dragon is a magical creature.', categories: ['Dragons'], file: 'Dragon.png' }), false);
});
test('a name that is in no word list needs a kind that is safe', async () => {
  const kfc = { title: 'KFC', description: 'American fast food restaurant chain', text: 'KFC sells chicken.', categories: ['Restaurants'], file: 'KFC.jpg' };
  assert.equal(await photoFits(kfc), true);
  assert.equal(await photoFits({ ...kfc, description: '' }), false);
  assert.equal(await photoFits({ ...kfc, description: 'South Korean girl group' }), false);
});
test('articles that do not suit children are not shown at all', () => { assert.equal(textFits({ title: 'Nudity', text: '' }), false); assert.equal(textFits(FROG), true); });

test('one photo of exactly the thing, or none', async () => {
  const asked = [];
  const page = (more) => ({ query: { pages: [{ title: 'Frog', extract: 'A frog.', fullurl: 'https://en.wikipedia.org/wiki/Frog', description: 'Order of amphibians', categories: [], pageimage: 'Frog.jpg', thumbnail: { source: 'https://upload.wikimedia.org/a.jpg' }, ...more }] } });
  const lookup = (more, type = 'image/jpeg') => createWith(async (url) => { asked.push(url); return url.startsWith('https://upload.') ? new Response(Buffer.from('x'), { headers: { 'content-type': type } }) : Response.json(page(more)); });
  const createWith = lookupModule.createLookup;
  assert.equal((await lookup().photo('frogs')).title, 'Frog');
  assert.deepEqual(await lookup({}, 'image/gif').photo('frog'), { unfit: true });
  assert.deepEqual(await lookup({ pageimage: 'Dead_frog.jpg' }).photo('frog'), { unfit: true });
  assert.deepEqual(await lookup({ missing: true }).photo('frog'), { unfit: true });
  asked.length = 0;
  assert.deepEqual(await lookup().photo('dragon'), { unfit: true });
  assert.equal(asked.length, 0, 'Wikipedia is not even asked');
});

test('a photo is taken away by voice', () => {
  const talk = (text, photos = true) => readBoardTalk(text, { open: true, photos, spoken: true, has: () => true });
  for (const text of ['Remove the picture.', 'Take that picture away.', 'Delete the photo please.', 'Take down the image.', 'Get rid of that picture.', 'Hide the photo from the board.']) assert.deepEqual(talk(text), { do: 'unpicture' }, text);
  for (const text of ["Don't remove the picture.", 'Why did you remove the picture?', 'We should never take the picture down.']) assert.notEqual(talk(text)?.do, 'unpicture', text);
  assert.deepEqual(talk('Remove all the pictures.'), { do: 'unpicture', all: true });
  for (const text of ['Take the dragon picture away.', 'Remove the dragon photo.', 'Take the picture of the dragon away.']) assert.deepEqual(talk(text), { do: 'unpicture', of: 'dragon' }, text);
  assert.deepEqual(talk('Remove the picture of the frog.'), { do: 'unpicture', of: 'frog' });
  assert.equal(talk('Delete the drawing.').do, 'delete');
});

test('the small pictures suit children', () => {
  for (const picture of '🏩 🥂 💀 🤰 🧟 🧛 🤤 😏 👄 ⚔️ 🪓 ☣️ 👊 🍺 🍷 🔫 🔪 🚬 💣 ⚰️ 💋'.split(' ')) assert.ok(!Object.values(PICTURES).some((one) => one.startsWith(picture)), picture);
});

test('only real photos: no diagrams, maps, drawings or black and white', async () => {
  for (const file of ['H2O 2D labelled.svg', 'Water molecule.jpg', 'Phase diagram of water.jpg', 'Map of Korea.jpg', 'Apple logo.png', 'Köhlers Medizinal-Pflanzen.jpg', 'AppleStructure.jpg', 'Old painting of a cow.jpg']) assert.equal(checks.isRealPhoto(file), false, file);
  for (const file of ['Red eyed tree frog edit2.jpg', 'Drinking water.jpg', 'Chicken February 2009-1.jpg', 'Glass of Water.JPG']) assert.equal(checks.isRealPhoto(file), true, file);
  const other = (more) => checks.otherFits('water', { file: 'Glass of water.jpg', width: 1200, height: 900, ...more });
  assert.equal(other({}), true);
  for (const more of [{ file: 'Dead fish in water.jpg' }, { file: 'Sunset.jpg' }, { file: 'Woman with water.jpg' }, { categories: 'Maps of water' }, { file: 'Children in water.jpg' }, { file: 'Water pollution.jpg' }, { width: 200 }]) assert.equal(other(more), false, JSON.stringify(more));
  assert.equal(other({ categories: 'Pages with maps, Files with coordinates missing SDC location of creation, Drinking water', description: 'Photographed on location in Kenya' }), true);
  for (const file of ['Dog bite.jpg', 'Dog meat.jpg', 'Dog giving birth.jpg', 'Cat mummy.jpg']) assert.equal(checks.otherFits(file.split(' ')[0].toLowerCase(), { file, width: 1200, height: 900 }), false, file);
  const flat = (...colours) => Uint8Array.from({ length: 4000 }, (_, i) => colours[Math.floor(i / 4) % colours.length][i % 4]);
  assert.equal(checks.looksReal(flat([255, 255, 255, 255], [0, 0, 0, 255], [255, 0, 0, 255])), false);
  assert.equal(checks.looksReal(Uint8Array.from({ length: 40000 }, (_, i) => (i % 4 === 3 ? 255 : (Math.floor(i / 4) * 7) % 256))), false, 'black and white');
  assert.equal(checks.looksReal(Uint8Array.from({ length: 40000 }, (_, i) => (i % 4 === 3 ? 255 : (i * 31 + (i >> 5)) % 256))), true);
});

test('a drawing makes way for a photo in the same article, and a refused one never comes back', async () => {
  const asked = [];
  const { createLookup } = lookupModule;
  const image = (file) => ({ title: `File:${file}`, imageinfo: [{ thumburl: `https://upload.wikimedia.org/${encodeURIComponent(file)}`, width: 1200, height: 900, extmetadata: {} }] });
  const fetch = async (url) => {
    asked.push(url);
    const json = (query) => ({ ok: true, json: async () => ({ query }), headers: new Map() });
    if (/generator=images/.test(url)) return json({ pages: ['Water cycle.jpg', 'Glass of water.jpg', 'Clear running water.jpg', 'Sunset.jpg', 'Water phase diagram.svg'].map(image) });
    if (/api\.php/.test(url)) return json({ pages: [{ title: 'Water', extract: 'Water is clear.', fullurl: '', description: 'Chemical compound', categories: [], pageimage: 'H2O_2D_labelled.svg', thumbnail: { source: 'https://upload.wikimedia.org/h2o.png' } }] });
    return { ok: true, headers: new Map([['content-type', 'image/jpeg']]), arrayBuffer: async () => new ArrayBuffer(8) };
  };
  const { photo } = createLookup(fetch, { chosen: () => [] });
  assert.equal((await photo('water')).file, 'Glass of water.jpg');
  assert.equal((await photo('water', ['Glass of water.jpg'])).file, 'Clear running water.jpg');
  assert.deepEqual(await photo('water', ['Glass of water.jpg', 'Clear running water.jpg', 'Water cycle.jpg']), { unfit: true });
  assert.deepEqual(await createLookup(async (url) => (/upload/.test(url) ? { ok: false, status: 429 } : fetch(url)), { chosen: () => [] }).photo('water').catch(({ message }) => message), 'Lookup failed: 429');
  assert.ok(!asked.some((url) => /h2o\.png/.test(url)), 'the molecule is not even fetched');
});

test('a wrong photo is swapped by voice', () => {
  for (const [said, of] of [['Change the picture.'], ['Another picture of water, please.', 'water'], ["That's the wrong picture."], ['Change the water picture.', 'water'], ["That isn't a picture of water.", 'water']]) assert.deepEqual(readBoardTalk(said, { open: true, photos: true }), { do: 'swap', ...(of && { of }), ...(/wrong|isn't/.test(said) && { bad: true }) }, said);
  for (const said of ['Look at another picture in your book.', 'Draw a picture of water.', 'Look at the picture.', 'The next picture.', "It's a strange picture.", 'That is not a picture.', 'The picture looks weird.']) assert.notEqual(readBoardTalk(said, { open: true, photos: true })?.do, 'swap', said);
});
