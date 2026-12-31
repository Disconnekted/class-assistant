// Chooses the small picture beside some words on the board.
import { PICTURES } from './pictures.mjs';

const PLAIN = new Set('people person man woman day time water food place animal animals home house world fast slow person child children work big small eat drink go make good bad day night year air part young old warm hot cold new fresh'.split(' '));
// Nothing cheerful beside these.
const GRAVE = /\b(?:die[sd]?|dying|dead|death|kill\w*|murder\w*|war|wars|army|armies|battle\w*|camps|slave\w*|hunger|starv\w*|bomb\w*|attack\w*)\b/i;
// Words with more than one meaning. Alone they are what they say, but in a sentence nobody knows.
const TWO = new Set('fire fired fires turkey divide divides divided bat bats spring springs mouse bank banks ring rings carry carries table tables light lights match key keys star stars plant plants letter letters duck kite wave waves park orange train trains run runs back point points bow pen glass seal nail fly flies rock rocks watch store fall work works time cold hot play plays love change changes book books air power energy stand stands top right left check cross'.split(' '));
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
  const found = candidates(text), used = title && title !== text ? pictureFor(title) : null;
  return found.find((picture) => picture !== used) ?? (used ? null : found[0] ?? null);
}

const SHORT = 5, LONG = 12; // words
/**
 * Pictures for the boxes of one drawing, each different: the same picture twice tells nothing about what is different.
 * One picture can't show a whole long sentence, but it can show the thing the sentence is about if that is quite clear.
 * @param {(string | null)[]} texts null for a box that needs none @param {string[]} headings what has a picture already
 */
export function picturesFor(texts, headings = []) {
  const used = new Set(headings.map((heading) => heading && pictureFor(heading)).filter(Boolean));
  return texts.map((text) => {
    const size = text?.trim().split(/\s+/).length ?? 0;
    const picture = !size || size > LONG ? null : candidates(text, size > SHORT).find((one) => !used.has(one)) ?? null;
    if (picture) used.add(picture);
    return picture;
  });
}

/** Every picture that some words could have, best first. `sure`: only for words that mean one thing. */
function candidates(text, sure = false) {
  if (NOT.test(text) || GRAVE.test(text)) return []; // a cloud beside "no rain" would say the opposite
  // A sun beside "takes three days" means nothing.
  const words = text.toLowerCase().trim().replace(/\b(?:hot[- ]air balloons?|(?:tea|plastic|paper|sleeping) ?bags?)\b/g, ' ').replace(DOING, ' ').replace(/\b(?:(?:\d+|one|a|per|every|each)\s+day|days|times?|years?)\b/g, ' ').match(/[a-z]+/g) ?? [];
  const known = (word) => [word, word.replace(/ies$/, 'y'), word.replace(/es$/, ''), word.replace(/s$/, ''), word.replace(/ing$/, ''), word.replace(/ing$/, 'e'), word.replace(/(.)\1ing$/, '$1'), word.replace(/ed$/, ''), word.replace(/d$/, '')].map((form) => PICTURES[form]).find(Boolean);
  const pairs = words.slice(1).map((word, i) => PICTURES[`${words[i]} ${word}`]);
  const clear = [...pairs, ...words.filter((word) => word.length > 2 && !PLAIN.has(word) && !(sure && TWO.has(word))).map(known)].filter(Boolean);
  // A baby beside "young frog" would be wrong: the frog is what it is about, and the title has that already.
  return clear.length || sure ? clear : words.filter((word) => PLAIN.has(word)).map(known).filter(Boolean);
}
