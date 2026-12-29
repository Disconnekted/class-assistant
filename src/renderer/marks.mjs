// Marks made on a PDF: how they look on screen, what the eraser touches, and how they are written
// into a PDF. Points are in PDF units, except a note's corner, which is in the page as it is shown.
//
// highlight, underline: {boxes: [{page, corners: [tl, tr, bl, br]}], start?, end?}
// pen: {page, points}   note: {page, x, y, lines, size}

import { AnnotationEditorType } from '/node_modules/pdfjs-dist/build/pdf.min.mjs';

export const INKS = { black: '#1a1a1a', blue: '#1f4fd8', red: '#d62828', green: '#1b8a3a', purple: '#7a3fc4', orange: '#ee8500', pink: '#c2257f', yellow: '#a87900' };
const UNDERLINE = 1.6, PEN = 1.8, NOTE_LINE = 1.35;
const thicknessOf = ({ meaning }) => (meaning === 'main' ? 2.6 : UNDERLINE); // the main idea stands out, also from the usual red
const SVG = 'http://www.w3.org/2000/svg';
/** Points from a to b, not quite straight, as a hand draws a line. The same two ends always give the same line. */
function handLine(a, b) {
  const [x, y] = [b[0] - a[0], b[1] - a[1]], far = Math.hypot(x, y) || 1, count = Math.max(4, Math.ceil(far / 7));
  const seed = Math.abs(Math.sin(a[0] * 12.9 + a[1] * 78.2)) * 6.28, high = Math.min(0.75, 0.25 + far / 400), slope = Math.sin(seed * 3) * high * 0.6;
  return Array.from({ length: count + 1 }, (_, i) => {
    const part = i / count, at = part * far, off = (Math.sin(at / 31 + seed) + 0.45 * Math.sin(at / 11 + seed * 2)) * high * 0.6 + slope * (part - 0.5);
    return [a[0] + x * part - (y / far) * off, a[1] + y * part + (x / far) * off].map((value) => Math.round(value * 100) / 100);
  });
}
const measure = document.createElement('canvas').getContext('2d');

const shape = (name, attributes) => {
  const element = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
};
const between = (a, b, part) => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part];
const underlineOf = ([tl, tr, bl, br], strike) => handLine(...(strike ? [between(bl, tl, 0.42), between(br, tr, 0.42)] : [between(bl, tl, 0.05), between(br, tr, 0.05)]));
const FONT = '"Patrick Hand", Helvetica, Arial, sans-serif', LARGER = 1.18;
/** This handwriting is smaller than printed letters of the same size. Korean, say, comes from another font. */
export const noteFont = (size, text = '') => size * (/[^\u0000-\u024f\u2010-\u22ff]/.test(text) ? 1 : LARGER);
const fontOf = (size, text) => `${noteFont(size, text)}px ${FONT}`;
await document.fonts.load(fontOf(12)).catch(() => {}); // or the first notes would be measured in another font

export const pagesOf = (mark) => (mark.boxes ? [...new Set(mark.boxes.map((box) => box.page))] : [mark.page]);

export function noteSize({ lines, size }) {
  measure.font = fontOf(size, lines.join(''));
  return { width: Math.max(12, ...lines.map((line) => measure.measureText(line).width)) + 2, height: lines.length * size * NOTE_LINE };
}

export function wrapNote(text, size, width) {
  measure.font = fontOf(size, text);
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word;
      if (line && measure.measureText(longer).width > width) { lines.push(line); line = word; } else line = longer;
    }
    lines.push(line);
  }
  return lines;
}

/**
 * The shapes for one page, highlights apart because they go under the text.
 * @param plan when the strokes of new marks are drawn, from planStrokes. The caller starts `moves` once the shapes are on the page.
 */
