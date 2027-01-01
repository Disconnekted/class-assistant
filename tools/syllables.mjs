// Makes src/syllables.json.gz: how the longer words of the app's dictionary fall into syllables.
// Usage: node tools/syllables.mjs <cmudict.dict> <hyph-en-us.pat.txt>
// How many syllables there are, and which one is strong, comes from the CMU Pronouncing Dictionary (BSD 2-clause), the places to cut from the American hyphenation patterns of TeX (free to use).
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const [dictionary, patternFile] = process.argv.slice(2);
const root = new URL('../', import.meta.url);
const { words, common } = JSON.parse(gunzipSync(readFileSync(new URL('src/models/words.json.gz', root))));

const patterns = new Map(readFileSync(patternFile, 'utf8').split('\n').filter((line) => line && !/^[%\\{}]/.test(line)).map((line) => {
  const letters = line.replace(/\d/g, ''), values = [];
  for (let i = 0, at = 0; i <= letters.length; i += 1) { const digit = /\d/.test(line[at] ?? ''); values.push(digit ? Number(line[at]) : 0); at += digit ? 2 : 1; }
  return [letters, values];
}));
/** How good a cut before each letter is, by the patterns of TeX: odd is good, even is bad. */
function valuesOf(word) {
  const text = `.${word}.`, best = Array(text.length + 1).fill(0);
  for (let from = 0; from < text.length; from += 1) for (let to = from + 1; to <= Math.min(text.length, from + 9); to += 1) {
    patterns.get(text.slice(from, to))?.forEach((value, i) => { best[from + i] = Math.max(best[from + i], value); });
  }
  return Array.from(word, (_, i) => best[i + 1]);
}

