// Puts the lines of a scanned page in reading order.

/** True for a line that begins further right than those around it, after a finished sentence: many books start paragraphs that way. */
export function startsIndented(lines, n) {
  if (!n || !ends(lines[n - 1])) return false;
  const left = (i) => lines[i]?.words[0].bbox.x0;
  const near = [n + 1, n - 1].find((i) => lines[i] && Math.abs(left(i) - left(n)) < lines[n].height * 5);
  const indent = near === undefined ? 0 : left(n) - left(near);
  // The line above may start a paragraph of its own.
  const plain = n < 2 || left(n) - Math.min(left(n - 1), left(n - 2)) > lines[n].height * 0.4;
  return indent > lines[n].height * 0.4 && plain;
}

/**
 * Puts two columns that were read straight across back in order: the left one, then the right one.
 * Each line is { words, baseline, height, first }, in the order they were read.
 */
export function inColumns(lines) {
  const out = [];
  for (let i = 0; i < lines.length;) {
    const run = columnsFrom(lines, i);
    if (!run) { out.push(lines[i]); i += 1; continue; }
    const { end, middle } = run;
    const side = (keep) => lines.slice(i, end).map((line) => ({ ...line, words: line.words.filter(({ bbox }) => keep((bbox.x0 + bbox.x1) / 2)), first: false })).filter(({ words }) => words.length);
    const [left, right] = [side((x) => x < middle), side((x) => x > middle)];
    left[0].first = true;
    right[0].first = ends(left.at(-1));
    out.push(...left, ...right);
    i = end;
  }
  return out;
}

const ends = ({ words }) => /[.!?:]["'”’)]*$/.test(words.at(-1).text);

/** The lines from `start` that have one clear gap down the middle with real sentences on both sides of it. */
function columnsFrom(lines, start) {
  const spaces = ({ words, height }) => words.slice(1).map(({ bbox }, i) => [words[i].bbox.x1, bbox.x0]).filter(([from, to]) => to - from > height * 0.8);
  for (const [from, to] of spaces(lines[start])) {
    let [low, high] = [from, to];
    let end = start + 1;
    let both = 1;
    for (; end < lines.length; end += 1) {
      const line = lines[end];
      if (line.baseline.y0 - lines[end - 1].baseline.y0 > line.height * 4) break;
      const [x0, x1] = [line.words[0].bbox.x0, line.words.at(-1).bbox.x1];
      if (x1 < high || x0 > low) { low = Math.max(low, x1 < high ? x1 : low); high = Math.min(high, x0 > low ? x0 : high); if (high - low < line.height * 0.6) break; continue; }
      const gap = spaces(line).find(([a, b]) => Math.min(b, high) - Math.max(a, low) > line.height * 0.6);
      if (!gap) break;
      [low, high] = [Math.max(low, gap[0]), Math.min(high, gap[1])];
      both += 1;
    }
    if (both < 3) continue;
    const middle = (low + high) / 2;
    const words = lines.slice(start, end).flatMap((line) => line.words);
    const left = words.filter(({ bbox }) => bbox.x1 <= middle);
    const right = words.filter(({ bbox }) => bbox.x0 >= middle);
    const wide = (some) => Math.max(...some.map(({ bbox }) => bbox.x1)) - Math.min(...some.map(({ bbox }) => bbox.x0));
    // A list of words beside their meanings is read across, so both sides must look like running text.
    const alike = Math.min(wide(left), wide(right)) > Math.max(wide(left), wide(right)) * 0.6;
    if (alike && Math.min(left.length, right.length) >= both * 3.5) return { end, middle };
  }
  return null;
}
