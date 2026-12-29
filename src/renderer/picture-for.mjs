// Chooses the small picture beside some words on the board.
import { PICTURES } from './pictures.mjs';

const PLAIN = new Set('people person man woman day time water food place animal animals home house world fast slow person child children work big small eat drink go make good bad day night year air part young old warm new fresh'.split(' '));
const NOT = /\b(?:no|not|never|without|nothing|none|cannot|\w+n['’]t)\b/i;

// "Rain falls", "plants store water" and "watch the video" are something you do, not autumn, a shop or a clock.
const DOING = new RegExp([
  "\\bfall(?:s|ing|en)\\b|\\bfall\\s+(?:down|off|over|out|asleep|into|onto|from|to|on|of|apart|behind)\\b",
  "(?<=[a-z]\\W+)(?<!\\b(?:in|by|this|that|last|next|every|each|early|late|during|since|until|before|after|the|and|or)\\s+)\\bfall\\b(?!\\s+season)|\\b(?:and|or)\\s+fall$",
  "\\b(?:stored|storing|watched|watching)\\b|^\\W*(?:store|watch)\\s+[a-z]+",
  "(?<=\\b(?:(?!(?:his|this|its|dress|sports)\\b)[a-z]{3,}s|people|children|they|we|you|i|to|can|will|must|may|might|could|should|who|and)\\s+)(?:store|watch)\\b",
  "(?<=[a-z]\\s+)(?<!\\b(?:a|an|the|my|our|your|his|her|their|these|those|some|many|big|small|new)\\s+)(?:stores|watches)\\b",
].join('|'), 'g');

/** A small picture for some words: the first word that has one and that is not already in the title. */
export function pictureFor(text, title = '') {
  if (NOT.test(text)) return null; // a cloud beside "no rain" would say the opposite
  // A sun beside "takes three days" means nothing.
  const words = text.toLowerCase().trim().replace(DOING, ' ').replace(/\b(?:(?:\d+|one|a|per|every|each)\s+day|days|times?|years?)\b/g, ' ').match(/[a-z]+/g) ?? [];
  const known = (word) => [word, word.replace(/ies$/, 'y'), word.replace(/es$/, ''), word.replace(/s$/, ''), word.replace(/ing$/, ''), word.replace(/ing$/, 'e'), word.replace(/(.)\1ing$/, '$1'), word.replace(/ed$/, ''), word.replace(/d$/, '')].map((form) => PICTURES[form]).find(Boolean);
  const used = title && title !== text ? pictureFor(title) : null;
  const pairs = words.slice(1).map((word, i) => PICTURES[`${words[i]} ${word}`]);
  const clear = [...pairs, ...words.filter((word) => word.length > 2 && !PLAIN.has(word)).map(known)].filter(Boolean);
  // A baby beside "young frog" would be wrong: the frog is what it is about, and the title has that already.
  const found = clear.length ? clear : words.filter((word) => PLAIN.has(word)).map(known).filter(Boolean);
  return found.find((picture) => picture !== used) ?? (used ? null : found[0] ?? null);
}
