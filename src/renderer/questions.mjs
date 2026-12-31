// Questions about a passage. The AI model writes them; only those that the passage answers are shown to a class.

import { alike, NOT, stem, wordsOf } from './ai-check.mjs';

const about = (words, others) => words.filter((word) => others.some((other) => alike(stem(word), stem(other)))).length;

const REASON = /\b(?:because|since|so|due|therefore|thus|reasons?|results?|cause[sd]?|makes|made|helps?|that\s+is\s+why)\b/i;

export const OPPOSITES = 'good bad|easier harder|easy hard|more less|more fewer|many few|better worse|strong weak|fast slow|faster slower|big small|bigger smaller|high low|hot cold|day night|safe dangerous|start stop|help hurt|always never|before after|old new|true false|rich poor|increase decrease|protect harm|love hate|like dislike|long short|clean dirty|careful careless|useful useless|healthy sick|possible impossible|win lose|remember forget|early late|large small|tall short|father mother|boy girl|boys girls|man woman|men women|brother sister|first last|most least|inside outside|wet dry|light dark|light heavy|young old|quiet loud|noisy quiet|empty full|open close|summer winter|near far|rise fall|warm cool|warm cold|top bottom|north south|east west|left right|buy sell|alive dead'.split('|').map((pair) => pair.split(' '));
const has = (text, word) => new RegExp(`\\b${word}\\b`, 'i').test(text);
/** "What keeps people awake during the day?" when the passage says "at night". */
export const isTurned = (question, sentence) => OPPOSITES.some((pair) => [pair, [...pair].reverse()].some(([one, other]) => has(question, one) && !has(sentence, one) && has(sentence, other) && !has(question, other)));

/** The sentence that the answer is in. */
export function bestSentence(question, answer, sentences) {
  const asked = wordsOf(question), said = wordsOf(answer);
  const scores = sentences.map((sentence) => { const words = wordsOf(sentence); return about(said, words) * 2 + about(asked, words) + (sentence.toLowerCase().includes(answer.toLowerCase()) ? 3 : 0); });
  return scores.indexOf(Math.max(...scores));
}

const BEFORE = /^(?:is|are|was|were|be|of|that|it|must|can|may|will|all|by)$/i, AFTER = /^(?:is|are|was|were|be|been|can|could|may|must|will|would|all|both|the|a|an|to|has|have|had),?$/i;
/** Leaves out the small words at both ends. "May" is a month, and "a can" and "a will" are things. */
function trimEnds(words) {
  const isThing = (i) => /^May\b/.test(words[i]) || (/^(?:can|will)\b/i.test(words[i]) && /^(?:an?|the|this|that|his|her|their|tin|trash|old|empty|\w+ing)$/i.test(words[i - 1] ?? ''));
  let from = 0, to = words.length;
  while (from < to - 1 && BEFORE.test(words[from]) && !isThing(from)) from += 1;
  while (to > from && AFTER.test(words[to - 1]) && !isThing(to - 1)) to -= 1;
  return words.slice(from, to);
}

