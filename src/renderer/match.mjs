// Finds words in the PDF's text, allowing for small mistakes.

const SINGLE_CHAR_WORD = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
const WORD_CHAR = /[\p{L}\p{N}]/u;
const FAR = 1e6;

/**
 * Reduces text to lowercase letters and digits. `at[i]` is where letter i came from in `text`;
 * `starts` and `ends` mark the first and last letter of each word.
 */
export function normalize(text) {
  const chars = [], at = [], starts = [], ends = [];
  let inWord = false;
  const endWord = () => { if (inWord) ends[chars.length - 1] = true; inWord = false; };
  for (let i = 0; i < text.length;) {
    const source = String.fromCodePoint(text.codePointAt(i));
    const letters = /^[a-z0-9]$/.test(source) ? [source]
      : [...source.normalize('NFKD').toLowerCase()].filter((c) => WORD_CHAR.test(c));
    if (letters.length) {
      const alone = SINGLE_CHAR_WORD.test(source);
      if (alone) endWord();
      for (const letter of letters) {
        starts.push(!inWord); ends.push(false);
        chars.push(letter); at.push(i);
        inWord = true;
      }
      if (alone) endWord();
    } else if (/^[-\u00ad\u2010]$/.test(source) && /^.[ \t]*\n(?!\n)\s*\p{Ll}/u.test(text.slice(i, i + 12))) {
      i += text.slice(i, i + 12).match(/^.[ \t]*\n\s*/)[0].length; // a word split across two lines
      continue;
    } else if (!/['’\u00ad\p{M}]/u.test(source)) {
      endWord();
    }
    i += source.length;
  }
  endWord();
  return { chars, at, starts, ends, codes: Int32Array.from(chars, (c) => c.codePointAt(0)) };
}

export function allowedMistakes(length) {
  if (length <= 4) return 0;
  if (length <= 8) return 1;
  return Math.floor(length * (length < 20 ? 0.25 : 0.3));
}

/**
 * Best places for `target` in a normalized document: whole words only, fewest wrong letters.
 * @returns {{mistakes: number, letters: number, ranges: Array<{start: number, end: number}>} | null}
 *   Ranges are positions in the original text, end exclusive. All of them are equally good.
 */
export function findText(doc, target, inRange = () => true, limit = Infinity) {
  const wanted = normalize(target).codes;
  const m = wanted.length;
  let best = Math.min(allowedMistakes(m), limit);
  if (!m || best < 0) return null;
  let hits = [];

  // Edit distance of `wanted` against every stretch of the document that starts at a word.
  let cost = new Int32Array(m + 1).fill(FAR), nextCost = new Int32Array(m + 1);
  let from = new Int32Array(m + 1).fill(-1), nextFrom = new Int32Array(m + 1);
  const { codes, starts, ends, at } = doc;
  for (let j = 0; j < codes.length; j++) {
    const code = codes[j];
    if (starts[j]) for (let i = 0; i <= m && i < cost[i]; i++) { cost[i] = i; from[i] = j; }
    nextCost[0] = FAR; nextFrom[0] = -1;
    for (let i = 1; i <= m; i++) {
      let c = cost[i - 1] + (wanted[i - 1] === code ? 0 : 1), f = from[i - 1];
      if (cost[i] + 1 < c) { c = cost[i] + 1; f = from[i]; }
      if (nextCost[i - 1] + 1 < c) { c = nextCost[i - 1] + 1; f = nextFrom[i - 1]; }
      nextCost[i] = c; nextFrom[i] = f;
    }
    [cost, nextCost] = [nextCost, cost];
    [from, nextFrom] = [nextFrom, from];
    if (ends[j] && cost[m] <= best) {
      const hit = { first: from[m], last: j, start: at[from[m]], end: at[j] + 1 };
      if (inRange(hit)) {
        if (cost[m] < best) hits = [];
        best = cost[m];
        hits.push(hit);
      }
    }
  }
  if (!hits.length) return null;

  // Equally good hits can overlap; keep the one closest in length to what was asked for.
  const ranges = [];
  const off = (h) => Math.abs(h.last - h.first + 1 - m);
  for (const hit of hits) {
    const last = ranges.at(-1);
    if (last && hit.first <= last.last) { if (off(hit) < off(last)) ranges[ranges.length - 1] = hit; }
    else ranges.push(hit);
  }
  return { mistakes: best, letters: m, ranges: ranges.map(({ start, end }) => ({ start, end })) };
}

/**
 * Tries every reading of an instruction and returns the one that explains the most words.
 * @param rangesOfPage Gives the text ranges that a page number can mean.
 * @param shown The pages on the screen. Without a page number, words are only looked for there.
 */
export function findBestReading(doc, readings, rangesOfPage, shown) {
  let best = null, bestWorth = 0;
  const namesPage = readings.some((reading) => reading.page);
  const lengthOf = (reading) => normalize(reading.target).codes.length;
  for (const reading of [...readings].sort((a, b) => lengthOf(b) - lengthOf(a))) {
    const letters = lengthOf(reading);
    if (letters < bestWorth) break; // even a perfect match would explain less
    let inRange;
    const pages = reading.page ? rangesOfPage(reading.page) : shown;
    if (pages) {
      if (!pages.length) continue;
      inRange = (hit) => pages.some((page) => hit.start >= page.start && hit.start < page.end);
    }
    // If "on page 2" could be meant as a page, only ignore that when the words match exactly.
    // Part of what was said must fit well, or any chat would match something.
    const limit = namesPage && !reading.page ? 0 : reading.partial ? Math.floor(letters * 0.15) : Infinity;
    const found = findText(doc, reading.target, inRange, limit);
    if (!found) continue;
    const worth = letters - 3 * found.mistakes;
    if (worth > bestWorth) { best = { ...found, reading }; bestWorth = worth; }
  }
  return best;
}

/** Includes the full stop, or a closing quote or bracket, that directly follows the match. */
export function withPunctuation(text, { start, end }) {
  return { start, end: end + text.slice(end, end + 8).match(/^[.,!?;:"'”’)\]]*/)[0].length };
}

const SENTENCE_END = /(?<!\b(?:Mr|Mrs|Ms|Dr|St|vs|etc|e\.g|i\.e))[.!?]["'”’)\]]*(?=\s|$)|\n\n/g;

/** Grows a match to the sentence around it. A blank line always ends a sentence. */
export function wholeSentence(text, { start, end }) {
  const near = Math.max(0, start - 3000);
  let from = near;
  for (const m of text.slice(near, start).matchAll(SENTENCE_END)) from = near + m.index + m[0].length;
  const after = text.slice(end, end + 3000);
  const [stop] = after.matchAll(SENTENCE_END);
  let to = stop ? end + stop.index + (stop[0] === '\n\n' ? 0 : stop[0].length) : end + after.trimEnd().length;
  while (/\s/.test(text[from]) && from < start) from++;
  return { start: from, end: to };
}

/** A rough match of most of a sentence means the whole sentence. */
export function mostOfSentence(text, range) {
  const whole = wholeSentence(text, range);
  return range.end - range.start >= (whole.end - whole.start) * 0.6 ? whole : withPunctuation(text, range);
}

function trimRange(text, start, end) {
  while (start < end && /\s/.test(text[start])) start++;
  while (end > start && /\s/.test(text[end - 1])) end--;
  return { start, end };
}

/** The paragraphs of a page: blocks of running text, without headings and page numbers. */
export function paragraphs(text, { start, end }) {
  const found = [];
  let from = start;
  for (const block of text.slice(start, end).split('\n\n')) {
    const range = trimRange(text, from, from + block.length);
    const words = text.slice(range.start, range.end).split(/\s+/).length;
    if (words >= 8 || (words >= 4 && /[.!?]["'”’)]*$/.test(text.slice(range.start, range.end)))) found.push(range);
    from += block.length + 2;
  }
  return found;
}

export function sentences(text, { start, end }) {
  const found = [];
  let from = start;
  for (const m of text.slice(start, end).matchAll(SENTENCE_END)) {
    const range = trimRange(text, from, start + m.index + m[0].length);
    if (range.end > range.start) found.push(range);
    from = start + m.index + m[0].length;
  }
  const rest = trimRange(text, from, end);
  if (rest.end > rest.start) found.push(rest);
  return found;
}

/** Finds "the second paragraph" or "the last sentence of paragraph one" on a page. */
export function findPlace(text, page, { kind, index, paragraph }, blocks = paragraphs(text, page)) {
  const pick = (list, i) => list.at(i) ?? null;
  if (kind === 'paragraph') return pick(blocks, index);
  if (paragraph !== null && paragraph !== undefined) {
    const block = pick(blocks, paragraph);
    return block && pick(sentences(text, block), index);
  }
  return pick(blocks.flatMap((block) => sentences(text, block)), index);
}
