import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

globalThis.window ??= { desktop: {} };
const require = createRequire(import.meta.url);
const { lookUpWord } = require('../src/thesaurus.js');
const { syllablesOf } = require('../src/syllables.js');
const { guessSyllables, meaningParts } = await import('../src/renderer/word-parts.mjs');
const { readBreak } = await import('../src/renderer/word-break.mjs');
const look = (list) => Promise.all(list.map((word) => lookUpWord([word])));

test('a wish to break up a word, and nothing like it', () => {
  for (const [said, word] of [['Break up photosynthesis.', 'photosynthesis'], ['Break the word volcano up.', 'volcano'], ["Okay, let's break down uncomfortable into syllables.", 'uncomfortable'], ['How do you say vegetable?', 'vegetable'], ['Sound out environment.', 'environment'], ['Say temperature slowly.', 'temperature'], ['Break up that word.', null]]) assert.deepEqual(readBreak(said), { word }, said);
  for (const said of ['Break it up.', 'How do we pronounce it?', 'Say it slowly.']) assert.deepEqual(readBreak(said), { word: null, loose: true }, said);
  for (const said of ['Cut down trees.', 'Cut up the fruit.', 'What are the parts of plants?', 'Break down the problem.', 'Break up into groups.', 'Break into pairs.', 'Split up the class.', 'Take a break.', 'Break up the paragraph.', 'The rocks break up slowly.', 'How do you say hello?', 'Say thank you.', 'Read slowly.']) assert.equal(readBreak(said), null, said);
});

test('syllables, the strong one, and how each sounds', async () => {
  const cut = async (word) => (await syllablesOf(word))?.parts.join('-');
  for (const [word, parts] of Object.entries({ photosynthesis: 'pho-to-syn-the-sis', uncomfortable: 'un-com-fort-a-ble', explosion: 'ex-plo-sion', messengers: 'mes-sen-gers', education: 'ed-u-ca-tion', changes: 'chang-es', opened: 'o-pened', jumped: 'jumped', disagree: 'dis-a-gree', number: 'num-ber', needless: 'need-less', missing: 'miss-ing', frightened: 'fright-ened', hour: 'hour', over: 'o-ver', stopped: 'stopped', table: 'ta-ble', weather: 'weath-er', children: 'chil-dren' })) assert.equal(await cut(word), parts);
  const { strong, sounds } = await syllablesOf('Photosynthesis');
  assert.equal(strong, 2);
  assert.equal(sounds.length, 5);
  for (const word of ['constructor', '__proto__', 'toString']) assert.ok((await syllablesOf(word)) === null || word === 'constructor');
  assert.equal(await syllablesOf('qwrtz'), null);
});

test('parts with a meaning, and none where it is not sure', async () => {
  const parts = async (word) => (await meaningParts(word, look))?.map(({ text }) => text).join('+') ?? null;
  for (const [word, said] of Object.entries({ photosynthesis: 'photo+synthesis', uncomfortable: 'un+comfort+able', unhappiness: 'un+happi+ness', carefully: 'care+ful+ly', dangerous: 'danger+ous', microscope: 'micro+scope', farmer: 'farm+er', invisible: 'in+visible', rewrite: 're+write' })) assert.equal(await parts(word), said);
  for (const word of ['uncle', 'uniform', 'repair', 'mission', 'station', 'number', 'corner', 'letter', 'evening', 'display', 'mineral', 'important', 'season', 'under', 'family', 'repeat', 'recent', 'resource', 'retire', 'curious', 'hideous', 'dentist', 'grateful', 'champion', 'compassion', 'pastor', 'ready', 'result']) assert.equal(await parts(word), null, word);
  assert.equal((await meaningParts('unlock', look))[0].means, 'the opposite action');
  for (const word of ['unhappiness', 'believable', 'exchanging']) assert.equal((await meaningParts(word, look)).map(({ text }) => text).join(''), word);
});

test('a guess for a word that is on no list', () => {
  for (const word of ['minari', 'tolomeo', 'braak', 'rhythm']) assert.equal(guessSyllables(word).join(''), word);
  for (const word of ['zumped', 'glakes']) assert.deepEqual(guessSyllables(word), [word]);
});