const flat = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
/** "The Star was the largest boat" to "What was the largest boat?" is "The Star": what the question says already is left out. */
export function shortAnswer(question, answer) {
  const words = flat(answer).replace(/[.\s]+$/, '').split(' '), asked = wordsOf(question);
  if (words.length < 4 || /^why\b/i.test(question)) return words.join(' ');
  const isAsked = (word) => { const [own] = wordsOf(word); return own ? about([own], asked) > 0 : null; }; // null: a small word such as "the"
  const known = words.map(isAsked);
  const first = known.indexOf(true), last = known.lastIndexOf(true), fresh = known.indexOf(false), lastFresh = known.lastIndexOf(false);
  if (first < 0) return words.join(' ');
  let left = words;
  if (fresh < 0) return words.length - last > 3 ? words.slice(last + 1).join(' ') : words.join(' '); // "who we are" has only small words
  if (last < fresh) left = words.slice(last + 1); // "clothes show | who we are"
  else if (first > lastFresh && /^(?:what|who|which)\b/i.test(question)) left = words.slice(0, first); // "The Star | was the largest boat"
  const text = trimEnds(left).join(' ').replace(/^[\s,]+|[\s,]+$/g, '');
  // "On 5" of "on 5 May", "in early" of "in early May": something was lost.
  if (/(?:^|\s)(?:at|in|on|of|by|for|with|from|about|early|late|mid|the|a|an)$/i.test(text) || (/\d$/.test(text) && /\d\s+\p{Lu}/u.test(answer))) return words.join(' ');
  return wordsOf(text).length ? text : words.join(' ');
}
// What may follow a stretch of a sentence that is whole: "books or trips | instead", but not "personality and cost | too much".
const GOES_ON = /^\s*(?:$|[,.;:!?—–)”"]|(?:and|or|but|so|because|when|while|if|as|that|which|who|where|than|in|on|at|of|for|from|to|by|with|without|during|after|before|until|over|under|near|behind|between|into|about|like|instead|each|every|is|are|was|were|be|can|could|may|must|will|would|has|have|had|do|does|did|a\s+(?:day|week|year)|(?:this|last|next|all)\s+\w+)\b)/i;
/** False for words cut out of the middle of something: "personality and cost" in "limit personality and cost too much". */
export function isWhole(answer, sentence) {
  const at = sentence.toLowerCase().indexOf(answer.toLowerCase());
  return at < 0 || GOES_ON.test(sentence.slice(at + answer.length));
}

/** @param {{question: string, answer: string}[]} made @param {string[]} sentences @returns {{question, answer, sentence: number}[]} */
export function checkQuestions(made, sentences) {
  const all = wordsOf(sentences.join(' ')), seen = new Set(), kept = [];
  for (const one of Array.isArray(made) ? made : []) {
    const question = flat(one?.question), answer = shortAnswer(question, one?.answer);
    const said = wordsOf(answer), asked = wordsOf(question);
    if (!/^\p{Lu}.*\?$/u.test(question) || question.split(' ').length > 18 || !said.length || /[_{}<>[\]]/.test(question + answer)) continue;
    if (!/\b(?:who|whose|what|where|when|why|which|how)\b/i.test(question)) continue; // yes or no is not worth asking
    if (seen.has(question.toLowerCase())) continue;
    if (/\b(?:these|those|this|that)\s+(?!(?:passage|text|story|article|essay|writer)\b)\p{L}+/iu.test(question.replace(/\bthat\s+(?=(?:the|a|an|\p{Lu}))/gu, '')) && !/\bshows?\s+that\b/i.test(question)) continue; // "What are these stones called?": which ones?
    if (/^(?:what|who|which|where)\b.*\bnot\b/i.test(question) || /^what\s+(?!(?:is|are|was|were|do|does|did|can|could|has|have)\b)[^?]*\bmade\s+of\b|^what\s+(?:do|does|did|can|could|has|have)\b[^?]*\bmade\s+of\b/i.test(question)) continue; // "What is sleep not a waste of?"
    if (kept.some((old) => { const now = said, then = wordsOf(old.answer); return about(now, then) === now.length && about(then, now) === then.length; })) continue; // asks for the same again
    const known = about(said, all);
    if (said.some((word) => /\d/.test(word) && !all.includes(word)) || known < said.length * 0.7) continue; // it isn't in the passage
    const whole = /\b(?:mostly|mainly) about\b|\bmain idea\b/i.test(question);
    if (!whole && about(asked, all) < Math.min(1, asked.length)) continue;
    if (about(said, asked) === said.length) continue; // the question gives the answer away
    const sentence = bestSentence(question, answer, sentences);
    if (/^why\b/i.test(question) && !REASON.test(`${sentences[sentence]} ${answer}`) && !/^to\s+\p{L}/iu.test(answer)) continue; // the passage gives no reason
    if (/^why\b.*\bcall(?:ed)?\b/i.test(question) && !/\b(?:because|since|explains?)\b/i.test(sentences[sentence])) continue;
    if (!isWhole(answer, sentences[sentence]) || isTurned(question, sentences[sentence])) continue;
    if (!whole && /^(?:what|who|which|where|when)\b/i.test(question) && said.length > 1 && about(said, asked) >= said.length / 2) continue; // "What is the setting of many movies?" "Many western movies"
    const fresh = said.filter((word) => !about([word], asked)); // "Why did he laugh quietly?" "He laughed quietly."
    if (/^(?:why|how)\b/i.test(question) && !/^how\s+(?:many|much|old|long|far|often|big|tall)\b/i.test(question) && fresh.length < 2) continue;
    if (NOT.test(answer) && !NOT.test(sentences[sentence])) continue;
    seen.add(question.toLowerCase());
    kept.push({ question, answer: answer[0].toUpperCase() + answer.slice(1), sentence });
  }
  return kept;
}

/**
 * Questions with choices. A wrong choice that the passage may say too is left out, and with fewer than two the question is.
 * @param {{question: string, answer: string, wrong: string[]}[]} made @returns {{question, answer, wrong: string[], sentence: number}[]}
 */
export function checkChoices(made, sentences) {
  const list = Array.isArray(made) ? made : [];
  return checkQuestions(list, sentences).flatMap((kept) => {
    const { wrong } = list.find((one) => flat(one?.question) === kept.question) ?? {};
    const right = wordsOf(kept.answer), asked = wordsOf(kept.question), text = sentences[kept.sentence].toLowerCase(), used = [right], all = wordsOf(sentences.join(' '));
    if (about(right.slice(0, 1), asked)) return []; // "What do they help stop?" "Stop the spread"
    // "They must watch movies" beside "solve problems" shows which one is right.
    const noArticle = (one) => (kept.answer.includes(' ') ? one : one.replace(/^(?:an?|by)\s+/i, '')); // "a glue" beside "tape"
    const plain = (one) => (/^(?:they|it|he|she)\b/i.test(kept.answer) ? one : noArticle(one).replace(/^(?:they|it|he|she)(?:['’]\p{L}+)?\s+(?:(?:must|can|could|may|will|would|should|do|does|did|is|are|was|were)\s+)?/iu, ''));
    const good = (Array.isArray(wrong) ? wrong : []).map((one) => plain(flat(one).replace(/[.\s]+$/, ''))).filter((one) => {
      const words = wordsOf(one);
      if (!words.length || one.split(' ').length > 12 || /[_{}<>[\]]|\b(?:all|none|both|neither)\s+(?:of\b|(?:the\s+)?above)/i.test(one) || text.includes(one.toLowerCase())) return false;
      // Something else that the passage says may be a good answer too: "decide where to sleep".
      const own = words.filter((word) => !about([word], asked));
      if (!own.length || about(own, all) === own.length) return false;
      if (used.some((other) => about(words, other) === words.length || about(other, words) === other.length)) return false; // says the same, or part of it
      used.push(words);
      return true;
    }).slice(0, 3);
    return good.length < 2 ? [] : [{ ...kept, wrong: good.map((one) => one[0].toUpperCase() + one.slice(1)) }];
  });
}

/** Questions that ask for the students' own ideas. They fit every passage, so nothing can be wrong in them. */
export const OWN_IDEAS = ['What is the most important idea here? Say it in your own words.', 'Do you agree with the writer? Why, or why not?', 'What else would you like to ask the writer? Why?', 'What does this make you think of in your own life?'];
