// Reads places given by counting: "paragraph 2, line 3", "lines 2 to 4 of the last paragraph", "the third line from the bottom".

import { NUMBER, ORDINALS, toNumber } from './numbers.mjs';

const UNIT = '(?:paragraph|sentence|line)s?';
const NTH = `(?:(?:(?:second|third)[\\s-]+(?:to|from)[\\s-]+(?:the\\s+)?|next[\\s-]+to[\\s-]+)last|${ORDINALS.join('|')}|\\d+(?:st|nd|rd|th)|last|final|top|bottom)`;
const TO = '(?:\\s*[-–]\\s*|\\s+(?:to|through|until|till|up\\s+to)\\s+)';
const AND = '(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+)';
const FROM = '(?:\\s+(?:up\\s+)?from\\s+the\\s+(?<from>bottom|end|top|start|beginning))?';
const ITEMS = [
  new RegExp(`^(?:the\\s+)?(?<end>first|last|top|bottom|final)\\s+(?<count>${NUMBER})\\s+(?<unit>${UNIT})\\b`, 'i'),
  new RegExp(`^(?:the\\s+)?(?<nths>${NTH}(?:(?:${AND}|${TO})(?:the\\s+)?${NTH})*)\\s+(?<unit>${UNIT})\\b${FROM}`, 'i'),
  new RegExp(`^(?:the\\s+)?(?<unit>paragraph|sentence|line)s?\\s+(?:numbers?\\s+)?(?<nums>${NUMBER}(?:(?:${AND}|${TO})(?:the\\s+)?(?:\\k<unit>s?\\s+)?${NUMBER})*)${FROM}`, 'i'),
  /^(?:(?<same>the\s+same|this|that)\s+|the\s+)?(?<here>paragraph)\b(?!\s+(?:about|that|which|where|on|with)\b)/i,
  new RegExp(`^(?:on\\s+)?page\\s+(?<page>${NUMBER})`, 'i'),
  /^(?:(?:the|this|that)\s+)?(?:whole\s+)?(?<rest>page|passage|text|story|reading|article)\b/i,
];
const JOIN = /^(?:[\s,.;:]+(?:(?:and|then|also|but|plus)\s+)?|\s*&\s*)(?:(?:in|of|on|from|at|inside|within)\s+)?(?:the\s+(?=\d|paragraph|line|sentence))?/i;
const CLOSING = /^[\s,.!?]*(?:please|now|everyone|everybody|class|for\s+me|here|too|as\s+well|okay|ok)?[\s,.!?]*$/i;

const unitName = (text) => text.toLowerCase().replace(/s$/, '');
function indexOfNth(text) {
  const nth = text.toLowerCase().replace(/[\s-]+/g, ' ');
  if (/last|final|bottom/.test(nth)) return /^(?:second|next)/.test(nth) ? -2 : /^third/.test(nth) ? -3 : -1;
  if (nth === 'top') return 0;
  return /^\d/.test(nth) ? parseInt(nth, 10) - 1 : ORDINALS.indexOf(nth);
}
/** "2, 4 to 6" as spans of places counted from 0: [[1, 1], [3, 5]]. */
function spansOf(text, one, toIndex) {
  const parts = [...text.matchAll(new RegExp(`(?<how>^|${AND}|${TO})(?:the\\s+)?(?:${UNIT}\\s+)?(?<at>${one})`, 'giy'))];
  const spans = [];
  for (const { groups: { how, at } } of parts) {
    const index = toIndex(at);
    if (spans.length && new RegExp(`^${TO}$`, 'i').test(how)) spans.at(-1)[1] = index; else spans.push([index, index]);
  }
  return spans;
}

/** Speech recognition writes "paragraph to line three" for "paragraph two, line three". */
const mend = (text) => text.replace(/\b(paragraph|line|sentence)\s+(to|too)(?=\s*[,.]?\s*(?:(?:paragraph|line|sentence)\b|$))/gi, '$1 two').replace(/\b(paragraph|line|sentence)\s+for(?=\s*[,.]?\s*(?:(?:paragraph|line|sentence)\b|$))/gi, '$1 four');

