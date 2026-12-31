import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amountsIn } from '../src/renderer/amounts.mjs';
import { picturesFor } from '../src/renderer/picture-for.mjs';

const amounts = (text) => amountsIn(text).map(({ start, end }) => text.slice(start, end)).join('|');
test('numbers that say how much stand out', () => {
  for (const [text, found] of [['Wait for 3 minutes', '3 minutes'], ['Sleep for 15 hours a day', '15 hours'], ['16 countries built it', '16'], ['1,000 people came', '1,000'], ['It costs $1500', '$1500'], ['70% of the earth is water', '70%'],
    ['Cook for 5-10 minutes', '5-10 minutes'], ['It is -5 degrees', '-5 degrees'], ['Takes three days', 'three days'], ['2.5 million people', '2.5 million'], ['1500 small birds', '1500']]) assert.equal(amounts(text), found, text);
});
test('years, dates, times and names are left alone', () => {
  for (const text of ['In 1492, Columbus sailed', 'World War 2 ended', 'Read page 5', '21 March', 'July 4', 'A 3D film', '79 AD', 'At 3:30 we eat', 'Add 1/2 cup', 'The 2nd step', 'Tense moments', 'In 2024 it rained']) assert.equal(amounts(text), '', text);
});
test('a picture shows what the words say, and none is there twice', () => {
  assert.deepEqual(picturesFor(['Ponds', 'Rivers'], ['Frogs']), ['🏞️', null]);
  for (const text of ['Many people died in the war', 'The company fired hundreds of its workers', 'Turkey joined the others in that year', 'The bat hits the ball very hard', 'Two brothers flew a hot air balloon', 'Millions of slaves worked in the fields']) assert.ok([null, '⚽', '👷'].includes(picturesFor([text])[0]), `${text} ${picturesFor([text])}`);
  assert.equal(picturesFor(['The butterfly lays an egg on a leaf'], ['The life of a butterfly'])[0], '🥚');
});
