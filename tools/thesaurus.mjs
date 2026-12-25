// Makes src/models/words.json.gz from WordNet. Usage: node tools/thesaurus.mjs <WordNet dict folder>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';

const folder = process.argv[2];
const lines = (name) => readFileSync(path.join(folder, name), 'latin1').split('\n').filter((line) => line && !line.startsWith('  '));
const PARTS = { n: 'noun', v: 'verb', a: 'adj', r: 'adv' };
const SENSES = 5;

const common = Object.create(null); // how often each word was seen when WordNet was made
for (const line of lines('index.sense')) {
  const [key, , , count] = line.split(' ');
  const word = key.split('%')[0];
  if (Number(count)) common[word] = (common[word] ?? 0) + Number(count);
}
const everything = {};
for (const [part, name] of Object.entries(PARTS)) {
  for (const line of lines(`data.${name}`)) {
    const [facts, meaning] = line.split(' | ');
    const f = facts.trim().split(' ');
    const count = parseInt(f[3], 16);
    const words = Array.from({ length: count }, (_, i) => f[4 + 2 * i].replace(/\(\w+\)$/, '').replaceAll('_', ' '));
    const links = [];
    for (let i = 5 + 2 * count, left = Number(f[4 + 2 * count]); left > 0; left--, i += 4) links.push([f[i], f[i + 1], f[i + 2], f[i + 3]]);
    everything[part + f[0]] = { words, links, meaning: meaning.trim().split(/;\s*"/)[0].replace(/^\([^)]*\)\s*/, '') };
  }
}
const words = Object.create(null), senses = {};
for (const [part, name] of Object.entries(PARTS)) {
  for (const line of lines(`index.${name}`)) {
    const f = line.trim().split(' ');
    const word = f[0].replaceAll('_', ' ');
    if (!/^[a-z][a-z' -]*$/.test(word) || word.split(' ').length > 2) continue;
    const ids = f.slice(-Number(f[2])).slice(0, SENSES).map((id) => part + id);
    (words[word] ??= []).push(...ids);
    for (const id of ids) {
      if (senses[id]) continue;
      const { words: same, links, meaning } = everything[id];
      const linked = (sign) => links.filter(([s]) => s === sign).flatMap(([, to, p, which]) => { const all = everything[(p === 's' ? 'a' : p) + to].words; return which === '0000' ? all : [all[parseInt(which.slice(2), 16) - 1]]; });
      const near = part === 'a' ? linked('&') : linked('@').slice(0, 3);
      senses[id] = [part, meaning, same, near.slice(0, 8), linked('!').slice(0, 3)];
    }
  }
}
const kept = Object.fromEntries(Object.entries(common).map(([word, count]) => [word.replaceAll('_', ' '), count]));
const packed = gzipSync(JSON.stringify({ words, senses, common: kept }), { level: 9 });
writeFileSync(path.join(import.meta.dirname, '../src/models/words.json.gz'), packed);
console.log(`${Object.keys(words).length} words, ${(packed.length / 1e6).toFixed(1)} MB`);
