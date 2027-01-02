// What a warm-up is made of, and what the teacher says to it.

import { alike, NOT, stem, wordsOf } from './ai-check.mjs';
import { bestSentence, isTurned, OPPOSITES } from './questions.mjs';
import { only } from './activity-talk.mjs';
import { isManaging } from './talk.mjs';
import { NUMBER, toNumber } from './numbers.mjs';

const PIECE = '(?:(?:next|new|this|that|the|our|today[\'’]?s)\\s+)*(?:passage|text|story|article|essay|reading|page|topic)';
const FOR = `(?:\\s+(?:for|before|on|about|with)\\s+(?:${PIECE}|(?:we|they)\\s+(?:start\\s+)?read(?:ing)?|reading))?`;
const WARM = 'warm(?:ing)?[\\s-]?up';
// "Everyone, warm up your voices" is for the students, and "it will warm up later" is the weather.
const START = only(`(?:(?:start|do|open|begin|have|make|show|give\\s+(?:me|us|them))\\s+)?(?:(?:a|an|the|our|another|with\\s+(?:a|the))\\s+)?(?:(?:quick|short|little|reading)\\s+)?${WARM}(?:\\s+(?:activity|exercise|questions?))?${FOR}|warm\\s+(?:them|us|the\\s+(?:class|students|kids|children))\\s+up${FOR}|(?:start|begin)\\s+with\\s+(?:a|the)\\s+${WARM}|introduce\\s+(?:${PIECE}|it)(?:\\s+to\\s+(?:them|the\\s+(?:class|students)))?|get\\s+(?:them|us|everyone|the\\s+(?:class|students))\\s+ready\\s+(?:to\\s+read|for)(?:\\s+${PIECE})?`);
const IDEAS = only('(?:let[\'’]?s\\s+)?(?:look\\s+back\\s+at|go\\s+back\\s+to|show(?:\\s+(?:me|us|them))?(?:\\s+again)?|bring\\s+back|see)\\s+(?:our|the)\\s+(?:(?:first|warm[\\s-]?up)\\s+)?ideas(?:\\s+(?:from\\s+(?:before|the\\s+warm[\\s-]?up)|again))?');
const GUESSES = only('(?:check|look\\s+back\\s+at|go\\s+back\\s+to|see|show(?:\\s+(?:me|us|them))?)\\s+(?:our|the|their)\\s+(?:guesses|predictions)|were\\s+our\\s+(?:guesses|predictions)\\s+right|(?:see\\s+)?(?:if|whether)\\s+our\\s+(?:guesses|predictions)\\s+(?:were|are)\\s+right');
// Said after every exercise too, so this only counts when the class has just read what it guessed about.
const RIGHT = only('were\\s+we\\s+right|(?:see\\s+)?(?:if|whether)\\s+we\\s+(?:were|are)\\s+right');

/** @returns {'start' | 'ideas' | 'guesses' | 'right' | null} */
export const readWarmUp = (text) => (GUESSES.test(text) ? 'guesses' : RIGHT.test(text) ? 'right' : IDEAS.test(text) ? 'ideas' : START.test(text) && !/^\W*(?:another\s+)?(?:it|that)\b/i.test(text) ? 'start' : null);