export function drawMarks(marks, page, plan) {
  const under = [], over = [], moves = [];
  const at = (point) => page.viewport.convertToViewportPoint(...point);
  for (const mark of marks) {
    if (!pagesOf(mark).includes(page.number)) continue;
    const [firstUnder, firstOver] = [under.length, over.length], strokes = plan?.get(mark.id);
    const move = (element, i, how) => { if (strokes?.[i]) moves.push([element, strokes[i], how]); };
    if (mark.type === 'highlight' || mark.type === 'underline') {
      for (const [i, { page: number, corners }] of mark.boxes.entries()) {
        if (number !== page.number) continue;
        const [tl, tr, bl, br] = corners;
        if (mark.type === 'highlight') under.push(shape('polygon', { points: [tl, tr, br, bl].map(at).join(' '), fill: mark.color }));
        if (mark.type === 'highlight') move(under.at(-1), i, { type: 'highlight', from: at(tl), to: at(tr) });
        else {
          over.push(shape('polyline', { class: 'underline', points: underlineOf(corners, mark.strike).map(at).join(' '), fill: 'none', stroke: mark.color, 'stroke-width': thicknessOf(mark), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
          move(over.at(-1), i, { type: 'line' });
        }
      }
    } else if (mark.type === 'pen') {
      over.push(shape('polyline', {
        points: mark.points.map(at).join(' '), fill: 'none', stroke: mark.color, 'stroke-width': PEN, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      }));
      move(over.at(-1), 0, { type: 'line' });
    } else {
      const text = shape('text', { fill: mark.color, 'font-size': noteFont(mark.size, mark.lines.join('')), 'font-family': FONT, 'data-note': mark.id });
      mark.lines.forEach((line, i) => {
        const row = shape('tspan', { x: mark.x, y: mark.y + mark.size * (1 + i * NOTE_LINE) });
        row.textContent = line || ' ';
        text.append(row);
      });
      over.push(text);
      move(text, 0, { type: 'note', lines: mark.lines });
    }
    if (mark.found) for (const element of under.slice(firstUnder)) element.classList.add('found', mark.found);
    if (mark.asking) for (const element of [...under.slice(firstUnder), ...over.slice(firstOver)]) element.classList.add('asking');
  }
  return { under, over, moves };
}

function nearLine([x, y], [x1, y1], [x2, y2], reach) {
  const length = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  const part = length ? Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / length)) : 0;
  return Math.hypot(x - x1 - part * (x2 - x1), y - y1 - part * (y2 - y1)) <= reach;
}

/** The topmost mark at a point; `shown` is the same point in the page as it is shown. */
export function markAt(marks, page, point, shown) {
  return marks.findLast((mark) => {
    if (mark.type === 'note') {
      const { width, height } = noteSize(mark);
      return mark.page === page.number && shown[0] >= mark.x - 3 && shown[0] <= mark.x + width + 3 && shown[1] >= mark.y - 3 && shown[1] <= mark.y + height + 3;
    }
    if (mark.type === 'pen') {
      return mark.page === page.number && mark.points.some((p, i) => nearLine(point, mark.points[Math.max(0, i - 1)], p, 5));
    }
    return mark.boxes.some(({ page: number, corners: [tl, , bl, br] }) => {
      if (number !== page.number) return false;
      const along = [br[0] - bl[0], br[1] - bl[1]], up = [tl[0] - bl[0], tl[1] - bl[1]], to = [point[0] - bl[0], point[1] - bl[1]];
      const part = (v) => (to[0] * v[0] + to[1] * v[1]) / (v[0] ** 2 + v[1] ** 2 || 1);
      return part(along) >= 0 && part(along) <= 1 && part(up) >= -0.15 && part(up) <= 1;
    });
  }) ?? null;
}

const rgb = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
function around(points, extra = 0) {
  const xs = points.map(([x]) => x), ys = points.map(([, y]) => y);
  return [Math.min(...xs) - extra, Math.min(...ys) - extra, Math.max(...xs) + extra, Math.max(...ys) + extra];
}
const NONE = [NaN, NaN, NaN, NaN];
const inkRecord = (page, color, thickness, lines) => ({
  annotationType: AnnotationEditorType.INK, pageIndex: page.number - 1, color: rgb(color), opacity: 1, rotation: 0, thickness,
  rect: around(lines.flat(), thickness),
  paths: { lines: lines.map((line) => line.flatMap((point) => [...NONE, ...point])), points: lines.map((line) => line.flat()) },
});

/** The handwriting is not in every PDF reader, so a note is saved as a picture of it. */
function pictureOf({ lines, size, color }, { width, height }) {
  const canvas = document.createElement('canvas');
  const fine = 5;
  canvas.width = Math.ceil(width * fine);
  canvas.height = Math.ceil(height * fine);
  const context = canvas.getContext('2d');
  context.scale(fine, fine);
  context.font = fontOf(size, lines.join(''));
  context.fillStyle = color;
  lines.forEach((line, i) => context.fillText(line, 0, size * (1 + i * NOTE_LINE)));
  return createImageBitmap(canvas);
}

/** The records pdf.js's own editor makes, so that it writes standard PDF annotations. */
export function exportRecords(marks, pages) {
  return Promise.all(marks.flatMap((mark) => pagesOf(mark).map(async (number) => {
    const page = pages[number - 1];
    if (mark.type === 'pen') return inkRecord(page, mark.color, PEN, [mark.points]);
    if (mark.type === 'note') {
      const { width, height } = noteSize(mark);
      const place = {
        pageIndex: number - 1, rotation: page.viewport.rotation,
        rect: around([page.viewport.convertToPdfPoint(mark.x, mark.y), page.viewport.convertToPdfPoint(mark.x + width, mark.y + height)]),
      };
      return { ...place, annotationType: AnnotationEditorType.STAMP, bitmapId: mark.id, bitmap: await pictureOf(mark, { width, height }), isSvg: false };
    }
    const corners = mark.boxes.filter((box) => box.page === number).map((box) => box.corners);
    if (mark.type === 'underline') return inkRecord(page, mark.color, thicknessOf(mark), corners.map((box) => underlineOf(box, mark.strike)));
    return {
      annotationType: AnnotationEditorType.HIGHLIGHT, pageIndex: number - 1, color: rgb(mark.color), opacity: 1, rotation: 0,
      rect: around(corners.flat()), quadPoints: corners.flat(2), outlines: corners.map(([tl, tr, bl, br]) => [tl, tr, br, bl].flat()),
    };
  })));
}