/**
 * @param {string} text Only the place, such as "paragraph 2, line 3 on page 4".
 * @returns {{at: object, page?: number}[]|null} Each `at` has spans for `paragraph`, `sentence` or `line`. `paragraph` may be "here".
 */
export function readPosition(text) {
  let left = mend(text).trim().replace(/^[\s,.:]+/, '').replace(/^(?:all\s+of\s+|the\s+whole\s+(?:of\s+)?|(?:from\s+)(?=\D*\d*\D*\bto\b))/i, '').replace(/^(?:in|on|at)\s+/i, '');
  const found = [{}];
  let page;
  for (;;) {
    const match = ITEMS.map((pattern) => left.match(pattern)).find(Boolean);
    if (!match) return null;
    const { unit, end, count, nths, nums, from, here, same, page: number } = match.groups;
    if (number) page = toNumber(number);
    else if (here && !same && !found.at(-1).line && !found.at(-1).sentence) return null; // "the paragraph" alone is read elsewhere
    else if (here) found.at(-1).paragraph = 'here';
    else if (unit) {
      let spans = end ? (/first|top/i.test(end) ? [[0, toNumber(count) - 1]] : [[-toNumber(count), -1]])
        : nths ? spansOf(nths, NTH, indexOfNth) : spansOf(nums, NUMBER, (value) => toNumber(value) - 1);
      if (/bottom|end/i.test(from ?? '')) spans = spans.map(([a, b]) => [-b - 1, -a - 1]);
      if (spans.some(([a, b]) => Number.isNaN(a + b))) return null;
      const name = unitName(unit);
      if (found.at(-1)[name]) found.push({}); // "line 3 and line 5"
      found.at(-1)[name] = spans;
    }
    left = left.slice(match[0].length);
    if (CLOSING.test(left)) break;
    const join = left.match(JOIN);
    if (!join?.[0]) return null;
    left = left.slice(join[0].length);
  }
  if (!found[0].paragraph && !found[0].sentence && !found[0].line) return null;
  // "Line 3 and line 5 of paragraph 2" means paragraph 2 both times.
  for (const [i, at] of found.entries()) if (!at.paragraph && (at.line || at.sentence)) { const other = found.slice(0, i).findLast((o) => o.paragraph) ?? found.slice(i + 1).find((o) => o.paragraph); if (other) at.paragraph = other.paragraph; }
  return found.map((at) => ({ at, ...(page && { page }) }));
}

const START = new RegExp(`(?:\\b(?:in|on|of|from|at|inside|within)\\s+)?(?:\\bthe\\s+)?(?:\\b${UNIT}\\s+(?:numbers?\\s+)?(?:${NUMBER}|to\\b|too\\b|for\\b)|\\b${NTH}\\s+(?:${NUMBER}\\s+)?${UNIT}\\b)`, 'gi');

/** Splits "the word frog in paragraph 2, line 1" into the words and the place at its end. */
export function splitPosition(text) {
  for (const { index } of text.matchAll(START)) {
    const places = readPosition(text.slice(index));
    if (places) return { words: text.slice(0, index).replace(/[\s,:]+$/, ''), places };
  }
  return null;
}

/** "Line 3 of paragraph 2" */
export function sayPosition({ paragraph, sentence, line }) {
  const nth = (i) => (i === -1 ? 'the last' : i < 0 ? `${-i} from the end` : String(i + 1));
  const say = (name, spans) => {
    if (spans === 'here') return `that ${name}`;
    const several = spans.length > 1 || spans[0][0] !== spans[0][1];
    if (!several && spans[0][0] === -1) return `the last ${name}`;
    if (spans.length === 1 && spans[0][1] === -1) return `the last ${-spans[0][0]} ${name}s`;
    return `${name}${several ? 's' : ''} ${spans.map(([a, b]) => (a === b ? nth(a) : `${nth(a)} to ${nth(b)}`)).join(' and ')}`;
  };
  return [line && say('line', line), !line && sentence && say('sentence', sentence), paragraph && say('paragraph', paragraph)].filter(Boolean).join(' of ');
}