const READ = only(`(?:now\\s+)?(?:(?:(?:we|they)\\s+(?:can|will|are\\s+(?:ready|going)\\s+to)|you\\s+can|start|begin|time\\s+to|ready\\s+to)\\s+)?read(?:ing)?(?:\\s+(?:${PIECE}|it))?(?:\\s+(?:together|now))?|(?:close|stop|end|finish|leave|skip|quit)\\s+(?:the\\s+|this\\s+)?${WARM}|(?:back\\s+to|show(?:\\s+(?:me|us|them))?|open|go\\s+to)\\s+(?:the\\s+)?(?:passage|text|page|story)|that[\'’]?s\\s+(?:enough|the\\s+end\\s+of)\\s+(?:the\\s+)?warm(?:ing)?[\\s-]?up`);
// "Read it" and "Can you read?" are said to a student, about a word on the screen.
const SURELY = /\b(?:now|start|begin|time|ready|let['’]?s|passage|text|story|article|essay|reading|page|warm|warming|warmup)\b/i;
// The heading of a step, read aloud, and other questions to the class.
const ASKS = /^\W*(?:(?:okay|ok|so|now|and|well|everyone|everybody|class)[\s,]+)*(?:what\s+(?:do|did|might|could)\s+(?:you|we|they)\s+(?:all\s+)?(?:think|know|guess)\b|what\s+(?:do|might|could)\s+(?:(?:all|the|these|those|new|three)\s+)*words?\s+mean\b)/i;
const NEXT = only('(?:go\\s+(?:on\\s+)?(?:to\\s+)?)?(?:the\\s+)?next(?:\\s+(?:one|step|part|thing|slide|word))?|(?:go|move|carry)\\s+on|continue');
const SKIP = only('skip(?:\\s+(?:this|it|that|the\\s+(?:words?|vocabulary|questions?|guess(?:es|ing)?)))?(?:\\s+(?:step|part|one))?');
const BACK = only('(?:go\\s+)?back(?:\\s+(?:one|a)(?:\\s+step)?)?|(?:go\\s+(?:back\\s+)?to\\s+|show\\s+)?(?:the\\s+)?(?:previous|last)(?:\\s+(?:one|step|part))');
const SHOW = only('show(?:\\s+(?:me|us|them))|(?:show|reveal|check|see)(?:\\s+(?:me|us|them|everyone))?\\s+(?:it|the\\s+)?(?:(?:right|correct|next|first|second|third)\\s+)?(?:answers?|meanings?|type|kind)?|what\\s+does\\s+(?:it|that|this(?:\\s+(?:word|one))?)\\s+mean|what\\s+kind\\s+of\\s+text\\s+is\\s+(?:it|this)');
const ALL = only('(?:show|reveal|see)(?:\\s+(?:me|us|them))?\\s+(?:all|everything)(?:\\s+(?:of\\s+)?(?:the|their|them))?(?:\\s+(?:meanings?|words?|answers?))?|(?:(?:show|see|so|sure|are|or|also|our|share|with)\\s+)?all\\s+(?:of\\s+)?(?:the\\s+|their\\s+|are\\s+)?meanings?|(?:show|see|so|sure|are|our|share)\\s+(?:the\\s+|their\\s+)?meanings');
const OTHER = only('(?:(?:ask|give|show|try|use)\\s+(?:(?:me|us|them)\\s+)?)?(?:another|a\\s+different|a\\s+new|the\\s+other)\\s+(?:question|one)');
const TAKE = only('undo(?:\\s+(?:that|it))?|(?:delete|remove|take\\s+(?:away|off)|erase)\\s+(?:that|it|the\\s+last\\s+(?:one|idea))|(?:not|no,?\\s+not)\\s+that(?:\\s+one)?');
const VOTE = new RegExp(`^\\W*(?:(?:okay|ok|so|and|for)[\\s,]+)*(?:(?:number|sentence|guess)\\s+)?(?<number>${NUMBER})[\\s,:]+(?:(?:is|we|they|you|most(?:\\s+of\\s+(?:you|us))?|say|says|think|guess|said|it[\'’]?s|the\\s+class)[\\s,]+)*(?<vote>yes|no|true|false|right|wrong)\\W*$`, 'i');

/** What is said while the warm-up is open. @returns {{do: 'asks' | 'all' | 'read' | 'next' | 'skip' | 'back' | 'show' | 'other' | 'take'} | {do: 'vote', number: number, yes: boolean} | null} */
export function readWarmTalk(text) {
  if (ASKS.test(text)) return { do: 'asks' };
  for (const [name, pattern] of Object.entries({ all: ALL, read: READ, next: NEXT, skip: SKIP, other: OTHER, show: SHOW, back: BACK, take: TAKE })) if (pattern.test(text) && (name !== 'read' || SURELY.test(text))) return { do: name };
  const { number, vote } = text.match(VOTE)?.groups ?? {};
  return vote ? { do: 'vote', number: toNumber(number), yes: /^(?:yes|true|right)$/i.test(vote) } : null;
}

/** How an answer to the first question may begin. */
export function openerStarter(question) {
  if (/^have\s+you\s+ever\b/i.test(question)) return 'Yes, once I … / No, but I …';
  if (/^how\s+do\s+you\s+feel\b/i.test(question)) return 'I feel … because …';
  if (/^when\s+do\s+you\b/i.test(question)) return 'I … when …';
  if (/^(?:do|did|can|would|are)\s+you\b/i.test(question)) return 'Yes, I … / No, I …';
  if (/^what\s+do\s+you\s+know\b/i.test(question)) return 'I know that … / I have seen …';
  if (/^(?:what|which|who)\s+was\b/i.test(question)) return 'It was … I liked it because …';
  if (/^(?:what|which|who)\b.*\bfavou?rite\b/i.test(question)) return 'My favorite … is … because …';
  return 'I think … because …';
}

const clean = (text) => String(text ?? '').replace(/\s+/g, ' ').trim();
/** The first questions of the AI model that can be shown to a class: about the students, and nothing of what the passage tells. */
export function checkOpeners(asks, { title, about, text }) {
  const named = wordsOf(`${title} ${about}`), told = wordsOf(text), seen = new Set();
  return (Array.isArray(asks) ? asks : []).map(clean).filter((ask) => {
    if (!/^(?:Have|When|What|How|Do|Did|Would|Where|Can)\b.*\?$/.test(ask) || !/\byou(?:r)?\b/i.test(ask) || ask.split(' ').length > 16 || /[_{}<>[\]]/.test(ask) || seen.has(ask.toLowerCase())) return false;
    if (/\b(?:passage|text|story|writer|author)\b/i.test(ask)) return false; // nobody has read it yet
    seen.add(ask.toLowerCase());
    // Three words that only the passage has would tell the class what is coming.
    const own = wordsOf(ask).filter((word) => !named.some((one) => alike(stem(one), stem(word))));
    return own.filter((word) => word.length > 5 && told.includes(word)).length < 3;
  });
}

const share = (words, others) => (words.length ? words.filter((word) => others.some((other) => alike(stem(word), stem(other)))).length / words.length : 0);
// "Bad habits make it harder" says the same as "good habits make it easier": two opposites undo each other.
const flips = (right, wrong) => OPPOSITES.filter(([a, b]) => { const has = (text, word) => new RegExp(`\\b${word}(?:s|ing|ed)?\\b`, 'i').test(text); return (has(right, a) && has(wrong, b) && !has(right, b)) || (has(right, b) && has(wrong, a) && !has(right, a)); }).length + (NOT.test(right.replace(/\bnever\b/i, '')) !== NOT.test(wrong.replace(/\bnever\b/i, '')) ? 1 : 0);
const AGAINST = /^(?:stop|prevent|forget|destroy|slow|hurt|harm|ignor|distrust|weak|few)/i;
const MORE = /\b(?:always|never|only|all|every|nobody|everybody)\b/i;
/**
 * Pairs of a sentence that the passage says and one that it does not. A pair that isn't sure is left out.
 * @param {{right: string, wrong: string}[]} pairs @param {string[]} sentences
 * @param {Map<string, {same: Set<string>, opposite: Set<string>}>} [known] what the dictionary says about the words of the pairs
 * @returns {{right: string, wrong: string, sentence: number, source: string}[]}
 */
export function checkPairs(pairs, sentences, known = new Map()) {
  const said = (kind, a, b) => [[a, b], [b, a]].some(([one, other]) => { const list = known.get(one)?.[kind]; return list && [other, stem(other)].some((form) => list.has(form)); });
  const all = wordsOf(sentences.join(' ')), used = new Set();
  return (Array.isArray(pairs) ? pairs : []).flatMap((pair) => {
    const right = clean(pair?.right).replace(/[.\s]+$/, ''), wrong = clean(pair?.wrong).replace(/[.\s]+$/, '');
    const own = wordsOf(right), other = wordsOf(wrong);
    if (own.length < 2 || other.length < 2 || [right, wrong].some((one) => one.split(' ').length > 14 || /[?_{}<>[\]]/.test(one) || /^(?:it|they|he|she|this|these|that|those)\b/i.test(one))) return [];
    if (share(own, all) < 0.6) return [];
    const sentence = bestSentence(right, right, sentences), source = wordsOf(sentences[sentence]);
    if (share(own, source) < 0.34 || NOT.test(right) !== NOT.test(sentences[sentence]) || isTurned(right, sentences[sentence])) return [];
    // "The mother keeps the egg warm", when the passage says that the father does.
    if (own.some((word) => !share([word], source) && source.some((one) => said('opposite', word, one)))) return [];
    // The wrong one is about the same thing, and says something else. "A is stronger than B" can also be turned round.
    const swapped = / than /i.test(right) && / than /i.test(wrong) && [...own].sort().join() === [...other].sort().join() && own.join() !== other.join();
    const flipped = NOT.test(right) !== NOT.test(wrong), changed = other.filter((word) => !own.some((one) => alike(stem(one), stem(word))));
    if (flips(right, wrong) > 1 || share(other, own) < 0.3 || !(flipped || changed.length || swapped)) return [];
    if (!flipped && !swapped && !changed.some((word) => !share([word], source))) return [];
    // "Big hives" for "large hives", or "plants" for "flowers", is true as well.
    if (!flipped && !swapped && !changed.some((word) => own.some((one) => said('opposite', word, one))) && changed.some((word) => [...own, ...source].some((one) => said('same', word, one)))) return [];
    // Some sentence of the passage may say it after all: "Some people argue that uniforms stop bullying."
    const against = changed.some((word) => AGAINST.test(word) && !share([word], source));
    if (!against && !swapped && sentences.some((one) => share(other, wordsOf(one)) > 0.8 && (NOT.test(one) === NOT.test(wrong) || /\b(?:argue|say|think|believe|claim)s?\b/i.test(one)))) return [];
    if (used.has(sentence)) return []; // each about another part
    used.add(sentence);
    return [{ right: `${right[0].toUpperCase()}${right.slice(1)}.`, wrong: `${wrong[0].toUpperCase()}${wrong.slice(1)}.`, sentence, source: clean(sentences[sentence]), loud: MORE.test(wrong) }];
  });
}

/** Which sentence of each pair the class sees. At least one of each kind, or everybody learns to say yes. */
export function guessesFrom(pairs, random = Math.random) {
  if (!pairs.length) return [];
  // "Never" and "all" sound wrong, so from those pairs the class gets the other sentence.
  let list = pairs.map((pair) => ({ ...pair, yes: pair.loud || random() < 0.5 }));
  if (list.length > 1 && list.every(({ yes }) => yes)) { const quiet = list.findIndex(({ loud }) => !loud); const at = quiet < 0 ? 0 : quiet; list = list.map((one, i) => (i === at ? { ...one, yes: false } : one)); }
  if (list.length > 1 && list.every(({ yes }) => !yes)) { const at = Math.floor(random() * list.length); list = list.map((one, i) => (i === at ? { ...one, yes: true } : one)); }
  return list.map(({ right, wrong, sentence, source, yes }) => ({ says: yes ? right : wrong, yes, right, sentence, source, vote: null }));
}

const PRAISE = /^(?:(?:(?:good|nice|great|excellent|amazing|wonderful|perfect)\s+(?:idea|job|one|answer|work|try|thinking)|okay|ok|oh|ah|good|great|yes|yeah|yep|right|nice|excellent|very\s+good|well\s+done|perfect|wow|and|so|also|then|maybe|or|um+|uh+|alright|all\s+right|exactly|cool|fantastic|wonderful|interesting|that['’]?s\s+(?:right|good|great|true))[\s,.!]+)+/i;
const SUBJECT = '(?:i|we|you|he|she|they|somebody|someone|everybody|\\p{Lu}\\p{Ll}+)';
// What comes before the thing itself: "She said a comic book", "There is a lamp", "You would buy candy", "What about shoes?"
const LEAD = new RegExp(`^(?:${SUBJECT}\\s+(?:all\\s+|also\\s+|just\\s+|really\\s+)?(?:(?:can|could|would|will|did|might|heard?)\\s+)?(?:sa(?:y|ys|id|w)|sees?|heard|likes?|loves?|has|have|had|wants?|wanted|needs?|lost|buy|buys|bought|chose|chooses?|picks?|picked|think(?:s)?\\s+of|thought\\s+of)(?:\\s+that)?\\s+|there(?:\\s+(?:is|are|was|were)|['’]s)\\s+|(?:what|how)\\s+about\\s+|(?:it|this|that)(?:\\s+(?:is|was|could\\s+be|might\\s+be)|['’]s)\\s+(?=an?\\s)|(?:another\\s+(?:one|idea)\\s+is|like|such\\s+as|for\\s+example)\\s+)`, 'iu');
const TAIL = /[\s,]+(?:is\s+(?:also\s+)?(?:an?\s+)?(?:very\s+|really\s+)?(?:good|nice|great|interesting|cool|fun|funny)(?:\s+(?:one|idea|answer|example))?|too|as\s+well|nice|good|great|okay|right|yes|yeah)$/i;
const ABOUT_CLASS = /\b(?:minutes?|seconds?|turn|questions?|answers?|points?|page|homework|everyone|everybody|class|partners?|volunteers?|groups?|bathroom|toilet|tired|sleepy|down|away|please|quiet|your|hands?|idea|ideas|problem|number|time|look|listen|read|write|sit|stop|open|close|tell|talk|think|know|next|wait|ready|finished|done|you|i|we|me|us|what|who|why|when|where|how|which|is|are|was|were|do|does|did|can|not|don['’]?t|let['’]?s|it|this|that|these|those)\b/i;
const TALK = /^(?:(?:come|go|hurry|raise|stand|hands?|put|take|keep|try|ask|anyone|anybody|somebody|someone|no|not|in|on|at|from|to|with|almost|guys|louder|slower|faster|slowly|again|more|speak|excellent|amazing|morning|afternoon|hello|hi|bye|he|she|they|him|them|one|two|three|careful|calm|shh+|hmm+|hey|sorry|of\s+course|really|sure|true|false|correct|wrong|silence|both|nobody|nothing|everything|something|anything)\b|(?:\w+\s+)?(?:work|try|thinking|guys|boys|girls|more)$)/i;
const COLOURS = /\b(red|blue|green|yellow|black|white|pink|brown|orange|purple|grey|gray|gold|silver)\s+and\s+(?=(?:red|blue|green|yellow|black|white|pink|brown|orange|purple|grey|gray|gold|silver)\b)/gi;
/** What students named, when the teacher repeats it: "Comic book. Yes, and a lamp, good." Null if something in it is about anything else. */
export function readNamed(text) {
  if (isManaging(text)) return null;
  const found = [];
  for (const sentence of text.replace(/\bMr\.|\bMrs\./g, '').split(/(?<=[.!?])\s+/)) {
    const whole = sentence.trim().replace(/^["“'‘]+|["”'’.,!?\s]+$/g, ''), bare = `${whole} `.replace(PRAISE, '').trim();
    if (!bare || /^(?:what|who)\s+else$|^anything\s+else$|^(?:good|great|nice|very\s+good|yes|yeah|okay|ok|right|excellent|perfect|interesting|maybe|so|well\s+done|(?:good|nice|great)\s+(?:idea|job|one|answer)|thank\s+you|thanks)$/i.test(bare)) continue; // only praise
    // "Good, Minsu." A capital letter after praise is a name.
    if (bare !== whole && /^\p{Lu}\p{Ll}+$/u.test(bare) && /,\s*\p{Lu}/u.test(whole)) continue;
    if (/^\p{L}+\?\s*$/u.test(sentence.trim())) return null; // "Jimin?"
    const led = bare.replace(LEAD, ''), named = led.replace(TAIL, '').trim();
    if (/\?\s*$/.test(sentence) && !/^(?:what|how)\s+about\s/i.test(bare) && led === bare && bare.split(/\s+/).length > 2) return null;
    const items = named.replace(COLOURS, '$1 & ').split(/\s*,\s*(?:and\s+|or\s+)?|\s+(?:and|or)\s+(?:also\s+)?/i).map((one) => one.replace(/^(?:and|or|the|an?|some|also|maybe|his|her|their|my|old)\s+(?=\S)/i, '').replace(' & ', ' and ').trim()).filter(Boolean);
    if (!items.length || TALK.test(named) || /^(?:good|excellent|great)\s+(?:work|morning|afternoon|try|thinking)/i.test(whole) || items.some((one) => one.replace(/ and /, ' ').split(/\s+/).length > 3 + / and /.test(one) || ABOUT_CLASS.test(one) || !/^[\p{L}\d][\p{L}\d'’ -]*$/u.test(one))) return null;
    found.push(...items);
  }
  return found.length && found.length < 9 ? found : null;
}
