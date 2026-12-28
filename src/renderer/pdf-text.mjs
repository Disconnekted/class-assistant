// Reads the text of a PDF and works out where on the page each piece of it sits.

const ASCENT = 0.88, DESCENT = 0.22; // how far a highlight reaches above and below the baseline
const measure = document.createElement('canvas').getContext('2d');

/** @param {Map<number, object>} [known] What each page says, by page number. Filled in here, and by the scan reader. */
export async function readText(pdf, known = new Map()) {
  let text = '';
  const pieces = []; // {start, end, page, item, family, dir, base, left} for each run of text, in order
  const pages = [];
  const printed = []; // page numbers printed at the top or bottom, as {page, number}
  for (let number = 1; number <= pdf.numPages; number++) {
    const page = await pdf.getPage(number);
    const [, y0, , y1] = page.view;
    if (!known.has(number)) known.set(number, await page.getTextContent());
    const { items, styles } = known.get(number);
    const spacing = usualSpacing(items), fonts = lineFonts(items);
    const start = text.length;
    const firstPiece = pieces.length;
    let previous = null, line = null;
    for (const item of items) {
      if (item.str === undefined) continue;
      if (item.str.trim()) {
        if (previous && (item.newBlock ?? (startsNewBlock(previous, item, line, spacing(item), text) || headingEnds(previous, item, fonts)))) text = `${text.trimEnd()}\n\n`;
        if (!previous || Math.abs(previous.transform[5] - item.transform[5]) > (item.height || 1) * 0.5) line = item;
        pieces.push(place(item, styles?.[item.fontName]?.fontFamily, number, text.length));
        previous = item;
        const height = (item.transform[5] - y0) / (y1 - y0);
        if (/^\s*[-–—]?\s*\d{1,4}\s*[-–—]?\s*$/.test(item.str) && (height < 0.12 || height > 0.88)) {
          printed.push({ page: number, number: Number(item.str.replace(/\D/g, '')) });
        }
      }
      text += item.str;
      if (item.hasEOL) text += '\n';
    }
    pages.push({ start, end: text.length, firstPiece, endPiece: pieces.length });
    text += '\n';
  }
  return { text, pieces, pages, offset: printedOffset(printed), labels: await pdf.getPageLabels().catch(() => null) };
}

function place(item, family, page, start) {
  const [a, b, , , x, y] = item.transform;
  const length = Math.hypot(a, b) || 1;
  const dir = [a / length, b / length];
  // Positions along the line and across it, so that rotated text works too.
  return {
    start, end: start + item.str.length, page, item, family: family || 'sans-serif', dir,
    left: x * dir[0] + y * dir[1], base: -x * dir[1] + y * dir[0], height: item.height || length,
  };
}

/**
 * The usual distance between the lines of a paragraph, for each piece of text on a page. A line that begins with a small letter
 * goes on from the line above it, so the distances there are the sure ones, and the nearest of them count: a passage can be
 * printed wider than its questions. Without any, it is the smallest distance that comes up often: a page with short paragraphs
 * has as many gaps between them as inside them.
 * @returns {(item: object) => number}
 */
