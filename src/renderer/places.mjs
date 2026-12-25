// Finds sentences and paragraphs by where they are: the next one, the whole of this one, the title.

import { paragraphs, sentences, withPunctuation } from './match.mjs';

export function unitsOf(text, page, kind) {
  const blocks = paragraphs(text, page);
  return kind === 'paragraph' ? blocks : blocks.flatMap((block) => sentences(text, block));
}

/** The sentence or paragraph some steps away from a range. It may be on the next page. */
export function neighbour({ text, pages }, range, steps, kind) {
  const all = pages.flatMap((page) => unitsOf(text, page, kind));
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
