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
const TASK = /^\s*(?:(?:read|look|listen|write|choose|circle|match|answer|complete|fill|check|underline|find|talk|discuss|work|use|put|circle|number|label|draw|tick|correct|rewrite)\b|\(?\d{1,2}\s*[.)]\s|[A-H][.)]\s|directions?\b|instructions?\b)/i;

/** The paragraphs people count: those of the passage, if there is one. */
export function countedParagraphs(text, page) {
  const all = paragraphs(text, page);
  const passage = all.filter(({ start, end }) => { const words = text.slice(start, end); return !TASK.test(words) || words.split(/\s+/).length > 45; });
  return passage.length ? passage : all;
}

/**
 * The places that counting leads to. @param at Spans such as {paragraph: [[1, 1]], line: [[2, 3]]}; -1 is the last.
 * @returns {{ranges?: object[], message?: string}}
 */
export function placesAt(read, page, at, here) {
  const pick = (list, spans, name, where) => {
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

export function titleOf(text, page) {
  const first = text.slice(page.start, page.end).split('\n\n').find((block) => /\p{L}{2}/u.test(block));
  if (!first || first.trim().split(/\s+/).length > 25) return null;
  const start = text.indexOf(first.trim(), page.start);
  return withPunctuation(text, { start, end: start + first.trim().length });
}