const NOT_BASE = new Set('numb mast bat lad mat sup lat hung mist moth ov us at'.split(' ')); // a "number" is not somebody who is numb
const VOWEL = /[aeiouy]/, TOGETHER = /^(?:[bcdfgkpt][lr]|s[cklmnptw]|ch|sh|th|ph|wh|gh|ck|ng|qu|str|spr|spl|scr|thr|shr|squ|gn|kn|wr|tch|dg)$/;
const isVowel = (word, i) => VOWEL.test(word[i]) && !(word[i] === 'u' && word[i - 1] === 'q') && !(word[i] === 'y' && i === 0);
/** Between two vowels, "o|to" and "syn|the" are the usual places. */
function habit(word, at, soft) {
  const before = word.slice(0, at), after = word.slice(at);
  const open = isVowel(word, at - 1), starts = isVowel(word, at);
  if (/[tsc]$/.test(before) && /^i(?:on|an|al|ous|ent|ence)/.test(after) && soft) return -20; // "na|tion|al"
  if (/[tscg]io$/.test(before) && /^n/.test(after) && soft) return -20;
  if ((/^ings?$/.test(after) || (after === 'ed' && /[td]$/.test(before))) && word[at - 1] !== word[at - 2]) return 6; // "min|ing", "want|ed"
  if (/[tscg]i$/.test(before) && /^(?:on|an|al|ous|ent|ence|a$)/.test(after) && soft) return -20;
  if (/^(?:er|ers|es)$/.test(after) && (after === 'es' ? /(?:[sxzcg]|ch|sh)$/.test(before) : Object.hasOwn(words, before) && !NOT_BASE.has(before)) && word[at - 1] !== word[at - 2]) return 9;
  if (before.length > 2 && after.length > 3 && Object.hasOwn(words, before) && Object.hasOwn(words, after) && (common[before] ?? 0) + (common[after] ?? 0) > 6) return 7; // "clean|er", "chang|es"
  if (/^(?:ly|ful|fully|less|ness|ments?)$/.test(after)) return 5;
  if (/^(?:ng|ck|dg|tch|gh)/.test(after) || (/w$/.test(before) && !open && /o$/.test(before.slice(0, -1)) && starts)) return /w$/.test(before) ? 2 : -12;
  if (/^(?:ui|ea|ee|ie|ei|oa|oo|ou|ow|ai|ay|au|aw|oi|oy|ue|ew|ey)$/.test(word.slice(at - 1, at + 1)) && starts && open) return -4;
  if (/^(?:[bcdfgkptz]l)e(?:s|d)?$/.test(after)) return 5; // "ta|ble"
  if (/^(?:th|ch|sh|ph|gh|ck|wh)$/.test(word.slice(at - 1, at + 1)) && open === false && !/^(?:hea|hou|hol)/.test(after)) return -14;
  if (TOGETHER.test(word.slice(at - 1, at + 1)) && !/^(?:s[cklmnptw])$/.test(word.slice(at - 1, at + 1))) return -2;
  if (starts) return open ? 0 : -3;
  const cluster = after.match(/^[^aeiouy]+/)?.[0] ?? '';
  if (cluster.length > 1 && !TOGETHER.test(cluster)) return -3;
  if (open) return cluster.length === 1 ? 2 : 1;
  return word[at - 1] === word[at] ? 3 : /[^aeiouy]$/.test(before) ? 2 : 0;
}
/** The word in exactly as many parts as it has syllables. Null if that can't be done well. */
function split(word, count, sounds) {
  const values = valuesOf(word);
  const eIsHeard = /^IY/.test(sounds.at(-1).at(-1)), soft = sounds.flat().some((one) => /^(?:SH|ZH|CH|JH)$/.test(one));
  /** A short strong vowel keeps the sound after it, "pred|a|tor"; a long one doesn't, "li|brary". */
  const open = (part, to) => {
    const vowel = sounds[part - 1].find((one) => /1|2/.test(one))?.slice(0, 2);
    if (!vowel) return 0;
    const ends = isVowel(word, to - 1);
    return /^(?:AE|EH|IH|AH|UH)$/.test(vowel) || (vowel === 'AA' && /o[^aeiouy]*$/.test(word.slice(0, to))) ? (ends ? -4 : 4) : /^(?:EY|IY|AY|OW|UW)$/.test(vowel) ? (ends ? 2.5 : -1) : 0;
  };
  const whole = (from, to) => {
    const part = word.slice(from, to);
    if (![...part].some((_, i) => isVowel(word, from + i))) return -Infinity;
    if (to === word.length && !eIsHeard && /^[^aeiouy]*(?:e|es)$/.test(part) && !/^[bcdfgkptz]les?$/.test(part) && !/[sxzcg]es$|(?:ch|sh)es$/.test(part) && !(part === 'es' && /(?:[sxzcg]|ch|sh)$/.test(word.slice(0, from)))) return -Infinity; // the "ne" of "gone"
    if (to === word.length && /^(?:ed)$/.test(part)) return -2;
    const groups = part.replace(/^y/, '').replace(/([^aeiouy])es?$/, '$1').match(/[aeiouy]+/g)?.length ?? 1;
    return (part.length === 1 ? -1.5 : 0) - Math.max(0, groups - 1) * 4;
  };
  let row = Array(word.length + 1).fill(null);
  row[0] = { score: 0, cuts: [] };
  for (let part = 1; part <= count; part += 1) {
    const next = Array(word.length + 1).fill(null);
    for (let to = part; to <= word.length; to += 1) for (let from = part - 1; from < to; from += 1) {
      if (!row[from] || (part < count) === (to === word.length)) continue;
      const value = to < word.length ? (values[to] % 2 ? 3 + values[to] : values[to] ? -values[to] : 0) + habit(word, to, soft) + open(part, to) : 0;
      const score = row[from].score + whole(from, to) + value;
      if (score > -Infinity && (!next[to] || score > next[to].score)) next[to] = { score, cuts: to < word.length ? [...row[from].cuts, to] : row[from].cuts };
    }
    row = next;
  }
  const { score, cuts } = row[word.length] ?? {};
  return cuts && score > -6 * count ? [0, ...cuts].map((from, i) => word.slice(from, cuts[i] ?? word.length)) : null;
}

const ONSETS = new Set('P|B|T|D|K|G|CH|JH|F|V|TH|DH|S|Z|SH|ZH|HH|M|N|L|R|W|Y|P L|P R|B L|B R|T R|T W|D R|D W|K L|K R|K W|G L|G R|G W|F L|F R|TH R|TH W|SH R|S P|S T|S K|S L|S M|S N|S W|S F|S P L|S P R|S T R|S K R|S K W|S K L|P Y|B Y|K Y|M Y|F Y|V Y|HH Y'.split('|'));
function soundsOf(phones) {
  const nuclei = phones.flatMap((one, i) => (/\d/.test(one) ? [i] : []));
  const starts = nuclei.map((at, i) => {
    if (!i) return 0;
    let from = at;
    while (from - 1 > nuclei[i - 1] && ONSETS.has(phones.slice(from - 1, at).join(' '))) from -= 1;
    // A short vowel keeps a sound: "SIN-thuh", "MED-ih".
    if (from === nuclei[i - 1] + 1 && at - from >= 1 && /^(?:AE|EH|IH|AH|UH)1/.test(phones[nuclei[i - 1]])) from += 1;
    return from;
  });
  return starts.map((from, i) => phones.slice(from, starts[i + 1] ?? phones.length));
}

// Words that the dictionary of meanings doesn't have.
const OTHER_WORDS = new Set('children although themselves himself herself yourself yourselves ourselves itself without because within against among between during another anything nothing something somebody everybody anybody whoever whatever whenever wherever whether neither either until toward towards behind beneath beside besides beyond despite underneath throughout women'.split(' '));

