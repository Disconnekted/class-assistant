// Turns what the teacher said, typed or spoken, into things the app can do.
// The same words can be read in more than one way ("...in green" may be a colour or part of the
// sentence), so marking instructions carry every reading and the search picks the one in the PDF.

import { isPlan } from './talk.mjs';
import { readLayout } from './layout.mjs';
import { readGrammar, readIdeas, readWordRequest, readWordTalk } from './language.mjs';
import { NUMBER, ORDINAL, ORDINALS, toNumber } from './numbers.mjs';
import { readAnswerWish, readParts } from './passage-parts.mjs';
import { readPosition, splitPosition } from './positions.mjs';
import { readTask } from './tasks.mjs';

export const COLORS = {
  yellow: '#ffe14d', green: '#8ee68a', blue: '#8fcbff', pink: '#ff9fd0', orange: '#ffbe6b', purple: '#cdadff', red: '#ff8f8f',
};

const COLOR_NAMES = Object.keys(COLORS).join('|');
export { toNumber };

// ---------- Which words are instructions ----------

// "Question 3", "number three b", "question 4 (a)"
const QUESTION = `(?:question|number|q)\\.?\\s*(?<n>${NUMBER.replace('\\d+', '\\d+(?=[a-h]?\\b)').replace(/\\b$/, '')})(?:\\s?\\(?(?<part>[a-h])\\)?(?=[\\s.,:]*$|[.,:]|\\s+(?:is|the answer|write|put)\\b))?`;
const WRITE = '(?:write(?:\\s+down)?|put(?:\\s+down)?|fill\\s+in|type(?:\\s+in)?|enter)';