function usualSpacing(items) {
  const gaps = []; // {at, size, gap, sure}
  const alike = (a, b) => Math.abs(a - b) <= Math.max(a, b) * 0.08; // a scan has letters of many sizes
  // How wide the line is that each piece stands on. The words of a list begin small too, but their lines are short.
  const lines = new Map();
  let last = null, line = null;
  for (const item of items) {
    if (!item.str?.trim()) continue;
    if (!last || Math.abs(last.transform[5] - item.transform[5]) > item.height * 0.5) line = { wide: 0 };
    line.wide += item.width ?? 0;
    lines.set(item, line);
    last = item;
  }
  const wide = Math.max(0, ...[...lines.values()].map((one) => one.wide)) * 0.4;
  last = null;
  items.forEach((item, at) => {
    if (!item.str?.trim()) return;
    const gap = last && last.transform[5] - item.transform[5];
    if (last && alike(last.height, item.height) && gap > item.height * 0.6 && gap < item.height * 4) gaps.push({ at, size: item.height, gap, sure: lines.get(last).wide >= wide && /^\s*["“'‘(]?\p{Ll}(?!\s?[.)])/u.test(item.str) });
    last = item;
  });
  const middle = (list) => list.sort((a, b) => a - b)[(list.length - 1) >> 1];
  const usual = new Map(); // item to distance
  items.forEach((item, at) => {
    const same = gaps.filter(({ size }) => alike(size, item.height)), sure = same.filter((one) => one.sure);
    if (sure.length > 1) { usual.set(item, middle(sure.map((one) => ({ ...one, far: Math.abs(one.at - at) })).sort((a, b) => a.far - b.far).slice(0, 5).map(({ gap }) => gap))); return; }
    const all = same.map(({ gap }) => gap).sort((a, b) => a - b);
    usual.set(item, all.find((gap) => all.filter((other) => Math.abs(other - gap) < gap * 0.06).length >= Math.max(2, all.length * 0.2)) ?? all[all.length >> 1] ?? 0);
  });
  return (item) => usual.get(item) ?? 0;
}

/** The lines of a page that are printed in one font: item to {font, words}. */
function lineFonts(items) {
  const lines = new Map();
  let line = null, last = null;
  for (const item of items) {
    if (!item.str?.trim()) continue;
    if (!last || Math.abs(last.transform[5] - item.transform[5]) > (item.height || 1) * 0.5) line = { font: item.fontName, words: '', before: line, after: null };
    if (line.before && !line.before.after && line.before !== line) line.before.after = line;
    if (line.font !== item.fontName) line.font = null; // a bold word in a line of the passage
    line.words += ` ${item.str.trim()}`;
    lines.set(item, line);
    last = item;
  }
  return lines;
}
/** True between a heading and its text when only the font tells them apart: "Better Habits" in bold, close above a paragraph. */
function headingEnds(a, b, fonts) {
  const above = fonts.get(a), below = fonts.get(b);
  if (!above || !below || above === below || !above.font || !below.font || above.font === below.font) return false;
  const isHeading = ({ words }) => /^\W*[\p{Lu}\d]/u.test(words) && words.trim().split(/\s+/).length <= 12 && !/[.,;:\p{Pd}]\s*$/u.test(words);
  const before = above.before?.words.trim() ?? '', goesOn = before.split(/\s+/).length > 6 && !/[.!?:]["'”’)]*$/.test(before); // a title in italics, in the middle of a paragraph
  return (isHeading(above) && !goesOn && /^\W*[\p{Lu}\d]/u.test(below.words)) || (isHeading(below) && !/^\W*\p{Ll}/u.test(below.after?.words ?? '') && /[.!?]["'”’)]*\s*$/.test(above.words));
}

/** True for a heading or a new paragraph: other text size, a taller gap, a new column or an indent. */
function startsNewBlock(a, b, line, spacing, text) {
  const size = Math.max(a.height, b.height) || 1;
  const drop = a.transform[5] - b.transform[5];
  if (Math.abs(drop) < size * 0.5) return false;
  if (Math.abs(a.height - b.height) > size * 0.15) return true;
  if (drop > Math.max(spacing * 1.3, size * 1.05) + 1) return true;
  const finished = /[.!?:]["'”’)]*\s*$/.test(text.slice(-6));
  if (drop < 0) return finished;
  const indent = b.transform[4] - line.transform[4];
  return finished && indent > size * 0.8 && indent < size * 5;
}

/** Books number their pages from some later page. Finds that shift when most pages agree on it. */
function printedOffset(printed) {
  const votes = new Map();
  for (const { page, number } of printed) votes.set(number - page, (votes.get(number - page) ?? 0) + 1);
  const [offset, count] = [...votes].sort((a, b) => b[1] - a[1])[0] ?? [0, 0];
  return count >= 3 && count >= new Set(printed.map((p) => p.page)).size * 0.6 ? offset : null;
}

/** The PDF pages that "page 12" can mean, best first: the printed number, then the place in the file. */
export function pagesNamed({ pages, labels, offset }, number) {
  const label = labels ? labels.indexOf(String(number)) + 1 : 0;
  const found = label || (offset !== null ? number - offset : number);
  return found >= 1 && found <= pages.length ? [found] : [];
}

/** What people call a page: the number printed on it, when the PDF has those. */
export function nameOfPage({ labels, offset }, page) {
  if (labels?.[page - 1]) return labels[page - 1];
  return String(offset !== null && page + offset > 0 ? page + offset : page);
}

function widthTo(piece, position) {
  measure.font = `100px ${piece.family}`;
  const full = measure.measureText(piece.item.str).width || 1;
  return (measure.measureText(piece.item.str.slice(0, position)).width / full) * piece.item.width;
}

function firstPieceAfter(pieces, position) {
  let low = 0, high = pieces.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    pieces[middle].end <= position ? low = middle + 1 : high = middle;
  }
  return low;
}

/** Four-cornered boxes, in PDF units, that cover text positions start to end; one for each line. */
export function boxesFor({ pieces }, { start, end }) {
  const lines = [];
  for (let i = firstPieceAfter(pieces, start); i < pieces.length && pieces[i].start < end; i++) {
    const piece = pieces[i];
    const { dir, base, height, page } = piece;
    const left = piece.left + widthTo(piece, Math.max(0, start - piece.start));
    const right = piece.left + widthTo(piece, Math.min(piece.item.str.length, end - piece.start));
    const last = lines.at(-1);
    const sameLine = last && last.page === page && Math.abs(last.base - base) < height * 0.4
      && last.dir[0] * dir[0] + last.dir[1] * dir[1] > 0.99
      && left - last.right < height * 1.5 && left > last.left - height;
    if (sameLine) {
      last.right = Math.max(last.right, right);
      last.left = Math.min(last.left, left);
      last.height = Math.max(last.height, height);
    } else {
      lines.push({ page, dir, base, height, left, right });
    }
  }
  return lines.map(({ page, dir, base, height, left, right }) => {
    const point = (s, t) => [round(s * dir[0] - t * dir[1]), round(s * dir[1] + t * dir[0])];
    const top = base + height * ASCENT, bottom = base - height * DESCENT;
    return { page, corners: [point(left, top), point(right, top), point(left, bottom), point(right, bottom)] };
  });
}

const round = (value) => Math.round(value * 100) / 100;

/** The text position nearest to a point on a page, or null when no text is close. */
export function positionAt({ pieces, pages }, page, [x, y]) {
  const { firstPiece, endPiece } = pages[page - 1];
  let best = null, bestDistance = Infinity;
  for (let i = firstPiece; i < endPiece; i++) {
    const piece = pieces[i];
    const s = x * piece.dir[0] + y * piece.dir[1], t = -x * piece.dir[1] + y * piece.dir[0];
    const across = Math.max(0, piece.base - piece.height * 0.3 - t, t - piece.base - piece.height);
    const along = Math.max(0, piece.left - s, s - piece.left - piece.item.width);
    const distance = across * 3 + along;
    if (distance < bestDistance) { best = { piece, s }; bestDistance = distance; }
  }
  if (!best || bestDistance > best.piece.height * 8) return null;
  const { piece, s } = best;
  let low = 0, high = piece.item.str.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    widthTo(piece, middle + 0.5 > piece.item.str.length ? middle : middle + 1) + piece.left <= s ? low = middle + 1 : high = middle;
  }
  return piece.start + low;
}

/** The stretch of whole words between two text positions. */
export function wordsBetween(text, a, b) {
  let [start, end] = a <= b ? [a, b] : [b, a];
  const inWord = (c) => c !== undefined && /[^\s]/.test(c);
  while (start > 0 && inWord(text[start - 1]) && inWord(text[start])) start--;
  while (end < text.length && inWord(text[end])) end++;
  while (start < end && !inWord(text[start])) start++;
  while (end > start && !inWord(text[end - 1])) end--;
  return end > start ? { start, end } : null;
}

/** How far right the text of a page reaches, in the page as it is shown. */
export function textRightEdge({ pieces, pages }, number, viewport) {
  const { firstPiece, endPiece } = pages[number - 1];
  const edges = pieces.slice(firstPiece, endPiece).map(({ left, base, dir, item }) => {
    const s = left + item.width;
    return viewport.convertToViewportPoint(s * dir[0] - base * dir[1], s * dir[1] + base * dir[0])[0];
  }).sort((a, b) => a - b);
  return edges[Math.floor(edges.length * 0.97)] ?? 0;
}