const made = {};
let left = 0;
// Of two ways to say a word the longer one: "choc-o-late" is what a class breaks up, not "choc-late".
const said = new Map();
for (const line of readFileSync(dictionary, 'utf8').split('\n')) {
  const [name, ...rest] = line.replace(/#.*$/, '').trim().split(' '), word = name.replace(/\(\d\)$/, '');
  const size = (phones) => phones?.filter((one) => /\d/.test(one)).length ?? 0;
  if (/^[a-z]{3,}$/.test(word) && size(rest) > size(said.get(word))) said.set(word, rest);
}
// Shorter words first: "opened" is cut like "open", and "disagree" like "agree".
const partsOf = (word) => made[word]?.split(' ')[0].split('-');
function fromBase(word, count) {
  const stem = word.slice(0, -2);
  if (count === 2 && word.endsWith('en') && stem.length > 3 && !/^(?:hast|fast|list|glist)$/.test(stem) && partsOf(stem)?.length === 1 && (common[stem] ?? 0) > 0) return [stem, 'en']; // "fright|en"
  if (!word.endsWith('ss'))   for (const [end, bases] of [['ed', [word.slice(0, -2), word.slice(0, -1)]], ['es', [word.slice(0, -1), word.slice(0, -2)]], ['s', [word.slice(0, -1)]]]) if (word.endsWith(end)) for (const base of bases) {
    const parts = base.length > 2 && partsOf(base);
    if (parts && parts.length === count && count > 1) return [...parts.slice(0, -1), parts.at(-1) + word.slice(base.length)];
  }
  for (const [start, own] of [['over', ['o', 'ver']], ['under', ['un', 'der']], ['dis', ['dis']], ['mis', ['mis']], ['un', ['un']]]) {
    const parts = word.startsWith(start) && word.length > start.length + 2 && !/^(?:miss|disast|discour|under$)/.test(word) && partsOf(word.slice(start.length));
    if (parts && parts.length + own.length === count) return [...own, ...parts];
  }
  return null;
}
for (const [word, rest] of [...said].sort((a, b) => a[0].length - b[0].length)) {
  const base = [word, word.replace(/s$/, ''), word.replace(/es$/, ''), word.replace(/ies$/, 'y'), word.replace(/ed$/, ''), word.replace(/d$/, ''), word.replace(/(.)\1(?:ed|ing)$/, '$1'), word.replace(/ing$/, ''), word.replace(/ing$/, 'e')];
  if (!OTHER_WORDS.has(word) && !base.some((form) => Object.hasOwn(words, form))) continue;
  if (/shit|fuck|cunt|bitch|^cocks?$|cocksuck|whore|nigg|faggot|bastard|penis|vagina|masturb|porn|slut|rapist/.test(word)) continue; // never on a screen in class
  const parts = /^(?:sc|fl|h|s)?ours?$|^(?:sc|s)oured$/.test(word) ? [rest] : soundsOf(rest); // "hour" is one
  if (parts.length < 2) { made[word] = `${word} 0`; continue; } // "jumped" has one, which is worth knowing too
  const letters = fromBase(word, parts.length) ?? split(word, parts.length, parts);
  if (!letters) { left += 1; continue; }
  const strong = parts.findIndex((one) => one.some((sound) => sound.endsWith('1')));
  made[word] = `${letters.join('-')} ${Math.max(0, strong)}`;
}
// Said shorter than they are written, or cut in a way that no teacher would.
Object.assign(made, {
  chocolate: 'choc-o-late 0', vegetable: 'veg-e-ta-ble 0', vegetables: 'veg-e-ta-bles 0', every: 'ev-er-y 0', everything: 'ev-ery-thing 0', everyone: 'ev-ery-one 0',
  temperature: 'tem-per-a-ture 0', temperatures: 'tem-per-a-tures 0', suitable: 'suit-a-ble 0', unsuitable: 'un-suit-a-ble 1', hero: 'he-ro 0', union: 'un-ion 0', atop: 'a-top 1',
  family: 'fam-i-ly 0', camera: 'cam-er-a 0', several: 'sev-er-al 0', average: 'av-er-age 0', business: 'busi-ness 0', favourite: 'fa-vour-ite 0', dictionary: 'dic-tion-ar-y 0',
});
const packed = gzipSync(JSON.stringify(made), { level: 9 });
writeFileSync(new URL('src/syllables.json.gz', root), packed);
console.log(`${Object.keys(made).length} words, ${left} left out, ${Math.round(packed.length / 1024)} KB`);
for (const word of 'photosynthesis uncomfortable temperature vegetable dictionary changes weather children lighthouse butterfly'.split(' ')) console.log(word, '→', made[word]);
