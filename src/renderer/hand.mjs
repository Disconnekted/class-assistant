// New marks are drawn the way a teacher does it with a pen: along the words, line after line, one mark after another.
// Only the picture takes this time. The marks themselves are made and kept at once.

const START = 120, REST = 110; // milliseconds before the pen comes down, and while it moves to the next line
const LONGEST = 3500; // a page full of marks is drawn faster, so that the lesson doesn't wait for it
const LINE = 1.35; // the distance between the lines of a note, as in marks.mjs

const long = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const between = (least, most, value) => Math.max(least, Math.min(most, value));
const sameLine = (a, b) => b && a.page === b.page && Math.abs(a.corners[2][1] - b.corners[2][1]) < 3 && Math.abs(a.corners[2][0] - b.corners[2][0]) > 3;

/** The strokes of a mark on some pages: {page, lasts}, or null for one that is drawn at once. */
function strokesOf(mark, pages) {
  if (mark.boxes) return mark.boxes.map((box, i) => (pages.has(box.page) ? { page: box.page, lasts: between(130, 1100, long(box.corners[0], box.corners[1]) * 2.1), joined: sameLine(box, mark.boxes[i + 1]) } : null));
  if (!pages.has(mark.page)) return [null];
  if (mark.type === 'pen') return [{ page: mark.page, lasts: between(350, 900, mark.points.reduce((sum, point, i, all) => sum + (i ? long(all[i - 1], point) : 0), 0) * 3) }];
  return [{ page: mark.page, lasts: between(120, 2200, mark.lines.join('').length * 42) }];
}

/**
 * When each stroke of some new marks is drawn. Every page has its own pen.
 * @returns {Map<string, ({at: number, lasts: number} | null)[]>} by the id of the mark, one for each box of a mark on words
 */
export function planStrokes(marks, pages, now) {
  const plan = new Map(), clocks = new Map(), strokes = [];
  for (const mark of marks) {
    const own = strokesOf(mark, pages);
    for (const stroke of own) {
      if (!stroke) continue;
      stroke.at = clocks.get(stroke.page) ?? 0;
      clocks.set(stroke.page, stroke.at + stroke.lasts + (stroke.joined ? 0 : REST));
      strokes.push(stroke);
    }
    plan.set(mark.id, own);
  }
  for (const stroke of strokes) {
    const faster = Math.min(1, LONGEST / clocks.get(stroke.page));
    stroke.at = now + START + stroke.at * faster;
    stroke.lasts *= faster;
  }
  return plan;
}

const wholeNumber = (value) => Math.round(value * 1000) / 1000;

/** Lets a shape appear along its length. A shape that is drawn again halfway goes on from there. */
export function draw(element, { at, lasts }, { type, from, to, lines }, now) {
  if (now >= at + lasts || !element.animate) return;
  let frames;
  if (type === 'highlight') {
    // The side of the box that the pen moves towards, also on a page that is turned.
    const [x, y] = [to[0] - from[0], to[1] - from[1]];
    const side = Math.abs(x) >= Math.abs(y) ? (x >= 0 ? 1 : 3) : (y >= 0 ? 2 : 0);
    frames = [100, 0].map((left) => ({ clipPath: `inset(${[0, 1, 2, 3].map((i) => (i === side ? `${left}%` : '0%')).join(' ')})` }));
  } else if (type === 'note') {
    const letters = lines.map((line) => Math.max(1, line.length)), all = letters.reduce((a, b) => a + b, 0), widest = Math.max(...letters);
    const tall = (lines.length - 1) * LINE + 1.15;
    const row = (i) => (i <= 0 ? -5 : i >= lines.length ? 105 : wholeNumber(((i * LINE - 0.1) / tall) * 100));
    let written = 0;
    frames = lines.flatMap((_, i) => {
      // The lines above are there already, and this one is there up to the pen. Letters are not equally wide, so a line that is nearly the widest goes to the edge.
      const end = letters[i] > widest * 0.75 ? 102 : Math.min(102, (letters[i] / widest) * 130);
      const shape = (x) => `polygon(-2% -5%, 102% -5%, 102% ${row(i)}%, ${x}% ${row(i)}%, ${x}% ${row(i + 1)}%, -2% ${row(i + 1)}%)`;
      const offset = written / all;
      written += letters[i];
      return [{ clipPath: shape(-2), offset }, { clipPath: shape(wholeNumber(end)), offset: written / all }];
    });
  } else {
    element.setAttribute('pathLength', 1);
    frames = [{ strokeDasharray: '1 1.2', strokeDashoffset: 1.1 }, { strokeDasharray: '1 1.2', strokeDashoffset: 0 }];
  }
  element.animate(frames, { delay: at - now, duration: lasts, fill: 'backwards', easing: type === 'note' ? 'linear' : 'cubic-bezier(0.35, 0.1, 0.45, 0.95)' });
}
