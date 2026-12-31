// Meanings and synonyms: shows them, and finds the words in a passage that mean something.

import { contentWords, wordForms } from './language.mjs';

const { desktop } = window;
const AFTER_BE = /\b(?:is|are|was|were|be|been|am|stay(?:s|ed)?|remain(?:s|ed)?|become?s?|became|seem(?:s|ed)?|feels?|felt|looks?|looked|very|too|so|quite|really)\s+$/i;
/** Small words whose dictionary synonyms mislead: "inferior" is no help beside "less food". */
export const SMALL_WORDS = new Map(Object.entries({ less: 'not as much', more: 'a bigger amount', fewer: 'not as many', many: 'a lot of', much: 'a lot of', most: 'nearly all', few: 'not many', several: 'some', often: 'many times', always: 'every time', usually: 'most of the time', sometimes: 'now and then', never: 'not ever', also: 'too', however: 'but', although: 'even though', because: 'the reason is', while: 'at the same time', until: 'up to the time', enough: 'as much as needed', instead: 'in place of that', rather: 'more gladly', almost: 'nearly', only: 'just', quite: 'fairly', still: 'even now', yet: 'until now', both: 'the two', either: 'one of two', every: 'each', other: 'different', such: 'of this kind', very: 'really', already: 'before now', perhaps: 'maybe', therefore: 'so', moreover: 'also', thus: 'so' }));
let library = null;
/** The grammar library, loaded when first needed. */
export const grammar = () => (library ??= import('/node_modules/compromise/builds/three/compromise-three.mjs').then((module) => module.default));

/** Meanings of a word, the one that fits the sentence first. */
export async function define(word, sentence, meanings) {
  const nlp = await grammar();
  const senses = await desktop.words.look(wordForms(nlp, word));
  if (!senses.length || !sentence) return senses;
  const tags = nlp(sentence).json().flatMap(({ terms }) => terms).find((term) => term.normal === word.toLowerCase())?.tags ?? [];
  const tagged = ['Verb', 'Adjective', 'Adverb', 'Noun'].find((tag) => tags.includes(tag))?.toLowerCase();
  // After "stay" or "was", as in "stay damp", the grammar library often misses that the word is an adjective.
  const at = [...sentence.toLowerCase().matchAll(/\p{L}+(?:['’-]\p{L}+)*/gu)].find(([found]) => found === word.toLowerCase());
  const before = sentence.slice(0, at?.index ?? 0);
  const part = AFTER_BE.test(before) && senses.some((sense) => sense.part === 'adjective') && !/(?:ed|ing)$/i.test(word) ? 'adjective' : tagged;
  const fits = await meanings.alike(sentence, senses.map((sense) => `${sense.word}: ${sense.meaning}`));
  // Everyday meanings come first in the dictionary, so they get a head start.
  return senses.map((sense, i) => ({ ...sense, fit: fits[i] + (sense.part === part ? 0.5 : 0) - 0.03 * i })).sort((a, b) => b.fit - a.fit);
}

/** Words in a stretch of text that mean about the same as `meaning`, best first: {start, end, score, sure}. */
export async function findSynonyms(text, range, meaning, meanings) {
  const nlp = await grammar();
  const own = wordForms(nlp, meaning.replace(/^(?:to|being|a|an)\s+/i, ''));
  const words = contentWords(nlp, text, range).filter((word) => !word.forms.some((form) => own.includes(form)));
  if (!words.length) return [];
  const senses = await desktop.words.look(own);
  const same = new Set(senses.flatMap((sense) => sense.same)), near = new Set(senses.flatMap((sense) => sense.near));
  const defined = await desktop.words.lookAll(words.map((word) => word.forms));
  const close = await meanings.alike(meaning, words.map((word) => word.forms.at(-1)));
  const explained = await meanings.alike(meaning, words.map((word, i) => { const sense = defined[i].find((s) => s.part === word.part) ?? defined[i][0]; return sense ? sense.meaning : word.forms.at(-1); }));
  return words.map((word, i) => {
    const direct = word.forms.some((form) => same.has(form)) || defined[i].some((sense) => sense.part === word.part && sense.same.some((other) => own.includes(other.toLowerCase())));
    const linked = word.forms.some((form) => near.has(form)) || defined[i].some((sense) => sense.part === word.part && sense.near.some((other) => own.includes(other.toLowerCase())));
    return { start: word.start, end: word.end, sure: direct || linked, score: Math.max(close[i], explained[i]) + (direct ? 0.6 : linked ? 0.4 : 0) };
  }).filter(({ score }) => score >= 0.42).sort((a, b) => b.score - a.score);
}

/** Words that turn up rarely in ordinary writing, each once. */
export async function rareWords(text, range) {
  const words = contentWords(await grammar(), text, range);
  const counts = await desktop.words.common(words.map((word) => word.forms));
  const seen = new Set();
  return words.filter((word, i) => counts[i] !== null && counts[i] <= 3 && word.forms[0].length >= 5 && !seen.has(word.forms.at(-1)) && seen.add(word.forms.at(-1)));
}

/** The words that say most about what a stretch of text is about. */
export async function keyWords(text, range, meanings) {
  const words = contentWords(await grammar(), text, range).filter(({ part }) => part !== 'adverb');
  if (!words.length) return [];
  const fits = await meanings.alike(text.slice(range.start, range.end).replace(/\s+/g, ' ').slice(0, 1200), words.map((word) => word.forms.at(-1)));
  const seen = new Set();
  return words.map((word, i) => ({ ...word, fit: fits[i] + (word.part === 'noun' ? 0.05 : 0) })).sort((a, b) => b.fit - a.fit)
    .filter((word) => !seen.has(word.forms.at(-1)) && seen.add(word.forms.at(-1))).slice(0, Math.min(6, Math.ceil(words.length / 4))).sort((a, b) => a.start - b.start);
}
