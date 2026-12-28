// Finds sentences and paragraphs by where they are: the next one, the whole of this one, the title.

import { paragraphs, sentences, withPunctuation } from './match.mjs';

/** The printed lines in a stretch of text, from top to bottom. */
export function linesOf({ pieces }, range) {
  const lines = [];
  let last = null;
  for (const piece of pieces) {
    if (piece.end <= range.start) continue;
    if (piece.start >= range.end) break;
    const start = Math.max(piece.start, range.start), end = Math.min(piece.end, range.end);
    // A raised "2nd" or a word that leans a little on a scan is still on the same line; a line further left is a new one.
    const near = last && last.page === piece.page && Math.abs(last.base - piece.base) < Math.max(last.height, piece.height) * 0.5 && piece.left > last.left - piece.height;
    if (near) lines.at(-1).end = end; else lines.push({ start, end });
    if (!near || piece.height >= last.height * 0.8) last = { ...piece, left: near ? last.left : piece.left };
  }
  return lines;
}

// "Read the passage and choose the best answer" and "3. What does..." are not paragraphs of the passage.
export const TASK = /^\s*(?:(?:read|look|listen|write|choose|circle|match|answer|complete|fill|check|underline|find|talk|discuss|work|use|put|circle|number|label|draw|tick|correct|rewrite)\b|\(?\d{1,2}\s*[.)]\s|[A-H]\s?[.)]\s|directions?\b|instructions?\b|key\s+(?:words?|vocabulary)\b|vocabulary\b)/i;

const isCapitals = (block) => { const letters = block.match(/\p{L}/gu) ?? []; return letters.length > 3 && letters.filter((letter) => letter !== letter.toLowerCase()).length > letters.length * 0.7; };

/** Text in capitals, or spaced out letter by letter: "E S S A Y 1 6". */
const isSpaced = (block) => { const words = block.trim().split(/\s+/); return !/\p{L}/u.test(block) || words.filter((word) => word.length === 1).length > words.length / 2; };
const isFurniture = (block) => isSpaced(block) || isCapitals(block);