const NOT_A_NOUN = "(?<!\\b(?:the|a|an|my|your|this|that|our|main|biggest)\\s)";
const LET = '^\\W*(?:(?:okay|ok|so|and|now|then|well|alright|right|please|everyone|everybody|class|can\\s+(?:you|we)|let[\'’]?s|let\\s+(?:me|us)|i\\s+want\\s+(?:you|us)\\s+to)[\\s,.]+)*';
const VERBS = [
  { action: 'unfocus', pattern: new RegExp(`${LET}(?:(?:stop|turn\\s+off|switch\\s+off|end|remove|close)\\s+(?:the\\s+)?(?:spot\\s?light|focus(?:ing)?|dimming)|un-?\\s?(?:dim|focus)(?:\\s+(?:it|that|this|everything|the\\s+page))?|(?:shows?|brighten)\\s+(?:(?:me|us)\\s+)?(?:everything|it\\s+all|all\\s+of\\s+it)|(?:the\\s+)?(?:whole|full|entire)\\s+page|(?:turn|switch|put)\\s+(?:the\\s+lights?\\s+(?:back\\s+)?on|on\\s+the\\s+lights?)|(?:spot\\s?light|focus)\\s+off|(?:shows?|see|brighten|light\\s+up)\\s+(?:(?:me|us)\\s+)?the\\s+(?:whole|full|entire)\\s+page)(?:\\s+(?:again|please|now))*\\W*$`, 'gi') },
  { action: 'spotlight', pattern: new RegExp(`${LET}(?:focus(?:ing)?(?:\\s+in)?\\s+(?:on|at)|spot\\s?light(?:\\s+on)?|(?:put|shine|turn|show)\\s+(?:a|the)\\s+(?:spot\\s?)?light\\s+on|(?:dim|darken|hide|cover)\\s+(?:everything|all|the\\s+(?:rest|page))\\s+(?:except|but|apart\\s+from|besides)(?:\\s+for)?)\\s+(?=\\S)`, 'gi') },
  { action: 'recolor', pattern: new RegExp(`\\b(?:make|turn|change|colou?r|do|highlight)\\s+(?:it|that|this|them|those|(?:the|that|my)\\s+(?:last\\s+)?(?:one|highlight|underline|mark|note))\\s+(?:to\\s+|into\\s+|in\\s+)?(?:be\\s+)?(?<color>${COLOR_NAMES})\\b(?!\\s+\\w+\\s+\\w)`, 'gi') },
  // "Actually, underline it instead", "number the paragraphs"
  { action: 'restyle', pattern: /^\W*(?:(?:okay|ok|so|and|now|then|please|actually|no|sorry|wait|oh|can\s+you|let['’]?s)[\s,.]+)*(?<style>highlight|underline|circle)\s+(?:it|that|this|them|those)(?:\s+(?:in|with)\s+(?<dye>[a-z]+))?\s+instead(?:\s+(?:in|with)\s+(?<dye2>[a-z]+))?(?:[\s,]+please)?\W*$/gi },
  { action: 'gist', pattern: new RegExp(`${LET}(?<do>summari[sz]e|sum\\s+up|(?:write|give|show|make|add|put)\\s+(?:(?:me|us|them)\\s+)?(?:the\\s+|a\\s+|an\\s+)?(?:short\\s+|quick\\s+)?(?:main\\s+ideas?|summary|summaries)\\s+(?:of|for|(?<by>next\\s+to|beside|by|above|over|to)))\\s+(?<of>(?:the\\s+)?paragraph\\s+${NUMBER}|(?:the\\s+)?${ORDINAL}\\s+(?:body\\s+)?paragraph|(?:this|that|the)\\s+paragraph|(?:each|every|all)\\s+(?:of\\s+)?(?:the\\s+)?paragraphs?|(?:the|these)\\s+paragraphs)(?:\\s+(?:for\\s+(?:me|us|them)|on\\s+this\\s+page|in\\s+the\\s+margin|here|please))*\\W*$`, 'gi') },
  { action: 'gist', pattern: new RegExp(`${LET}(?:write|put|add)\\s+(?:the\\s+)?main\\s+(?:ideas?)\\s+(?<by>in\\s+the\\s+margins?)[\\s,.]*(?:please)?\\W*$`, 'gi') },
  { action: 'gist', bare: true, pattern: new RegExp(`${LET}(?:write|put|add)\\s+(?:the\\s+)?main\\s+(?<by>ideas?)(?:\\s+(?:here|on\\s+(?:the|this)\\s+page|please|now))*\\W*$`, 'gi') },
  { action: 'number', pattern: new RegExp(`${LET}number\\s+(?:all\\s+)?(?:the\\s+|each\\s+|every\\s+)?(?:(?:body\\s+)?paragraphs?|(?:printed\\s+)?(?<lines>lines?))(?:\\s+(?:for\\s+(?:me|us|them)|on\\s+(?:this|the)\\s+page|(?:in|of)\\s+(?:the|this)\\s+(?:text|passage|page)|here|please))*\\W*$`, 'gi') },
  { action: 'number', pattern: new RegExp(`${LET}(?:put|write|add|show|give\\s+(?:me|us|them))\\s+(?:the\\s+)?(?:line\\s+numbers|numbers\\s+(?:on|by|beside|next\\s+to|for)\\s+(?:the|each|every|all\\s+the)\\s+(?<lines>lines?))(?:\\s+(?:on\\s+(?:this|the)\\s+page|here|please))*\\W*$`, 'gi') },
  { action: 'erase', pattern: /\b(?:delete|erase|remove|clear|rub\s+out|get\s+rid\s+of|take\s+(?:away|off))\b/gi },
  { action: 'erase', pattern: /\b(?:wipe|clean)(?:\s+(?:off|up))?\s+(?=(?:the|this)\s+(?:whole\s+)?page\b)/gi },
  { action: 'erase', un: 'highlight', pattern: /\bun[\s-]?highlight\s+/gi },
  { action: 'erase', un: 'underline', pattern: /\b(?:un[\s-]?underline|de[\s-]?underline)\s+/gi },
  { action: 'highlight', loose: true, pattern: new RegExp(`${NOT_A_NOUN}\\b(?:mark|shade|colou?r)(?:\\s+(?:in|up|out))?\\s+(?=(?:the|all|every|where|that|this)\\b)`, 'gi') },
  { action: 'underline', pattern: /\b(?:put|draw)\s+a\s+line\s+(?:under(?:neath)?|below)\b/gi },
  { action: 'strike', pattern: /\b(?:cross(?:\s+(?:out|off))|strike\s+(?:out|through))\b/gi },
  { action: 'symbol', pattern: /\b(?:put|draw|add)\s+an?\s+(?<symbol>star|asterisk|question\s+mark|tick|check\s?mark|exclamation\s+mark)\s+(?:next\s+to|beside|by|on|near|at|above)\s+/gi },
  { action: 'zoom', pattern: /^\W*(?:(?:please|can\s+you|let['’]?s)\s+)?(?:zoom\s+(?<way>in|out)|make\s+(?:it|this|that|the\s+page)\s+(?<size>bigger|larger|smaller))\b.{0,20}$/gi },
  { action: 'scroll', pattern: /^\W*(?:please\s+)?scroll\s+(?<way>up|down)\b.{0,20}$/gi },
  { action: 'circle', pattern: /\b(?:put|draw)\s+(?:a\s+)?(?:circle|ring|box)\s+a?round\b/gi },
  { action: 'circle', pattern: new RegExp(`${NOT_A_NOUN}(?<!\\b(?:a|an|the|this|that)\\s\\w+\\s)\\bcircle\\b(?!\\s+(?:is|of|has|with|time|and)\\b)`, 'gi') },
  { action: 'another', pattern: /^\W*(?:no[,.\s]+)?(?:not\s+that(?:\s+one)?|the\s+other\s+(?:one|place)|(?:that['’]?s\s+(?:the\s+)?)?wrong\s+(?:one|place|sentence|part)|(?:show|try)\s+(?:me\s+)?another(?:\s+one)?)\W*$/gi },
  { action: 'open', pattern: /\b(?:open|take\s+out|get\s+out|bring\s+up|switch\s+to)\s+(?:up\s+)?(?:your|the|our)\s+(?!(?:homework|(?:note)?books?|pencils?|pens?|things)\W*$)/gi },
  { action: 'highlight', pattern: new RegExp(`${NOT_A_NOUN}\\bhigh[\\s-]?light(?:s|ing)?\\b`, 'gi') },
  { action: 'underline', pattern: new RegExp(`${NOT_A_NOUN}\\bunder[\\s-]?lin(?:e|es|ed|ing)\\b|^\\W*(?:(?:okay|now|and|please|everyone|everybody|so)[\\s,]+)*underlying\\b`, 'gi') }, // "underlying" is how it is often misheard
  { action: 'note', pattern: /\b(?:write|add|make|put|leave|jot(?:\s+down)?)\s+(?:(?:down|in|yourself)\s+)?(?:a\s+)?(?:quick\s+|short\s+|little\s+)?(?:note|comment)\b/gi },
  { action: 'note', pattern: /\bwrite(?:\s+down)?\s+(?=\S.*\b(?:next to|beside)\s)/gi },
  { action: 'answer', pattern: new RegExp(`\\b(?:for|in|on|under|to|at)?\\s*${QUESTION}[\\s,:]+(?:please\\s+|you\\s+(?:can|should)\\s+|just\\s+)?${WRITE}\\s+`, 'gi') },
  { action: 'answer', pattern: new RegExp(`\\b${WRITE}\\s+(?!(?:a\\s+)?(?:\\w+\\s+)?(?:note|comment)\\b)(?=[^.?!]*\\b${QUESTION.replace(/\?<\w+>/g, '')}(?:\\W|$))`, 'gi') },
  { action: 'answer', told: true, pattern: new RegExp(`\\b(?:the\\s+)?(?:correct\\s+|right\\s+)?answer\\s+(?:to|for|of)\\s+${QUESTION}\\s+(?:is|was|should\\s+be)\\s+|\\b${QUESTION.replaceAll('<n>', '<n2>').replaceAll('<part>', '<part2>')}[\\s,:]+the\\s+(?:correct\\s+|right\\s+)?answer\\s+(?:is|was|should\\s+be)\\s+`, 'gi') },
  { action: 'answer', guess: true, pattern: new RegExp(`^\\W*(?:(?:okay|ok|so|and|now|good|yes|great|right|correct)[\\s,.]+)*${QUESTION}(?<comma>[,:]|\\s+(?:is|was))\\s+(?=["“'‘]?[\\w'’-]+(?:\\s+[\\w'’-]+){0,3}["”'’]?[\\s.!]*$)`, 'gi') },
  { action: 'page', pattern: new RegExp(`\\b(?:turn|go|flip|skip|jump|move|open|scroll|look|back|over)\\b[^.?!,]{0,24}?\\bpages?\\s+(?<page>${NUMBER})|^\\W*page\\s+(?<page2>${NUMBER})\\W*(?:please|everyone|everybody)?\\W*$`, 'gi') },
  { action: 'page', pattern: /\b(?:turn|go|flip|move|on|back)\b[^.?!,]{0,16}?\b(?<step>next|previous|last)\s+page\b|^\W*(?<step2>next|previous)\s+page\W*(?:please|everyone)?\W*$/gi },
  { action: 'back', pattern: /^\W*(?:(?:okay|ok|now|and|so|please|can\s+you|let['’]?s)[\s,]+)*(?:(?:go|take\s+(?:me|us)|turn|flip)\s+)?back(?:\s+to\s+(?!(?:the\s+)?(?:last|previous)\s+page\W*$)(?:where\s+(?:we|i)\s+(?:were|was)|(?:the|that|our)\s+(?:(?:last|previous|same|other|right)\s+)?(?:page|place|spot|one)(?:\s+(?:that\s+)?(?:we|i)\s+(?:were|was)(?:\s+(?:just\s+)?(?:looking\s+at|reading|on|at))?)?))?(?:\s+(?:please|now))?[\s.!?]*$|^\W*(?:(?:go|show)\s+(?:me\s+|us\s+)?(?:to\s+)?)?(?:the\s+)?(?:(?:last|previous)\s+)?page\s+(?:that\s+)?(?:we|i)\s+(?:were|was)(?:\s+(?:just\s+)?(?:looking\s+at|reading|on|at))?[\s.!?]*$/gi },
  { action: 'page', pattern: /^\W*(?:(?:okay|ok|now|and|so|please|can\s+you|let['’]?s|everyone)[\s,]+)*(?:(?:turn|go|flip|jump)\s+)?(?:back\s+)?to\s+(?:the\s+page[\s,]+)?the\s+(?<step3>first)\s+page(?:\s+(?:please|now))?\W*$/gi },
  { action: 'passage', pattern: /^\W*(?:(?:okay|ok|now|and|so|please|can\s+you|let['’]?s)[\s,]+)*(?:(?:find|show(?:\s+(?:me|us))?|(?:go\s+)?(?:back\s+)?to)\s+)(?:the|our|this)\s+(?:reading\s+)?(?:passage|reading|text)(?:\s+(?:again|please|now))?[\s.!?]*$/gi },
  { action: 'lookThat', pattern: new RegExp(`(?:${LET}|(?<=\\band\\s+(?:then\\s+)?))look\\s+(?:it|that|this)(?:\\s+(?:word|one|phrase))?\\s+up(?:\\s+(?:please|online|now|for\\s+(?:us|me|them)))*\\W*$`, 'gi') },
  { action: 'lookup', pattern: /\blook(?:ing)?\s?up\b(?!\s+(?:at|here|to|from|now|please|everyone|everybody|when|and)\b)(?!\s*[.,!?]|\s*$)|\bsearch\s+(?:(?:the\s+)?(?:web|internet|online)\s+)?(?:for|up)\b|\bgoogle\b|\bpull\s+up\b|\b(?:find|show|get)\s+(?:me\s+|us\s+)?(?:in\s+)?(?:a\s+|an\s+|some\s+)?(?=(?:picture|photo|image|diagram|map)s?\s+of\b)/gi },
  { action: 'undo', pattern: new RegExp(`\\b(?:undo|take\\s+back)\\s+(?:(?<all>(?:it\\s+)?all(?:\\s+(?:of\\s+)?(?:it|that|this|the\\s+changes|my\\s+changes))?|everything)|(?:the\\s+|my\\s+)?last\\s+(?<times>${NUMBER})|(?:that|it|this|the\\s+last|(?:the\\s+|that\\s+|my\\s+)?(?:last\\s+)?(?:delete|deletion|deleting|erase|highlight(?:ing)?|underlin(?:e|ing)|note|answer|change|mark|one)))\\b|^\\W*(?:(?:please|can\\s+you|could\\s+you|now|okay|ok|no|oops|sorry|wait)[\\s,.]+)*undo(?:[\\s,]+(?:please|now|(?<times2>${NUMBER})\\s+times?))?\\W*$|^\\W*(?:(?:please|can\\s+you|could\\s+you|now|okay|ok|no|oops|sorry|wait)[\\s,.]+)*take\\s+(?:that|it)\\s+back(?:[\\s,]+please)?\\W*$|\\bgo\\s+back\\s+(?:one|a)\\s+(?:step|change)\\b|^\\W*(?:please\\s+)?bring\\s+(?:it|that|them|those|the\\s+(?:marks|annotations|highlights))\\s+back\\W*$`, 'gi') },
  { action: 'redo', pattern: /\bredo\s+(?:that|it|the\s+last)\b|^\W*(?:please\s+)?redo(?:\s+please)?\W*$|^\W*(?:(?:please|can\s+you|could\s+you|now|okay|ok|no|oops|sorry|wait)[\s,.]+)*put\s+(?:it|that)\s+back(?:[\s,]+please)?\W*$/gi },
];
// What speech recognition writes when "highlight" is hard to hear. Only trusted if the rest is in the PDF.
const MISHEARD = /\b(?:i\s+like|hi\s+light|i\s+light|hire\s+light|high\s+lights?|how\s+light|highlighted|light)\b/i;

const NEGATED = /\b(?:don['’]?t|do not|never|stop|without|no need to|not(?: going)? to|before you|when you|if you|why did you|(?:asked|told|wanted) (?:you|everyone|him|her|them)(?: all)? to|did (?:you|anyone|everyone))\s+(?:\w+\s+){0,2}$/i;
const NEW_INSTRUCTION = /(?:^|[.,;:!?]|\b(?:and|then|also|now|next|please|everyone|everybody|to|can you|could you))\s*$/i;

function quotedParts(text) {
  return [...text.matchAll(/(?:^|[\s:,])["“'‘](.+?)["”'’](?=[\s.,!?;]|$)/g)].map((m) => [m.index, m.index + m[0].length]);
}

const RANK = ({ action }) => ({ restyle: 3, recolor: 2, answer: 1, open: -1 })[action] ?? 0; // when two patterns start at the same word

/** "I underlined it already" is about the past. */
const PAST = /\b(?:i|you|we|they|he|she|have|has|had|already)\s+$/i;

function findVerbs(text) {
  const quotes = quotedParts(text);
  const found = [];
  for (const { action, pattern, told, loose, guess, un, bare } of VERBS) {
    for (const match of text.matchAll(pattern)) {
      if (/ed$/i.test(match[0]) && PAST.test(text.slice(0, match.index))) continue;
      if (quotes.some(([from, to]) => match.index >= from && match.index < to)) continue;
      found.push({ action, start: match.index, end: match.index + match[0].length, groups: match.groups ?? {}, told, loose, guess, un, bare });
    }
  }
  found.sort((a, b) => a.start - b.start || RANK(b) - RANK(a) || b.end - a.end);
  // "Circle volcano and look it up" is for the app, "read the word and look it up" isn't.
  const marks = ['highlight', 'underline', 'circle'].includes(found[0]?.action);
  for (let i = found.length - 1; i >= 0; i -= 1) if (found[i].action === 'lookThat' && /\band\s+(?:then\s+)?$/i.test(text.slice(0, found[i].start)) && !marks) found.splice(i, 1);
  // A later verb only counts where a new instruction can begin, so "highlight look up at the sky" stays whole.
  return found.filter((verb, i) => i === 0
    || (verb.start >= found[i - 1].end && NEW_INSTRUCTION.test(text.slice(0, verb.start))));
}

// ---------- Reading the words after "highlight" ----------

const KIND = '(?:sentences?|sense|line|phrase|words?|parts?|bits?|text|quote|passage|section|heading|title)';
const INTRO = new RegExp(`^(?:(?:the|this|that)\\s+)?(?:(?:transition(?:al)?|signal|linking|key|describing|action|doing)\\s+(?:words?|phrases?)|verb|noun|adjective|adverb|transition|${KIND})\\b(?:\\s+(?:that|which|where))?(?:\\s+it)?(?:\\s+(?:says?|reads?|saying|reading))?[\\s:,]+`, 'i');
const WHOLE_SENTENCE = /^(?:(?:the|this|that)\s+)?(?:whole\s+)?(?:sentence|sense|line)[\s,]+(?:(?:that|which)\s+)?(?:(?:starts?|starting|begins?|beginning|ends?|ending)\s+with|contains|containing|has|with)[\s,:]+(?:the\s+words?\s+)?/i;
const ALL = /^(?:all(?:\s+of)?(?:\s+the)?|every|each)\s+(?:(?:single\s+)?(?:time|place|where)\s+(?:(?:that\s+)?(?:it\s+says|you\s+(?:see|find|read)))\s+)?/i;
const FILLER = '(?:together|as a class|shall we|guys|alright|all right|please|now|for me|everyone|everybody|class|okay|ok|thanks|thank you|with me|quickly|again|here|right)';

const TAILS = [
  { pattern: new RegExp(`[\\s,.]+(?:on|from|at)\\s+page\\s+(${NUMBER})$`, 'i'), read: (m) => ({ page: toNumber(m[1]) }) },
  { pattern: new RegExp(`[\\s,.]+(?:in|with|using)\\s+(?:the\\s+colou?r\\s+|a\\s+|your\\s+)?(${COLOR_NAMES})(?:\\s+(?:highlighter|pen|pencil))?$`, 'i'), read: (m) => ({ color: m[1].toLowerCase() }) },
  { pattern: new RegExp(`[\\s,.]+${FILLER}$`, 'i'), read: () => ({}) },
  { pattern: /[\s,]+(?:every\s+time|each\s+time|whenever|wherever|everywhere)(?:\s+(?:that\s+)?(?:(?:you|we)\s+(?:can\s+)?(?:see|find|read)|it\s+(?:appears|comes\s+up|is\s+(?:used|there)|says)))(?:\s+it)?$/i, read: () => ({ all: true }) },
  { pattern: /\s+in\s+it$/i, read: () => ({}) }, // "the sentence with the word theory in it"
];
const HEADS = [
  { pattern: new RegExp(`^(?:on|from)\\s+page\\s+(${NUMBER})[\\s,:.]+`, 'i'), read: (m) => ({ page: toNumber(m[1]) }) },
  { pattern: new RegExp(`^(?:in|with|using)\\s+(?:a\\s+|your\\s+)?(${COLOR_NAMES})[\\s,:.]+`, 'i'), read: (m) => ({ color: m[1].toLowerCase() }) },
  { pattern: new RegExp(`^${FILLER}[\\s,:.]+`, 'i'), read: () => ({}) },
  { pattern: ALL, read: () => ({ all: true }) },
  { pattern: WHOLE_SENTENCE, read: () => ({ wholeSentence: true }) },
  { pattern: INTRO, read: () => ({}) },
];

function stripEnds(text) {
  return text.trim().replace(/^[.,!?;:\s]+/, '').replace(/[.,!?;:\s]+$/, '');
}

/** Every reading of an unquoted instruction, the most literal one first. */
function readings(text, options = {}, seen = new Map()) {
  const target = stripEnds(text);
  const key = JSON.stringify([target, options]);
  if (!target || seen.has(key)) return seen;
  seen.set(key, { target, ...options });
  for (const { pattern, read } of [...TAILS, ...HEADS]) {
    const match = target.match(pattern);
    if (match) readings(target.replace(pattern, ''), { ...options, ...read(match) }, seen);
  }
  return seen;
}

/** People keep talking around the words that matter, so each run of clauses is a possible target too. */
function readingsOfClauses(text, options, spoken) {
  const seen = readings(text, options);
  if (spoken) { // the words just after "highlight" may be misheard, so the target may start a little later
    const words = stripEnds(text).split(/\s+/);
    for (let skip = 1; skip <= 4 && words.slice(skip).join('').length >= 14; skip++) readings(words.slice(skip).join(' '), { ...options, skipped: true }, seen);
    // "In green" is easily heard as "and green".
    readings(text.replace(new RegExp(`\\band\\s+(${COLOR_NAMES})[\\s.,!]*$`, 'i'), 'in $1'), options, seen);
    for (let drop = 1; drop <= 3 && words.slice(0, -drop).join('').length >= 12; drop++) {
      readings(words.slice(0, -drop).join(' '), { ...options, partial: true }, seen);
    }
  }
  const clauses = text.split(/[.,;:!?]+\s+|\s+(?=(?:and|then|because|so)\s)/i).filter((c) => c?.trim()).slice(0, 7);
  for (let i = 0; i < clauses.length; i++) {
    for (let j = clauses.length; j > i; j--) {
      const part = clauses.slice(i, j).join(' ').replace(/^(?:and|then|because|so)\s+/i, '');
      if (part.replace(/[^\p{L}\p{N}]/gu, '').length >= 10) {
        for (const [key, reading] of readings(part, options)) if (!seen.has(key)) seen.set(key, { ...reading, partial: true });
      }
    }
  }
  return [...seen.values()];
}

function pageIn(words) {
  const page = words.match(new RegExp(`\\bpage\\s+(${NUMBER})`, 'i'));
  return page ? { page: toNumber(page[1]) } : {};
}

function colorIn(words) {
  const color = words.match(new RegExp(`\\b(${COLOR_NAMES})\\b`, 'i'));
  return color ? { color: color[1].toLowerCase() } : {};
}

/** "The second paragraph", "the last sentence of paragraph two on page 3". */
function readPlace(text) {
  const match = text.match(new RegExp(
    `^[\\s,]*(?:the\\s+)?(?:whole\\s+|entire\\s+)?(?:(?<nth>${ORDINAL})\\s+)?(?<kind>sentence|paragraph|line)(?:\\s+(?<number>${NUMBER}))?`
    + `(?:\\s+(?:of|in|from)\\s+(?:the\\s+)?(?:(?<pnth>${ORDINAL})\\s+paragraph|paragraph\\s+(?<pnumber>${NUMBER})|(?<phere>(?:this\\s+)?paragraph)))?`
    + `(?<rest>(?:[\\s,.]+(?:(?:on|of|from)\\s+(?:page\\s+${NUMBER}|(?:the|this)\\s+page)|(?:in|with)\\s+(?:${COLOR_NAMES})|${FILLER}))*)[\\s.,!?]*$`, 'i'));
  if (!match) return null;
  const { nth, number, kind, pnth, pnumber, phere, rest } = match.groups;
  const index = (ordinal, count) => (ordinal ? (/last/i.test(ordinal) ? -1 : ORDINALS.indexOf(ordinal.toLowerCase())) : count ? toNumber(count) - 1 : null);
  const own = index(nth, number);
  if (own === null) return null;
  return { kind: /line/i.test(kind) ? 'sentence' : kind.toLowerCase(), index: own, paragraph: phere ? 'here' : index(pnth, pnumber), ...pageIn(rest), ...colorIn(rest) };
}

// "The part about how frogs breathe", "the sentence that explains why the frog jumped"
const RELATION = "(?:(?:is\\s+)?(?:all\\s+)?about|(?:explain|describ|tell|talk|show|mention|discuss|defin|prov|support|suggest|introduc|giv|summari[sz])(?:s|es|e|ing)?(?:\\s+(?:us|you|me))?(?:\\s+(?:about|that))?)";
const SUBJECT = '(?:(?:it|they|he|she|we|the\\s+(?:author|writer|text|story|passage|narrator))\\s+)?';
const ABOUT = new RegExp(`^[\\s,]*(?:(?:the|this|that|any|a)\\s+)?(?:(?:whole|exact|best)\\s+)?(?<kind>${KIND}|paragraph|place|definition)s?\\s+(?:in\\s+(?:the|this)\\s+(?:text|story|passage|paragraph)\\s+)?`
  + `(?:(?:that|which|where|when)\\s+${SUBJECT}(?:best\\s+)?)?(?:${RELATION}\\s+(?<topic>.+)|(?:where|when)\\s+(?!it\\s+(?:says|reads))(?<event>.+))$`, 'i');
const DEFINITION = /^[\s,]*(?:the\s+)?(?:definition|meaning)\s+of\s+(?:the\s+word\s+)?(?<topic>.+)$/i;

/** What a sentence should be about, when its own words were not given. */
function readMeaning(text) {
  let words = stripEnds(text);
  const options = {};
  for (let changed = true; changed;) {
    changed = false;
    for (const { pattern, read } of [...TAILS, ...HEADS.slice(0, 4)]) {
      const match = words.match(pattern);
      if (match) { Object.assign(options, read(match)); words = stripEnds(words.replace(pattern, '')); changed = true; }
    }
  }
  const match = words.match(DEFINITION) ?? words.match(ABOUT);
  if (match) {
    const { kind, topic, event } = match.groups;
    return { ...options, topic: stripEnds(topic ?? event), kind: /paragraph|section|passage/i.test(kind ?? '') ? 'paragraph' : 'sentence', named: true };
  }
  // "The solution that biologists want", "the reasons why people can't sleep"
  if (/^(?:the\s+)?(?:(?:main|real|biggest)\s+)?(?:reasons?|causes?|effects?|results?|problems?|solutions?|examples?|advice|lesson|message|evidence|proof|benefits?|advantages?|disadvantages?|dangers?|differences?|similarit(?:y|ies)|purpose|importance|answer)\s+(?:that|which|why|with|of|for|about|to|from|between|how)\s+\S/i.test(words)) return { ...options, topic: words.replace(/^the\s+/i, ''), kind: 'sentence', named: true };
  const topic = words.split(/[.!?]\s/)[0].replace(INTRO, '');
  return topic.split(/\s+/).length >= 2 ? { ...options, topic, kind: /^the\s+paragraph/i.test(words) ? 'paragraph' : 'sentence' } : null;
}

/** Places that are named by what they are: "the next sentence", "the main idea", "the title", "question 3". */
function readNamedPlace(text) {
  let words = stripEnds(text);
  const options = { ...pageIn(words), ...colorIn(words) };
  for (let changed = true; changed;) {
    changed = false;
    for (const { pattern } of TAILS) if (pattern.test(words)) { words = stripEnds(words.replace(pattern, '')); changed = true; }
  }
  words = words.replace(/^(?:the\s+)?whole\s+/i, 'whole ').replace(/\s+(?:too|as well|also)$/i, '');
  let match;
  const find = (pattern) => (match = words.match(new RegExp(`^(?:${pattern})$`, 'i')));
  const unit = '(?<kind>sentence|paragraph|line)';
  const kindOf = () => (/paragraph/i.test(match.groups.kind) ? 'paragraph' : 'sentence');
  const stepOf = () => match.groups.kind.toLowerCase(); // the next line is the next printed line
  if (find('it|that|this|them|those|(?:that|this|the same)\\s+(?:one|sentence|part|bit|word|again)')) return { ...options, relative: 0 };
  if (find(`(?:the\\s+|that\\s+|this\\s+)?whole\\s+${unit}|(?:that|this)\\s+(?<kind2>paragraph)`)) return { ...options, relative: 0, kind: match.groups.kind2 ? 'paragraph' : kindOf() };
  if (find(`(?:the\\s+)?(?<way>next|following|previous)\\s+${unit}`)) return { ...options, relative: /previous/i.test(match.groups.way) ? -1 : 1, kind: stepOf() };
  if (find(`(?:the\\s+)?(?:${unit}|one)\\s+(?:right\\s+|just\\s+)?(?<way>after|below|following|before|above)(?:\\s+(?:that|it|this)(?:\\s+one)?)?`)) return { ...options, relative: /before|above/i.test(match.groups.way) ? -1 : 1, kind: match.groups.kind ? stepOf() : 'sentence' };
  if (find(`(?:(?:the|an?)\\s+)?(?:main|key|central|most\\s+important|topic)\\s+(?:idea|point|message|sentence|part)s?(?:\\s+(?:of|in|on)\\s+(?:(?:the|this)\\s+)?(?:(?<nth>${ORDINAL})\\s+paragraph|paragraph\\s+(?<number>${NUMBER})|page|text|passage|paragraph|story))?`)) {
    const { nth, number } = match.groups;
    return { ...options, gist: true, paragraph: nth ? (/last/i.test(nth) ? -1 : ORDINALS.indexOf(nth.toLowerCase())) : number ? toNumber(number) - 1 : null };
  }
  if (find('(?:the\\s+)?(?:main\\s+)?(?:title|heading)(?:\\s+(?:of|on|for|in)\\s+(?:the|this|our)\\s+(?:page|passage|text|story|article|reading|one))?')) return { ...options, kind: 'title' };
  if (find(QUESTION)) return { ...options, question: { number: toNumber(match.groups.n), part: match.groups.part?.toLowerCase() } };
  return null;
}

/** "The first two sentences", "the first and last sentences", "from scientists to species". */
function readStretch(text) {
  const words = stripEnds(text).replace(new RegExp(`[\\s,]+${FILLER}$`, 'i'), '');
  const options = { ...pageIn(words), ...colorIn(words.match(/\b(?:in|with)\s+\w+$/i)?.[0] ?? '') };
  const plain = words.replace(new RegExp(`\\s+(?:in|with)\\s+(?:${COLOR_NAMES})$`, 'i'), '');
  const inside = `(?:\\s+(?:of|in)\\s+(?:the\\s+)?(?:(?<pnth>${ORDINAL})\\s+paragraph|paragraph\\s+(?<pnumber>${NUMBER})|(?<phere>(?:this\\s+)?paragraph)))?(?:\\s+on\\s+(?:page\\s+${NUMBER}|this\\s+page))?`;
  const place = ({ pnth, pnumber, phere }) => (phere ? 'here' : pnth ? (/last/i.test(pnth) ? -1 : ORDINALS.indexOf(pnth.toLowerCase())) : pnumber ? toNumber(pnumber) - 1 : null);
  let match = plain.match(new RegExp(`^(?:the\\s+)?(?<end>first|last)\\s+(?<count>${NUMBER})\\s+(?<kind>sentence|paragraph|line)s${inside}$`, 'i'));
  if (match) {
    const count = toNumber(match.groups.count), kind = /paragraph/i.test(match.groups.kind) ? 'paragraph' : 'sentence';
    return [{ ...options, kind, index: /first/i.test(match.groups.end) ? 0 : -count, count, paragraph: place(match.groups) }];
  }
  match = plain.match(new RegExp(`^(?:the\\s+)?(?<one>${ORDINAL})\\s+and\\s+(?:the\\s+)?(?<two>${ORDINAL})\\s+(?<kind>sentence|paragraph|line)s?${inside}$`, 'i'));
  if (match) {
    const kind = /paragraph/i.test(match.groups.kind) ? 'paragraph' : 'sentence';
    return [match.groups.one, match.groups.two].map((nth) => ({ ...options, kind, index: /last/i.test(nth) ? -1 : ORDINALS.indexOf(nth.toLowerCase()), paragraph: place(match.groups) }));
  }
  match = plain.match(/^(?:(?:everything|all|the\s+(?:part|text|words))\s+)?from\s+(?:the\s+word\s+)?["“'‘]?(?<from>.+?)["”'’]?\s+(?:(?:all\s+the\s+way\s+)?(?:to|until|up\s+to))\s+(?:(?:the\s+)?end(?:\s+of\s+(?:the|this|that)\s+(?<unit>sentence|paragraph|line))?|(?:the\s+word\s+)?["“'‘]?(?<to>.+?)["”'’]?)$/i);
  if (match && !/^page\b/i.test(match.groups.from)) return [{ ...options, from: match.groups.from, ...(match.groups.to ? { to: match.groups.to } : { unit: /paragraph/i.test(match.groups.unit ?? '') ? 'paragraph' : 'sentence' }) }];
  return null;
}

/** Places given by counting, and words or kinds of words in them. Null if there are none. */
function readCounted(style, lead, rest, start, spoken) {
  const words = stripEnds(rest);
  const color = colorIn(words.match(/\b(?:in|with)\s+(?:the\s+colou?r\s+)?\w+$/i)?.[0] ?? '');
  const plain = words.replace(new RegExp(`[\\s,]+(?:in|with)\\s+(?:the\\s+colou?r\\s+)?(?:${COLOR_NAMES})$`, 'i'), '').replace(new RegExp(`[\\s,]+${FILLER}$`, 'i'), '');
  if (/["“”]/.test(plain)) return null;
  const marks = (places) => places.map((place) => ({ action: 'mark', style, place: { ...start, ...color, ...place } }));
  const before = splitPosition(lead.replace(/[\s,.:]+$/, '').replace(/[\s,.]+(?:and|then|please|now|let['’]?s|(?:can|could)\s+you|I\s+want\s+you\s+to|you\s+should|everyone|everybody)$/i, ''))?.places;
  // "In paragraph two, underline line three"
  const own = readPosition(plain);
  if (own) {
    for (const place of own) if (before) { place.at.paragraph ??= before[0].at.paragraph; place.page ??= before[0].page; if (!place.at.paragraph) delete place.at.paragraph; if (!place.page) delete place.page; }
    // Whole sentences and paragraphs without lines have been read elsewhere for longer; both ways agree.
    return /\blines?\b/i.test(plain) || before || own.length > 1 || !(readPlace(rest) || readStretch(rest)) ? marks(own) : null;
  }
  // "Paragraph 2, line 3: underline it"
  if (before && /^(?:it|that|this|them|those|here|that\s+(?:line|part|sentence|one))?$/i.test(plain)) return marks(before);
  // "The word frog in paragraph 2, line 1", "the verbs in line 3"
  const split = splitPosition(plain) ?? (before && { words: plain, places: before });
  if (!split?.words || split.places.length > 1) return null;
  const [within] = split.places;
  if (!within.at.line && !(before && split.places === before)) return null; // paragraphs and sentences are read below
  return readMark(style, '', split.words, spoken).map((command) => (command.place ? command : { ...command, ...color, within: { ...start, ...within } }));
}

/** "Personality, trousers and expensive" as three pieces. Null if it is one thing. */
function splitList(rest) {
  const words = stripEnds(rest).replace(new RegExp(`[\\s,]+(?:in|with)\\s+(?:${COLOR_NAMES})$`, 'i'), '').replace(new RegExp(`[\\s,]+${FILLER}$`, 'i'), '');
  if (/["“”.!?;:]/.test(words)) return null;
  const pieces = words.split(/\s*,\s*(?:and\s+)?|\s+and\s+(?:also\s+)?/i).map((piece) => piece.replace(/^(?:the\s+)?words?\s+(?=\S)/i, '').trim()).filter(Boolean);
  return pieces.length > 1 && pieces.length <= 6 && pieces.every((piece) => piece.split(/\s+/).length <= 6) ? pieces : null;
}

function readMark(style, lead, rest, spoken) {
  const start = pageIn(lead);
  const counted = readCounted(style, lead, rest, start, spoken);
  if (counted) return counted;
  const place = readPlace(rest);
  if (place) return [{ action: 'mark', style, place: { ...start, ...place } }];
  const dyes = colorIn(rest.match(/\b(?:in|with)\s+[a-z]+[\s.!]*$/i)?.[0] ?? '');
  // "The last three words of the first paragraph"
  const few = rest.match(new RegExp(`^[\\s,]*(?:the\\s+)?(?<end>first|last)\\s+(?:(?<count>${NUMBER})\\s+)?words?\\s+(?:of|in|from)\\s+(?<where>.+)$`, 'i'));
  const holder = few && (readPlace(few.groups.where) ?? readPosition(stripEnds(few.groups.where))?.[0]);
  if (holder) return [{ action: 'mark', style, place: { ...start, ...dyes, ...holder }, words: { end: few.groups.end.toLowerCase(), count: few.groups.count ? toNumber(few.groups.count) : 1 } }];
  const question = readAnswerWish(rest);
  if (question) return [{ action: 'markAnswer', style, number: question, ...dyes }];

  if (/^[\s,]*(?:right\s+)?here[\s.,!…]*$/i.test(rest)) return [{ action: 'mark', style, incomplete: true }];
  const ideas = readIdeas(rest);
  if (ideas) return [{ action: 'markIdeas', style, ...ideas, ...colorIn(rest.match(/\b(?:in|with)\s+\w+[\s.!]*$/i)?.[0] ?? ''), ...(start.page && { scope: { ...ideas.scope, page: start.page } }) }];
  // "The examples", "what Joon said". If the passage has none, the words themselves are looked for.
  // "The words cause and effect" are those words.
  const named = /^[\s,]*(?:the\s+)?words?\s+(?!(?:that|which|for|of|to|showing|expressing)\b)/i.test(rest), wanted = readParts(rest);
  const parts = named && wanted?.[0].kind !== 'quotes' ? null : wanted;
  if (parts) return [{ action: 'markParts', style, parts: parts.map((part) => (start.page ? { ...part, scope: { ...part.scope, page: start.page } } : part)), ...dyes, readings: readingsOfClauses(rest, start, spoken), about: readMeaning(rest), bare: parts.length === 1 && !/^[\s,]*(?:the|all|any|every|each|some|both|its|their|his|her)\b/i.test(rest) }];
  // "The transition words in paragraphs 2 and 3"
  const [, what, numbers] = rest.match(new RegExp(`^(.+?)\\s+(?:in|of|from)\\s+(?:the\\s+)?paragraphs\\s+(${NUMBER}(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+)${NUMBER})+)(?:\\s+(?:in|with)\\s+(?:${COLOR_NAMES}))?[\\s.!]*$`, 'i')) ?? [];
  const kinds = what && (readIdeas(what) ?? readGrammar(what)), dyed = colorIn(rest.match(/\b(?:in|with)\s+[a-z]+[\s.!]*$/i)?.[0] ?? '');
  if (kinds) return [{ action: kinds.ideas ? 'markIdeas' : 'markWords', style, ...kinds, ...dyed, scope: { kind: 'paragraph', list: numbers.match(new RegExp(NUMBER, 'gi')).map((number) => toNumber(number) - 1), ...start } }];
  const grammar = readGrammar(rest);
  if (grammar) return [{ action: 'markWords', style, ...grammar, ...colorIn(rest.match(/\b(?:in|with)\s+\w+[\s.!]*$/i)?.[0] ?? ''), ...(start.page && { scope: { ...grammar.scope, page: start.page } }) }];
  const spot = !/\b(?:find|see|look\s+at|read|take)\s/i.test(lead) && readNamedPlace(rest);
  if (spot) return [{ action: 'mark', style, place: { ...start, ...spot } }];
  const stretch = readStretch(rest);
  if (stretch) return stretch.map((part) => ({ action: 'mark', style, place: { ...start, ...part } }));

  const quoted = rest.match(/(?:^|[\s:,])["“'‘](.+)["”'’](?=[\s.,!?;]|$)/);
  if (quoted) {
    const before = rest.slice(0, quoted.index);
    const around = `${before} ${rest.slice(quoted.index + quoted[0].length)}`;
    const options = { ...start, ...pageIn(around), ...colorIn(around) };
    if (/\b(all|every|each)\b/i.test(before)) options.all = true;
    if (WHOLE_SENTENCE.test(`${before.trim()} `)) options.wholeSentence = true;
    const targets = quoted[1].split(/["”'’]\s*(?:,\s*(?:and\s+)?|and\s+|then\s+)["“'‘]/).map(stripEnds).filter(Boolean);
    if (targets.length) return targets.map((target) => ({ action: 'mark', style, readings: [{ target, ...options }] }));
  }
  // The teacher paused after "highlight the part about..."
  if (new RegExp(`^[\\s,]*(?:(?:the|this|that)\\s+)?(?:${KIND}|paragraph)?s?(?:\\s+(?:that|which|where|when))?(?:\\s+(?:it\\s+)?(?:about|says?|${RELATION}))?[\\s.,…]*$`, 'i').test(rest)) return [{ action: 'mark', style, incomplete: true }];
  // "Find the part about lungs and highlight it"
  const earlier = /^\s*(?:it|that|this|them)\b[\s.,!]*(?:in\s+\w+)?[\s.,!]*$/i.test(rest) && lead.match(/\b(?:find|see|look\s+at|read|take)\s+(.+?)[\s,]*(?:\band\b|\bthen\b|,|\.)[\s,]*(?:\w+\s+){0,3}$/i);
  if (earlier) return readMark(style, '', `${earlier[1]} ${rest.replace(/^\s*(?:it|that|this|them)\b/i, '')}`, spoken);
  // "Imagination in the third paragraph"
  const inside = splitPosition(stripEnds(rest).replace(new RegExp(`[\\s,]+${FILLER}$`, 'i'), ''));
  if (inside?.places.length === 1 && inside.places[0].at.paragraph && /^\S+(?:\s+\S+){0,5}$/.test(inside.words) && !/\b(?:and|about|says?|where|which|that|sentence|paragraph|line|part)\b/i.test(inside.words)) {
    const words = inside.words.replace(/\s+(?:in|of|from|inside)$/i, '');
    return [{ action: 'mark', style, readings: readingsOfClauses(words, start, spoken), ...colorIn(rest.match(/\b(?:in|with)\s+\w+[\s.!]*$/i)?.[0] ?? ''), within: { ...start, ...inside.places[0] }, ...(readMeaning(rest) && { about: { ...start, ...readMeaning(rest) } }) }];
  }
  const found = readingsOfClauses(rest, start, spoken);
  const about = readMeaning(rest);
  // "The first reason and the second sentence", "personality and expensive in yellow"
  const pieces = splitList(rest);
  if (pieces) {
    const each = pieces.map((piece) => readMark(style, '', piece, false));
    if (!named && each.every((commands) => commands.every((command) => !command.incomplete && (!command.readings || command.action === 'markParts')))) return each.flat().map((command) => ({ ...dyes, ...command, ...(start.page && command.place && { place: { ...start, ...command.place } }) }));
    if (found.length) return [{ action: 'mark', style, readings: found, several: pieces.map((piece) => readings(piece, start)).map((map) => [...map.values()]), ...(about && { about: { ...start, ...about } }), ...dyes }];
  }
  return [found.length ? { action: 'mark', style, readings: found, ...(about && { about: { ...start, ...about } }) } : { action: 'mark', style, incomplete: true }];
}

// ---------- Deleting marks ----------

const MARK_KINDS = [['highlight', /\bhigh[\s-]?light(?:s|ing|ed)?\b/i], ['underline', /\bunderlin(?:es?|ing|ed)\b/i], ['strike', /\b(?:cross(?:ing)?s?[\s-]?(?:outs?|offs?)|strike[\s-]?(?:outs?|throughs?))\b/i], ['note', /\b(?:notes?|comments?|answers?|writing)\b/i], ['pen', /\b(?:drawings?|circles?|pen)\b/i]];

const MARKS = '(?:marks?|markings?|annotations?|edits?)';
const EVERYTHING = new RegExp(`^(?:(?:absolutely\\s+)?everything|all|it\\s+all|them\\s+all|all\\s+of\\s+(?:it|them|this|that)|(?:all\\s+(?:of\\s+)?)?(?:the|my|your|these|those)?\\s*(?:page|${MARKS}))$|\\b${MARKS}\\b`, 'i');
const MANY = /\b(?:all|every|everything|marks|markings|annotations|edits|highlights|underlines|underlining|highlighting|notes|comments|answers|writing|drawings|page)\b/i;

/** "Delete all my highlights on this page", "remove the underline on the frog sat". Null if it isn't about marks. */
function readErase(rest) {
  const text = stripEnds(rest).replace(new RegExp(`[\\s,]+${FILLER}$`, 'i'), '').replace(/\s+(?:that\s+)?(?:I|you|we)\s+(?:just\s+)?(?:made|added|did|drew|wrote)$/i, '');
  const [, what, place, about] = text.match(/^(.*?)(?:\s+(?:on|from|in|at)\s+(page\s+.+|(?:the|this|that)\s+page|here)|\s+(?:on|in|from|under|over|around|about|beside|next\s+to|that\s+says?|saying|for)\s+(.+))?$/i);
  const types = MARK_KINDS.filter(([, pattern]) => pattern.test(what)).map(([type]) => type);
  const everything = EVERYTHING.test(what);
  const wholePdf = /^(?:the|this|my)\s+(?:whole\s+|entire\s+)?(?:pdf|document|file|book)$/i.test(about ?? '');
  const last = /^(?:it|that|this|(?:the|that|this|my)\s+last\s+(?:one|mark|annotation|highlight|underline|note)|that\s+(?:one|mark|annotation|highlight|underline|note))$/i.test(what);
  if (last && !about) return { action: 'erase', last: true, types };
  if ((!types.length && !everything) || (about && !wholePdf && !types.length && !new RegExp(`\\b${MARKS}\\b`, 'i').test(what))) return null;
  const page = place ? pageIn(place).page ?? 'here' : /\bpage$/i.test(what) ? 'here' : null;
  return {
    action: 'erase', types,
    ...(page && { page }),
    ...(about && !wholePdf && { about: unquote(about) }), ...(wholePdf && { everywhere: true }),
    ...(/\bfirst\b/i.test(what) ? { first: true } : /\blast\b/i.test(what) || (!about && !page && !MANY.test(what)) ? { last: true } : {}),
  };
}

// ---------- Notes and looking things up ----------

const BESIDE = '(?:next to|beside|near|by|under|above|on|at|for|about)';
const SAYS = '(?:that\\s+says|which\\s+says|and\\s+(?:say|write|put)|to\\s+say|saying|that\\s+reads|says|say)';

function unquote(text) {
  return stripEnds(text ?? '').replace(/^["“'‘](.*)["”'’]$/, '$1').trim();
}

const SPOT = `(?:(?:(?:${ORDINALS.join('|')}|last)\\s+)(?:body\\s+)?paragraph|(?:body\\s+)?paragraph\\s+${NUMBER}|introduction|conclusion)`; // a place for a note about a paragraph
const WHEN = /^(?:the\s+)?(?:(?:next|this|end\s+of)\b|(?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|tonight|today|noon|now|weekend|week|month|holidays?|break|\d)/i;
/** Which paragraphs get their main idea written beside them: all of them, "paragraphs two and three", or the one named. */
function readGist(of) {
  const page = pageIn(of), what = of.replace(/[\s,]+(?:on|from|of)\s+page\s.*$/i, '');
  const [, numbers] = what.match(/\bparagraphs?\s+(.+)$/i) ?? [], ordinals = (what.match(new RegExp(ORDINAL, 'gi')) ?? []).map((word) => ORDINALS.indexOf(word.toLowerCase()) + 1);
  const named = numbers ? (numbers.match(new RegExp(`\\b${NUMBER}\\b`, 'gi')) ?? []).map(toNumber) : ordinals.every(Boolean) ? ordinals : [];
  const list = named.length === 2 && /\b(?:to|through)\b/i.test(numbers ?? '') && named[0] < named[1] ? Array.from({ length: named[1] - named[0] + 1 }, (_, i) => named[0] + i) : named;
  if (list.length > 1 || (list.length && page.page)) return { action: 'gist', list, ...page };
  return /\b(?:each|every|all|paragraphs)\b/i.test(what) ? { action: 'gist', all: true, ...page } : { action: 'gist', anchor: what, ...page };
}
/** "Everyone, write the main idea next to each paragraph" is work for the students. */
const FOR_STUDENTS = /\b(?:every(?:one|body)|class|students?|kids|children|guys|your|yourselves|partners?|i\s+(?:want|need|['’]?d\s+like)\s+you|you(?:['’](?:ll|re))?\s+(?:need|have|should|must|will|are|can|all|two)|homework)\b(?!\s+notes?\b)/i;
/** "The note is second body paragraph": only the last three words belong in the note. */
export const NOTE_IS = /^[\s,.:]*(?:and\s+)?(?:(?:(?:the|this|my)\s+)?note\s+(?:is|says?|reads?|should\s+(?:be|say|read))|it\s+(?:should\s+)?(?:says?|reads?)|say|write|saying|that\s+says)[\s,:]+(?=\S)/i;
const noteText = (text) => unquote(text.replace(NOTE_IS, ''));
/** "Make a note" and "make a note next to theory" ask for a note whose words come next: `blank`. */
export function readNote(rest, spoken) {
  const text = rest.trim();
  if (/^of\s+(?:that|this|it)\W*$/i.test(text)) return { action: 'note', said: true };
  if (spoken && /^(?:to|for|in)\s+your\b/i.test(text)) return { action: 'ignore' };
  // "Make a note at the top of the page. Check your spelling."
  const side = text.match(new RegExp(`^[\\s,.:]*(?:(?:at|on|in|near|to)\\s+)?the\\s+(?:very\\s+)?(?<side>top|bottom|middle)(?:\\s+(?:part|half|margin|corner))?(?:\\s+of\\s+(?:the|this)\\s+(?:page|screen))?(?=[\\s.,:;!?]|$)(?!\\s+of\\b)`, 'i'));
  if (side && (/^[\s,.:]*(?:at|on|in|near|to)\s/i.test(text) || /\s(?:page|screen)$/i.test(side[0]))) {
    const says = text.slice(side[0].length).replace(/^[\s.,:;!?]+/, '').replace(new RegExp(`^(?:${SAYS})[\\s,:]+`, 'i'), '').replace(/[\s.]+$/, '');
    return { action: 'note', side: side.groups.side.toLowerCase(), ...(noteText(says) ? { text: noteText(says) } : { blank: true }) };
  }
  // "Check your spelling at the top of the page"
  const end = text.match(/^(?<says>\S.*?)[\s,]+(?:at|on|in)\s+the\s+(?<side>top|bottom)\s+of\s+(?:the|this)\s+page[\s.]*$/i);
  if (end && !new RegExp(`^${BESIDE}\\b`, 'i').test(text)) return { action: 'note', side: end.groups.side.toLowerCase(), text: noteText(end.groups.says.replace(new RegExp(`^(?:${SAYS}|of|that)?[\\s,:]+`, 'i'), '')) };
  // "Make a note, second paragraph, first body paragraph."
  const spot = text.match(new RegExp(`^[\\s,.:]*(?<by>(?:at|by|on|for|in|above|over|on\\s+top\\s+of)\\s+)?(?:the\\s+)?(?<at>(?!(?:[a-z]+\\s+)?body|intro|concl)${SPOT})(?:(?<pause>[\\s,.:]+)(?<saying>saying\\b|that\\s+says\\b|(?:and\\s+)?(?:say|write|put)\\b)?[\\s,:]*(?<says>\\S.*?))?[\\s.]*$`, 'i'));
  // "Make a note: the first paragraph introduces the topic" is all note.
  if (spot && (!spot.groups.says || spot.groups.by || spot.groups.saying || /[,.:]/.test(spot.groups.pause)) && !/^(?:is|are|was|about|has|of|by|and|that|which|says?|shows?)\b/i.test(spot.groups.says ?? '')) return { action: 'note', anchor: spot.groups.at, above: true, ...(spot.groups.says ? { text: noteText(spot.groups.says) } : { blank: true }) };
  const above = /^(?:right\s+|just\s+)?(?:above|over|on\s+top\s+of)\b/i.test(text) && { above: true };
  let match = text.match(new RegExp(`^${BESIDE}\\s+(?:the\\s+word\\s+)?(.+?)[\\s,]+${SAYS}[\\s,:]+(.+)$`, 'i'))
    ?? text.match(new RegExp(`^${BESIDE}\\s+(?:the\\s+word\\s+)?([^:]+):\\s*(.+)$`, 'i'));
  if (match) return { action: 'note', anchor: unquote(match[1]), text: unquote(match[2]), ...above };
  const plain = text.replace(/[\s.,;!?…]+$/, '').replace(/[\s,]+(?:please|now)$/i, '');
  match = plain.match(/^(?:right\s+)?(?:next to|beside|by|near|under|below|above|over|on\s+top\s+of)\s+(?:the\s+word\s+)?((?:[^,.;]|(?<=\b(?:Mr|Mrs|Ms|Dr|St))\.)+?)(?:\s*(?:[,;]|(?<!\b(?:Mr|Mrs|Ms|Dr|St))\.)+\s*(\S.*))?$/i);
  if (match && !(/^(?:by|over)\b/i.test(plain) && WHEN.test(match[1]))) return { action: 'note', anchor: unquote(match[1]), ...(match[2] && unquote(match[2]) ? { text: noteText(match[2]) } : { blank: true }), ...above };
  if (/^(?:(?:right\s+)?(?:here|there)|(?:on|to)\s+(?:this|the)\s+page|for\s+(?:this|that|it|me)|(?:please|now)|(?:at|on|in)\s+the\s+(?:top|bottom|side|margin|corner|middle)(?:\s+of\s+(?:the|this)\s+page)?)?[\s.,!?…]*$/i.test(plain)) return { action: 'note', blank: true };
  const body = text.replace(new RegExp(`^(?:${SAYS}|of|that|down)?[\\s,:]+`, 'i'), '').replace(new RegExp(`^${SAYS}[\\s,:]+`, 'i'), '');
  match = body.match(/^(.+?)[\s,]+(?:next to|beside)\s+(?:the\s+word\s+)?(.+)$/i);
  if (match) return { action: 'note', anchor: unquote(match[2]), text: noteText(match[1]) };
  // "Second body paragraph, above the third paragraph."
  match = body.match(new RegExp(`^(.+?)[\\s,]+(?:right\\s+|just\\s+)?(?:above|on\\s+top\\s+of)\\s+(?:the\\s+)?(${SPOT})[\\s.]*$`, 'i'));
  if (match) return { action: 'note', anchor: match[2], text: noteText(match[1]), above: true };
  return unquote(body) ? { action: 'note', text: noteText(body) } : { action: 'note', incomplete: true };
}

// "Write three sentences for question 4" is work to do, not words to copy.
const OWN_WORK = /^(?:(?:your|an?|the|some|one|two|three|four|five|\d+|down|out|in|at\s+least|full|short|complete|brief|own|good|long)\s+)*(?:answers?|sentences?|paragraphs?|words?|names?|response|explanation|reasons?|examples?|ideas?|notes?|lines?|essay)\b|^(?:them|these|something|anything)(?:\s+(?:down|in|out|again))?$/i;

// "Number three is a difficult question", "question two, everyone"
const NOT_ANSWER = /^(?:an?\s+(?!\w+$)|the\s+(?:same|next|last|first|hardest|easiest)|(?:very|really|quite|too|so|not|also|here|there|about|on|in|for|from|at|asking|hard|easy|difficult|tricky|next|wrong|correct|right|fine|done|good|great|finished|missing|different|interesting|important|similar|your|my|his|her|their|what|who|why|how|where|when|which|please|everyone|everybody|class|let['’]?s|look|read|listen|can|could|do|does|did|is|are|it|that|this|we|you|i|he|she|they)\b)/i;

function readAnswer(rest, { n, part, n2, part2 }, { told }) {
  let number = n ?? n2, letter = part ?? part2, text = rest.trim(), page = {};
  const tail = text.match(new RegExp(`[\\s,]+(?:on|from)\\s+page\\s+(${NUMBER})[\\s.!]*$`, 'i'));
  if (tail) { page = { page: toNumber(tail[1]) }; text = text.slice(0, tail.index); }
  if (!number) {
    const match = text.match(new RegExp(`^(.+?)[\\s,]+(?:in(?:to)?|for|on|under|to|beside|next\\s+to|as)\\s+(?:the\\s+)?(?:(?:blank|space|box|line|gap|answer)\\s+)?(?:(?:in|for|of|on|to|under)\\s+)?${QUESTION}`, 'i'));
    if (!match) return null;
    text = match[1]; number = match.groups.n; letter = match.groups.part;
  }
  text = text.split(/[.!?]\s/)[0];
  const quoted = /^\s*["“'‘]/.test(text);
  text = unquote(text.replace(new RegExp(`[\\s,]+${FILLER}$`, 'i'), '')).replace(/^(?:the\s+(?:word|answer|letter)|letter)\s+(?=\S)/i, '').replace(/^["“'‘](.*)["”'’]$/, '$1');
  if (/^(?:that|it|this)(?:\s+(?:answer|down))*$/i.test(text) && !quoted) return { action: 'answer', number: toNumber(number), part: letter?.toLowerCase(), said: true, ...page };
  if (!text || (!quoted && OWN_WORK.test(text)) || (told && !quoted && text.split(/\s+/).length > 12)) return null;
  return { action: 'answer', number: toNumber(number), part: letter?.toLowerCase(), text, ...page };
}

function readLookup(rest) {
  const sentence = rest.split(/[.?!](?:\s|$)/)[0];
  const wantsPicture = /\b(?:picture|photo|image)s?\s+of\b/i.test(sentence);
  const topic = unquote(sentence)
    .replace(/^(?:for\s+)?(?:me\s+|us\s+)?(?:a\s+|an\s+|some\s+|the\s+)?(?:picture|photo|image|diagram|map)s?\s+of\s+/i, '')
    .replace(new RegExp(`[\\s,]+(?:${FILLER}|online|on the internet|on google|on the web)$`, 'i'), '').trim();
  return topic ? { action: 'lookup', topic, wantsPicture } : { action: 'lookup', incomplete: true };
}

const SOUNDS_LIKE = { won: 'one', to: 'two', too: 'two', for: 'four', ate: 'eight' };

/**
 * "Question two, circle B", "circle B in question two", "question two, answer is A": a choice of a printed question.
 * Without a number it is about the question that was talked about last. Null for anything else.
 */
export function readChoice(text) {
  const words = text.trim().replace(/[\s.,!?]+$/, '').replace(new RegExp(`${LET}(?=\\S)`, 'i'), '').replace(new RegExp(`[\\s,]+${FILLER}$`, 'i'), '');
  const which = `(?:question|number)\\s+(?:number\\s+)?(?<n>${NUMBER}|too?|for|won|ate)`;
  const mark = '(?<mark>circle|highlight|underline|mark|tick|choose|pick|select)', letter = '(?:(?:the\\s+)?(?:letter|choice|option|answer)\\s+)?(?<letter>[a-h]|be|bee|see|sea|dee)';
  const found = [
    `(?:(?:in|for|on)\\s+)?${which}[\\s,.:]+(?:(?:and|please|you\\s+can|let[’']?s)\\s+)?${mark}\\s+${letter}`, `${mark}\\s+${letter}[\\s,.]+(?:(?:in|for|on|of|at)\\s+)?${which}`,
    `(?:(?:in|for|on)\\s+)?${which}[\\s,.:]+(?:the\\s+)?(?:correct\\s+|right\\s+)?answer(?:[’']s|\\s+is|\\s+was)?[\\s,:]+(?:(?:letter|choice|option)\\s+)?(?<letter>[a-h])`, `${mark}\\s+${letter}`,
  ].map((body) => words.match(new RegExp(`^${body}$`, 'i'))?.groups).find(Boolean);
  if (!found) return null;
  const { n, mark: how, letter: said } = found, name = said.toLowerCase();
  // "Everyone, choose A" is for the students. "Pick a" may be the start of something else.
  if (/\b(?:every(?:one|body)|class|students?|guys)\b/i.test(text) || (!n && !/^(?:circle|highlight|underline|mark)$/i.test(how))) return null;
  const style = /^(?:highlight|underline)$/i.test(how ?? '') ? how.toLowerCase() : 'circle';
  return { action: 'answer', number: n ? toNumber(SOUNDS_LIKE[n.toLowerCase()] ?? n) : null, text: ({ be: 'b', bee: 'b', see: 'c', sea: 'c', dee: 'd' }[name] ?? name).toUpperCase(), style, ...(how && { onlyChoice: true }) };
}

/** "Write" sounds like "right", and "question four" like "question for". */
function mendAnswers(text) {
  return text
    .replace(/\b(question|number)\s+(won|too?|for|ate)(?=[\s,]+(?:right|write|put|the\s+answer)\b)/gi, (_, word, number) => `${word} ${SOUNDS_LIKE[number.toLowerCase()]}`)
    .replace(new RegExp(`(\\b(?:question|number)\\s+${NUMBER}(?:\\s?[a-h])?[\\s,]+)right\\b(?=\\s+\\S)`, 'gi'), '$1write')
    .replace(new RegExp(`(^|[.!?]\\s+)right\\s+(?!(?:look|let|so|now|we|you|i|go|turn|everyone|everybody|open|who|what|that|this|then|move|read|if|and|the\\s+answer)\\b)(?=[^.!?]*\\b(?:in|for|on)\\s+(?:question|number)\\s+(?:${NUMBER}|\\d+[a-h]\\b))`, 'gi'), '$1write ');
}

/** "Pack of two, highlight line two": "paragraph" is easily misheard before a number. */
const MISHEARD_PARAGRAPH = new RegExp(`(^|[.,!?]\\s+|\\b(?:in|of|highlight|underline|circle)\\s+)(?:pack|para|pair|parrot|barrack|pyro|perry|program|photograph|pair\\s+of\\s+graphs?)(?:\\s+(?:of|or|a|graph))?\\s+(${NUMBER})(?=[\\s,.]+(?:(?:please|now)[\\s,]+)?(?:highlight|underline|circle|lines?|sentences?)\\b)`, 'gi');

/**
 * What a few words on their own may be the start or the rest of, when a teacher pauses in the middle:
 * "Highlight." and "Line 2.", or "Paragraph two." and "Highlight line one."
 * @returns {{cue?: string, place?: string, inner?: boolean}|null} `inner` is true for a line or sentence with no paragraph given.
 */
export function readPiece(text) {
  const words = text.replace(MISHEARD_PARAGRAPH, '$1paragraph $2').trim().replace(/[\s.,!?]+$/, '').replace(/^(?:(?:okay|ok|now|and|so|please|everyone|everybody|then)[\s,]+)+/i, '');
  const cue = words.match(/^(?:(?<high>highly|high\s?lights?|highlighting|hi\s?light)|(?<under>under\s?lin(?:e|es|ing)|underlying))$/i)?.groups;
  if (cue) return { cue: cue.high ? 'Highlight' : 'Underline' };
  if (/^(?:let[’']?s\s+)?focus(?:\s+(?:on|in|at))?(?:\s+the)?$/i.test(words)) return { cue: 'Focus on' };
  if (new RegExp(`^(?:question|number)\\s+${NUMBER}$`, 'i').test(words)) return { place: words, question: toNumber(words.replace(/^\w+\s+/, '')) };
  const marked = words.match(/^(?:highlight|underline|circle)\s+/i);
  const places = readPosition(marked ? words.slice(marked[0].length) : words);
  if (!places) return null;
  const inner = places.every(({ at }) => !at.paragraph);
  return marked ? (inner ? { inner, marked: true } : null) : { place: words, inner };
}

/** "Look at paragraph two" shows it; "look at the word theory" also marks it. */
function attend(what) {
  const [command] = readMark('highlight', '', what, false);
  if (command.incomplete) return { action: 'ignore' };
  return command.place || command.number || !/^(?:(?:the|this|that)\s+)?(?:word|phrase|expression|sentence|part|line)s?\b/i.test(what) ? { ...command, action: 'show', attend: true } : { ...command, attend: true };
}

/** Takes out the sentences about homework, and about what words mean. */
function takeSentences(input, now, spoken) {
  const tasks = [];
  const after = [];
  const others = input.split(/(?<=[.!?])\s+(?=\p{Lu})/u).map((sentence) => {
    const request = readWordRequest(sentence);
    if (request) after.push(request.command);
    return request ? request.before : sentence;
  }).filter((sentence) => {
    if (!sentence) return false;
    const task = readTask(sentence, now);
    if (!task && spoken && isPlan(sentence)) return false;
    if (task) { tasks.push({ action: 'task', ...task }); return false; }
    const layout = readLayout(sentence, { spoken });
    if (layout) { tasks.push(layout); return false; }
    const words = readWordTalk(sentence, { spoken });
    if (words?.action === 'attend') {
      const place = attend(words.what);
      tasks.push(place.action === 'show' && /\bfocus/i.test(sentence) ? { ...place, action: 'spotlight' } : place);
    }
    else if (words) tasks.push(words);
    return !words;
  });
  return { tasks, after, text: others.join(' ') };
}

// ---------- The whole instruction ----------

/**
 * @param {string} input
 * @param {{spoken?: boolean}} [options] Spoken words are full of talk that is not an instruction, so
 *   they also allow for "highlight" being misheard.
 * @returns {{commands: object[], message?: string}} `message` says why there is nothing to do.
 */
export function parseInstruction(input, { spoken = false, now = new Date() } = {}) {
  const mended = spoken ? mendAnswers(input).replace(MISHEARD_PARAGRAPH, '$1paragraph $2') : input;
  // "Undo. Go back to page 6." is two instructions.
  const [first] = mended.match(/^\W*(?:(?:no|oh|oops|okay|ok|sorry|wait|please)[\s,.]+)*undo(?:\s+(?:that|it|this))?(?:[\s,]+please)?\s*(?:[.!,]\s*|\s+and\s+(?:then\s+)?)(?=\S)(?!\w+\s+times?\b|please\b|now\b|(?:the\s+)?last\b)/i) ?? [];
  const picked = readChoice(mended);
  if (picked) return { commands: [picked] };
  // "Go to page two. Question two. Circle B.": in the order in which it was said.
  const said = mended.split(/(?<=[.!?])\s+/);
  if (said.length > 1 && said.length < 12) for (let i = 0; i < said.length; i += 1) {
    const two = i + 1 < said.length && readChoice(`${said[i]} ${said[i + 1]}`), one = two || readChoice(said[i]);
    if (!one) continue;
    const others = [said.slice(0, i), said.slice(i + (two ? 2 : 1))].map((part) => (part.length ? parseInstruction(part.join(' '), { spoken, now }).commands : []));
    return { commands: [...others[0], one, ...others[1]] };
  }
  if (first) return { commands: [{ action: 'undo' }, ...parseInstruction(mended.slice(first.length), { spoken, now }).commands] };
  const { tasks, after, text } = takeSentences(mended.trim(), now, spoken);
  if (tasks.length + after.length && !findVerbs(text).length) return { commands: [...tasks, ...after] };
  const verbs = findVerbs(text);
  if (!verbs.length && spoken) {
    const misheard = text.match(MISHEARD);
    if (misheard && !(/ed$/i.test(misheard[0]) && PAST.test(text.slice(0, misheard.index)))) {
      const rest = text.slice(misheard.index + misheard[0].length);
      const lead = text.slice(0, misheard.index);
      const commands = readMark('highlight', lead, rest, true).filter((c) => c.readings).map((c) => ({ ...c, unsure: true }));
      return { commands };
    }
  }
  if (!verbs.length) {
    return { commands: [], message: 'Start with what to do, such as “highlight”, “underline”, “write ... in question 3”, “write a note”, “go to page” or “look up”.' };
  }

  const commands = [...tasks];
  let refused = false;
  verbs.forEach((verb, i) => {
    const lead = text.slice(i ? verbs[i - 1].end : 0, verb.start);
    if (NEGATED.test(lead)) { refused = true; return; }
    if (spoken && verb.action === 'page' && /^\W*(?:(?:so|and|okay|now)[\s,]+)*(?:what|who|where|why|how|did|does|do\s+you|is|are|was)\b/i.test(text.slice(0, verb.start).split(/[.!?]/).at(-1) + text.slice(verb.start, verb.end))) { refused = true; return; } // "What's on the next page?"
    const rest = text.slice(verb.end, verbs[i + 1]?.start).replace(/[\s,]*\b(?:(?:and|then|also|now|next)[\s,]*)*$/i, '');
    if (['highlight', 'underline', 'circle', 'strike'].includes(verb.action)) commands.push(...readMark(verb.action, lead, rest, spoken).map((command) => (!verb.loose ? command : spoken && ['markParts', 'markAnswer'].includes(command.action) && !/^\W*(?:(?:okay|ok|so|and|now|then|please|also|can\s+you|let['’]?s)[\s,.]+)*$/i.test(lead) ? { action: 'ignore' } : { ...command, loose: true })));
    else if (verb.action === 'recolor') commands.push({ action: 'recolor', color: verb.groups.color.toLowerCase() });
    else if (verb.action === 'erase') { const erase = verb.un ? { action: 'erase', types: [verb.un], ...(/^(?:it|that|this)$/i.test(stripEnds(rest)) ? { last: true } : { about: unquote(rest) }) } : readErase(rest); if (erase) commands.push(erase); }
    else if (verb.action === 'open') { if (stripEnds(rest)) commands.push({ action: 'open', name: stripEnds(rest) }); }
    else if (verb.action === 'symbol') commands.push({ action: 'note', symbol: true, text: { star: '★', asterisk: '★', question: '?', tick: '✓', check: '✓', exclamation: '!' }[verb.groups.symbol.toLowerCase().split(/\s/)[0].replace('checkmark', 'check')], anchor: stripEnds(rest).replace(/^(?:the\s+)?word\s+/i, '') });
    else if (verb.action === 'zoom') commands.push({ action: 'zoom', closer: /in|bigger|larger/i.test(verb.groups.way ?? verb.groups.size) });
    else if (verb.action === 'scroll') commands.push({ action: 'scroll', down: /down/i.test(verb.groups.way) });
    else if (verb.action === 'spotlight') { const [found] = readMark('highlight', '', rest, false); commands.push(found && !found.incomplete ? { ...found, action: 'spotlight', focus: /focus/i.test(text.slice(verb.start, verb.end)) } : { action: 'ignore' }); }
    else if (verb.action === 'restyle') commands.push({ action: 'restyle', style: verb.groups.style.toLowerCase(), ...colorIn(`in ${verb.groups.dye ?? verb.groups.dye2 ?? ''}`) });
    else if (verb.action === 'gist') {
      // "Summarize paragraph two" is for the students, unless the teacher asks the app.
      const asked = !spoken || !FOR_STUDENTS.test(text) && !(verb.bare && /\b(?:let|now)\b/i.test(text)) && (verb.groups.by || /\b(?:can\s+you|(?:for|give|show)\s+(?:me|us|them)|in\s+the\s+margin)\b/i.test(text.slice(verb.start, verb.end)));
      commands.push(asked ? { ...readGist(verb.groups.of ?? 'all'), ...(verb.bare && { bare: true }) } : { action: 'ignore' });
    } else if (['another', 'redo', 'back', 'passage', 'unfocus', 'number'].includes(verb.action)) commands.push({ action: verb.action, ...(verb.action === 'number' && /\bline/i.test(text.slice(verb.start, verb.end)) && { lines: true }) });
    else if (verb.action === 'answer') {
      const answer = readAnswer(rest, verb.groups, { told: verb.told || verb.guess });
      if (answer && !(verb.guess && NOT_ANSWER.test(answer.text ?? 'it'))) commands.push(verb.guess ? { ...answer, guess: true, called: /[,:]/.test(verb.groups.comma) } : answer);
    } else if (verb.action === 'note') {
      const note = readNote(rest, spoken);
      // "Write the main idea next to each paragraph": the app thinks of the words.
      if (/^(?:(?:the|its|their|a|short)\s+)*(?:main\s+ideas?|summary|summaries)$/i.test(note.text ?? '') && /\bparagraphs?\b/i.test(note.anchor ?? '')) { commands.push(spoken && FOR_STUDENTS.test(text) ? { action: 'ignore' } : readGist(note.anchor)); return; }
      // "At the second paragraph, make a note, second body paragraph."
      const at = !note.anchor && ['text', 'blank'].some((key) => note[key]) && lead.match(new RegExp(`\\b(?:at|by|on|for|in|above|over|next\\s+to|beside)\\s+(?:the\\s+)?(?<at>${SPOT})[\\s,.]*$`, 'i'));
      commands.push(at ? { ...note, anchor: at.groups.at, above: true } : note);
    }
    else if (verb.action === 'lookThat') commands.push(spoken && (FOR_STUDENTS.test(text) || /\bcan\s+you\s+look\s+it\b/i.test(text)) ? { action: 'ignore' } : { action: 'lookup', topic: 'that', spoken });
    else if (verb.action === 'lookup') commands.push(readLookup(rest));
    else if (verb.action === 'undo') { const times = verb.groups.times ?? verb.groups.times2; commands.push({ action: 'undo', ...(verb.groups.all && { all: true }), ...(times && { times: toNumber(times) }) }); }
    else {
      const { page, page2, step, step2, step3 } = verb.groups;
      const word = (step ?? step2)?.toLowerCase();
      if (step3) { commands.push({ action: 'page', first: true }); return; }
      commands.push(word ? { action: 'page', step: word === 'next' ? 1 : -1, ...(word !== 'next' && /\bback\b/i.test(text.slice(verb.start, verb.end)) && { back: true }) } : { action: 'page', page: toNumber(page ?? page2) });
    }
  });
  commands.push(...after);
  // "Go to page 2 and highlight..." means the highlight is on page 2.
  commands.forEach((command, i) => {
    const page = commands.slice(0, i).findLast((c) => c.action === 'page')?.page;
    if (command.action === 'answer') command.page ??= page;
    if (page && command.action === 'markParts') for (const part of command.parts) part.scope.page ??= page;
    if (page && ['markWords', 'markIdeas'].includes(command.action) && !command.within) command.scope = { ...command.scope, page: command.scope?.page ?? page };
    if (!page || command.action !== 'mark') return;
    if (command.place) command.place.page ??= page;
    if (command.about) command.about.page ??= page;
    command.readings?.forEach((reading) => { reading.page ??= page; });
  });
  return { commands, message: commands.length ? undefined : refused ? 'That says not to do it, so I left the PDF alone.' : verbs.some(({ action }) => action === 'erase') ? 'I can delete marks, not the words in the PDF. Try “delete all annotations”, “delete the last highlight” or “delete the marks on this page”.' : 'I need the exact words to write, such as: write “lungs” in question 3.' };
}
