// Finds a numbered question on a worksheet, and the empty space where its answer goes.

import { noteSize, wrapNote } from './marks.mjs';
import { boxesFor } from './pdf-text.mjs';

const FINE = 2; // pixels for each point when looking for empty space
const LABEL = /(?:^|\n)[ \t]*((?:question|qu?|no|number)\.?\s*(\d{1,3})\b[.):]?|\(?(\d{1,3})\s*[.):](?!\d))/gi;
const BARE_LABEL = /(?:^|\n)[ \t]*((\d{1,3}))[ \t]+(?=[“"'(]?\p{Lu})/gu; // "3 What is..."

/** Every place where a question starts: {number, start, end, stop}; `stop` is where the next one starts. */
export function questionsIn({ text, pages }) {
  const list = (pattern) => pages.flatMap((page, i) => {
    const found = [...text.slice(page.start, page.end).matchAll(pattern)].map((match) => {
      const end = page.start + match.index + match[0].length;
      return { number: Number(match[2] ?? match[3]), page: i + 1, start: end - match[1].length, end };
    });
    return found.map((question, n) => ({ ...question, stop: found[n + 1]?.start ?? page.end }));
  });
  const clear = list(LABEL);
  return clear.length ? clear : list(BARE_LABEL);
}

function partOf(text, question, letter) {
  let parts = [...text.slice(question.end, question.stop).matchAll(/(?:^|[\n\s])(\(?([a-h])[.)])(?=\s)/gi)]
    .map((match) => ({ letter: match[2].toLowerCase(), start: question.end + match.index + match[0].length - match[1].length, end: question.end + match.index + match[0].length }));
  // "ⓑ sleep" and "b sleep" have no dot, so a and b must both be there.
  if (parts.length < 2) for (const pattern of [/(?:^|[\n\s])(([ⓐ-ⓗⒶ-Ⓗ]))/g, /(?:^|\n)[ \t]*(([a-hA-H]))[ \t]+(?=\S)/g]) {
    const found = [...text.slice(question.end, question.stop).matchAll(pattern)].map((match) => ({ letter: match[2].normalize('NFKC').toLowerCase(), start: question.end + match.index + match[0].length - match[1].length, end: question.end + match.index + match[0].length }));
    if (found.length > 1 && found.every((part, i) => part.letter === 'abcdefgh'[i])) { parts = found; break; }
  }
  const at = parts.findIndex((part) => part.letter === letter);
  return at < 0 ? null : { ...question, ...parts[at], stop: parts[at + 1]?.start ?? question.stop };
}

/** The places that "question 3" or "3b" can mean. */
export function findQuestion(read, { number, part }) {
  const found = questionsIn(read).filter((question) => question.number === number);
  return part ? found.map((question) => partOf(read.text, question, part)).filter(Boolean) : found;
}

/** The text of choice B, when the question offers choices. */
export function choiceIn(read, question, answer) {
  if (!/^[a-h]$/i.test(answer)) return null;
  const choice = partOf(read.text, question, answer.toLowerCase());
  if (!choice) return null;
  const text = read.text.slice(choice.start, choice.stop);
  return { start: choice.start, end: choice.start + (text.search(/\n\n/) < 0 ? text : text.slice(0, text.search(/\n\n/))).trimEnd().length };
}

function area(read, page, question) {
  const shown = ({ corners }) => {
    const points = corners.map((corner) => page.viewport.convertToViewportPoint(...corner));
    const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  };
  const { width, height } = page.viewport;
  const label = shown(boxesFor(read, question)[0]);
  const others = questionsIn(read).filter((q) => q.page === question.page && q.start !== question.start).map((q) => shown(boxesFor(read, q)[0]));
  const next = question.stop < read.pages[question.page - 1].end ? shown(boxesFor(read, { start: question.stop, end: question.stop + 1 })[0]) : null;
  const beside = others.filter(({ left }) => left > label.left + width * 0.3).map(({ left }) => left); // a second column
  return {
    label, left: label.left, right: Math.min(width - Math.max(24, Math.min(label.left, 60)), ...beside.map((x) => x - 12)),
    top: label.top, last: !next, bottom: next && next.top > label.top + 4 ? next.top - 2 : height - 44,
  };
}

export { FINE };

/** Looks at the drawn page: `inkAt(x, y)` in pixels. Works for typed, drawn and scanned lines alike. */
export async function drawn(page) {
  const viewport = page.proxy.getViewport({ scale: FINE });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await page.proxy.render({ canvas, viewport }).promise;
  const { data, width } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
  return (x, y) => { const i = (Math.round(y) * width + Math.round(x)) * 4; return data[i] * 0.3 + data[i + 1] * 0.6 + data[i + 2] * 0.1 < 170; };
}

/** Lines to write on: long, thin, and empty above. Also returns the empty strips between rows of ink. */
export function emptySpace(inkAt, { left, right, top, bottom }) {
  const [x0, x1, y0, y1] = [left, right, top, bottom].map((v) => Math.round(v * FINE));
  const lines = [], strips = [];
  let emptyFrom = null, lastInk = y0;
  for (let y = y0; y <= y1; y++) {
    let from = -1, last = -9, longest = null, any = false;
    for (let x = x0; x <= x1; x++) {
      if (!inkAt(x, y)) continue;
      any = true;
      if (x - last > 3 * FINE) from = x;
      last = x;
      if (!longest || last - from > longest[1] - longest[0]) longest = [from, last];
    }
    if (any) {
      if (emptyFrom !== null && y - emptyFrom >= 13 * FINE) strips.push({ top: emptyFrom / FINE, bottom: y / FINE });
      emptyFrom = null;
      lastInk = y;
    } else emptyFrom ??= y;
    if (!longest || longest[1] - longest[0] < 36 * FINE) continue;
    let blocked = 0;
    const clear = 11 * FINE;
    for (let x = longest[0]; x <= longest[1]; x++) for (let up = 3; up <= clear; up++) if (inkAt(x, y - up)) { blocked++; break; }
    if (blocked > (longest[1] - longest[0]) * 0.05) continue;
    const line = { left: longest[0] / FINE, right: longest[1] / FINE, y: y / FINE };
    // A line on a crooked scan covers several rows, a stretch in each.
    const above = lines.at(-1);
    if (above && line.y - above.last < 3) {
      if (line.left < above.left - 2) Object.assign(above, { left: line.left, y: line.y });
      Object.assign(above, { right: Math.max(above.right, line.right), last: line.y });
    } else lines.push({ ...line, last: line.y });
  }
  if (emptyFrom !== null && y1 - emptyFrom >= 13 * FINE) strips.push({ top: emptyFrom / FINE, bottom: y1 / FINE });
  return { lines, strips, lastInk: lastInk / FINE };
}

/** The notes that write an answer on the page, or null when there is no room by the question. */
export async function answerNotes(read, page, question, text, taken = []) {
  const space = area(read, page, question);
  const inkAt = await drawn(page);
  const boxes = taken.map((note) => { const { width, height } = noteSize(note); return [note.x, note.y, note.x + width, note.y + height].map((v) => v * FINE); });
  const covered = (x, y) => boxes.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
  const { lines, strips } = emptySpace((x, y) => inkAt(x, y) || covered(x, y), space);
  const note = (x, y, size, rows) => ({ type: 'note', page: page.number, x, y, size, text: rows.join(' '), lines: rows });

  if (lines.length) {
    const width = Math.min(...lines.map((line) => line.right - line.left)) - 4;
    for (let size = 12; size >= 7; size--) {
      const rows = wrapNote(text, size, width);
      const fits = rows.length <= lines.length && rows.every((row) => noteSize({ lines: [row], size }).width <= width + 4);
      if (fits) return rows.map((row, i) => note(lines[i].left + 3, lines[i].y - size * 1.25, size, [row]));
    }
  }
  // After the last question on a page comes other text, so its answer goes in the first gap.
  const tallest = space.last ? strips[0] : strips.reduce((best, strip) => (!best || strip.bottom - strip.top > best.bottom - best.top + 1 ? strip : best), null);
  if (tallest) {
    const x = space.left + 18;
    for (let size = 12; size >= 8; size--) {
      const rows = wrapNote(text, size, space.right - x);
      if (noteSize({ lines: rows, size }).height <= tallest.bottom - tallest.top) return [note(x, tallest.top + 1, size, rows)];
    }
  }
  return null;
}