/** Headings, blue labels in capitals and page footers: printed around a passage, but not part of it. */
export function isLabel(block, next = '') {
  const words = block.trim().split(/\s+/);
  if (isFurniture(block)) return true;
  if (words.length > 25) return false;
  const long = words.filter((word) => /^\P{L}*\p{L}{4,}/u.test(word));
  const titled = words.length <= 15 && long.length > 1 && long.every((word) => /^\P{L}*\p{Lu}/u.test(word)); // "Cooking at Home or Eating Out?"
  if (titled) return words.length > 4 || !/[!?]$/.test(block.trim()) || (/\?$/.test(block.trim()) && !/[,“”"]/.test(block) && next.split(/\s+/).length > 25); // "Hello, Maria!" is talk
  return !/[.!?:;,…—)]["'”’)\d]*$/.test(block.trim()) && !/[.!?,]["”’]/.test(block);
}

/** A short line right above a paragraph, that names it. */
const isHeadingOf = (block, next = '') => { const count = block.trim().split(/\s+/).length; return count <= 10 && !/[.,;:]\s*$/.test(block) && /^\W*[\p{Lu}\d]/u.test(block) && next.split(/\s+/).length > 20 && isLabel(block, `${next} ${'word '.repeat(6)}`); };

/** The headings inside a page's passage, each with the numbers of the paragraphs under it. */
export function sectionsOf(text, page) {
  const counted = countedParagraphs(text, page);
  const found = [];
  let from = page.start;
  for (const block of text.slice(page.start, page.end).split('\n\n')) {
    const start = from + block.length - block.trimStart().length, title = block.trim();
    from += block.length + 2;
    const at = counted.findIndex((range) => range.start >= start + title.length);
    if (!title || at < 0 || counted.some((range) => range.start < start + title.length && range.end > start)) continue;
    if (isHeadingOf(title, text.slice(counted[at].start, counted[at].end))) found.push({ title: title.replace(/\s+/g, ' '), at });
  }
  return found.map(({ title, at }, i) => ({ title, paragraphs: Array.from({ length: Math.max(0, (found[i + 1]?.at ?? counted.length) - at) }, (_, n) => at + n + 1) })).filter(({ paragraphs }) => paragraphs.length);
}

/** The paragraphs people count: those of the passage, if there is one. */
export function countedParagraphs(text, page) {
  const all = paragraphs(text, page).map((range) => {
    // A label in capitals, printed close above the text, comes out as its first line.
    for (let { start, end } = range; ;) {
      const line = text.slice(start, end).match(/^[^\n]*\n\s*/)?.[0];
      if (!line || !isCapitals(line)) return { ...range, start };
      start += line.length;
    }
  });
  // Only what is printed above the first real paragraph, or a footer below the last, is left out.
  const words = ({ start, end }) => text.slice(start, end);
  const isList = (range) => (words(range).match(/^\s*\(?\d{1,2}\s*[.)]\s.{3,120}\?\s*$/gm) ?? []).length > 1; // questions printed close together
  const long = (range) => words(range).split(/\s+/).length > 45 && !isList(range);
  // "1. Many students carry heavy backpacks. They..." is a paragraph with a number, unless the page has a passage without numbers.
  const NUMBER = /^\s*\(?\d{1,2}\s*[.)]\s/;
  const numbered = all.some((range) => words(range).split(/\s+/).length > 25 && !TASK.test(words(range))) ? [] : all.filter((range) => NUMBER.test(words(range)) && !/\?["”’)]*\s*$/.test(words(range)));
  const told = numbered.filter((range) => { const said = words(range).replace(NUMBER, ''); return said.split(/\s+/).length >= 12 && !/_{3}|…|\s[a-e]\s?[.)]\s/i.test(said) && !TASK.test(said) && !/^(?:explain|describe|name|list|compare|why|how|what)\b/i.test(said); });
  // Each exercise starts at 1 again, and is judged on its own.
  const runs = [];
  for (const range of numbered) if (!runs.length || /^\s*\(?1\s*[.)]/.test(words(range))) runs.push([range]); else runs.at(-1).push(range);
  const isNumbered = (range) => runs.some((run) => run.includes(range) && run.filter((one) => told.includes(one)).length > run.length / 2);
  const others = all.filter((range) => long(range) || isNumbered(range) || !TASK.test(words(range)));
  const isReal = (range, i) => !isLabel(words(range), others[i + 1] && words(others[i + 1]));
  const first = others.findIndex((range, i) => isReal(range, i) || words(range).trim().split('\n').length > 2);
  const kept = others.filter((range, i) => (i >= first && !isFurniture(words(range))) || (first < 0 && !isFurniture(words(range))));
  // "How Much Is Enough?" between two paragraphs is the heading of the second one.
  const body = kept.filter((range, i) => !isHeadingOf(words(range), kept[i + 1] && words(kept[i + 1])));
  if (body.length) return body;
  return (others.length ? others : all).filter((range) => !isSpaced(words(range)));
}

/**
 * The places that counting leads to. @param at Spans such as {paragraph: [[1, 1]], line: [[2, 3]]}; -1 is the last.
 * @returns {{ranges?: object[], message?: string}}
 */
export function placesAt(read, page, at, here) {
  const pick = (list, spans, name, where) => {
    if (!list.length) return { message: "I couldn't find a passage on this page." };
    const ranges = [];
    for (const span of spans) {
      const [a, b] = span.map((i) => (i < 0 ? list.length + i : i)).sort((x, y) => x - y);
      if (!list[a] || !list[b]) return { message: `${where} has only ${list.length} ${name}${list.length === 1 ? '' : 's'}.` };
      ranges.push({ start: list[a].start, end: list[b].end });
    }
    return { ranges };
  };
  let blocks = countedParagraphs(read.text, page);
  if (at.paragraph === 'here') blocks = here ? [here] : [];
  else if (at.paragraph) {
    const chosen = pick(blocks, at.paragraph, 'paragraph', 'This page');
    if (chosen.message || !(at.line || at.sentence)) return chosen;
    blocks = chosen.ranges;
  }
  const kind = at.line ? 'line' : 'sentence';
  const units = (block) => (at.line ? linesOf(read, block) : sentences(read.text, block));
  if (!at.paragraph) return pick(blocks.flatMap(units), at[kind], kind, 'The text on this page');
  const results = blocks.map((block) => pick(units(block), at[kind], kind, 'That paragraph'));
  return results.find(({ message }) => message) ?? { ranges: results.flatMap(({ ranges }) => ranges) };
}

export function unitsOf(text, page, kind) {
  const blocks = paragraphs(text, page);
  return kind === 'paragraph' ? blocks : blocks.flatMap((block) => sentences(text, block));
}

/** The sentence or paragraph some steps away from a range. It may be on the next page. */
export function neighbour(read, range, steps, kind) {
  const { text, pages } = read;
  const all = pages.flatMap((page) => (kind === 'line' ? linesOf(read, page) : unitsOf(text, page, kind)));
  let at = all.findIndex((unit) => range.start < unit.end && range.start >= unit.start);
  if (at < 0) { // in a heading or a label: count from the unit that follows
    at = all.findIndex((unit) => unit.start >= range.start);
    if (at < 0) return null;
    if (steps > 0) steps--;
  } else if (steps > 0) while (all[at + 1] && all[at].end < range.end) at++; // after a mark that covers several
  return all[at + steps] ?? null;
}

const SERIES = /^\W*(?:unit|chapter|lesson|session|week|day|part|reading|set|level|step|test)\s*(?:\d+|[a-z])?\W*$/i;
/** The title of the page's passage: the heading in the largest letters above it, and the nearest one if several are as large. */
export function titleOf({ text, pieces }, page) {
  let from = page.start;
  const blocks = text.slice(page.start, page.end).split('\n\n').map((block) => {
    const start = from + block.length - block.trimStart().length;
    from += block.length + 2;
    return { start, end: start + block.trim().length, words: block.trim() };
  }).filter(({ words }) => /\p{L}{2}/u.test(words));
  const counted = countedParagraphs(text, page), count = ({ start, end }) => text.slice(start, end).split(/\s+/).length;
  const size = ({ start, end }) => Math.max(0, ...pieces.filter((piece) => piece.start < end && piece.end > start).map((piece) => piece.height));
  const first = counted.find(({ start, end }) => !isLabel(text.slice(start, end)));
  const headings = blocks.filter(({ start, words }) => (!first || start < first.start) && words.split(/\s+/).length <= 25 && !TASK.test(words) && !SERIES.test(words) && isLabel(words, first && text.slice(first.start, first.end)) && !isSpaced(words) && words.split(/\s+/).some((word) => word.length > 1));
  // A blue label in capitals can be a little larger than the title under it. Without a passage, the top label names the page.
  const largest = Math.max(0, ...headings.map(size));
  const titles = headings.filter((block) => !isCapitals(block.words) && size(block) >= largest * 0.85);
  const passage = counted.some((block) => count(block) > 25);
  const best = (titles.length ? titles : headings).reduce((top, block) => (!top || size(block) >= size(top) * (titles.length || passage ? 0.97 : 1.03) ? block : top), null);
  return best && withPunctuation(text, { start: best.start, end: best.end });
}
