// The tools used by hand: highlighter, underline, pen, note, eraser, and moving notes.

import { markAt, noteFont, noteSize, wrapNote } from './marks.mjs';
import { boxesFor, positionAt, wordsBetween } from './pdf-text.mjs';

const NOTE_WIDTH = 190;

/**
 * @param app {viewer, tool(), color(), marks(), visible(): the marks in sight, showMarks(), read(), change(marks, message?), preview(marks), newId()}
 */
export function addTools(app) {
  const { viewer } = app;
  const { holder } = viewer;
  let drag = null;

  function markedText(style, from, to) {
    const read = app.read();
    const base = { id: 'preview', type: style, color: app.color() };
    if (read?.normalized.codes.length) {
      const a = positionAt(read, from.page.number, from.point), b = positionAt(read, to.page.number, to.point);
      const range = a !== null && b !== null && wordsBetween(read.text, a, b);
      if (range) return { ...base, ...range, boxes: boxesFor(read, range) };
      if (from.page.number !== to.page.number) return null;
    }
    // A scanned page has no text to follow, so mark the box that was dragged over.
    const [x1, x2] = [from.shown[0], to.shown[0]].sort((p, q) => p - q), [y1, y2] = [from.shown[1], to.shown[1]].sort((p, q) => p - q);
    if (x2 - x1 < 4) return null;
    const flat = y2 - y1 < 8 ? 7 : 0; // a straight drag still marks a line of normal height
    const corner = (x, y) => from.page.viewport.convertToPdfPoint(x, y);
    const [top, bottom] = [y1 - flat, y2 + flat];
    return { ...base, boxes: [{ page: from.page.number, corners: [corner(x1, top), corner(x2, top), corner(x1, bottom), corner(x2, bottom)] }] };
  }

  function erase(event) {
    const spot = viewer.locate(event);
    const hit = spot && markAt(app.visible(), spot.page, spot.point, spot.shown);
    if (hit) app.change(app.marks().filter((mark) => mark !== hit), 'Erased.');
  }

  function editNote(page, note) {
    const box = document.createElement('textarea');
    box.className = 'note-editor';
    box.value = note.waiting ? '' : note.text ?? '';
    box.setAttribute('aria-label', 'Note');
    Object.assign(box.style, {
      left: `${note.x * viewer.scale}px`, top: `${note.y * viewer.scale}px`, width: `${(NOTE_WIDTH + 12) * viewer.scale}px`,
      fontSize: `${noteFont(note.size, note.text) * viewer.scale}px`, color: note.color,
    });
    page.element.append(box);
    const fit = () => { box.style.height = 'auto'; box.style.height = `${box.scrollHeight + 2}px`; };
    fit();
    box.focus();
    box.oninput = fit;
    let finished = false;
    const finish = (keep) => {
      if (finished) return;
      finished = true;
      const text = box.value.trim();
      box.remove();
      const others = app.marks().filter((mark) => mark.id !== note.id);
      if (keep && text && text !== note.text) app.change([...others, { ...note, by: undefined, short: undefined, waiting: undefined, text, lines: wrapNote(text, note.size, NOTE_WIDTH) }], 'Note added.');
      else if (keep && !text && others.length < app.marks().length) app.change(others, 'Note removed.');
    };
    box.onblur = () => finish(true);
    box.onkeydown = (event) => {
      event.stopPropagation();
      if (event.key === 'Escape') finish(false);
      if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) finish(true);
    };
  }

  holder.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target.closest('textarea')) return;
    const spot = viewer.locate(event);
    if (!spot) return;
    const tool = app.tool();
    if (tool !== 'move') app.showMarks(); // nobody rubs out or draws what can't be seen
    if (tool === 'move') {
      const note = markAt(app.visible().filter((mark) => mark.type === 'note'), spot.page, spot.point, spot.shown);
      if (!note) return;
      drag = { tool, spot, note };
    } else if (tool === 'note') {
      event.preventDefault();
      document.activeElement?.blur?.();
      const existing = markAt(app.visible().filter((mark) => mark.type === 'note'), spot.page, spot.point, spot.shown);
      editNote(spot.page, existing ?? { id: app.newId(), type: 'note', page: spot.page.number, x: spot.shown[0], y: spot.shown[1] - 7, size: 11, color: app.color() });
      return;
    } else drag = { tool, spot, points: [spot.point] };
    event.preventDefault();
    holder.setPointerCapture(event.pointerId);
    if (tool === 'eraser') erase(event);
  });

  holder.addEventListener('pointermove', (event) => {
    if (!drag) return;
    const under = { clientX: event.clientX, clientY: event.clientY, target: document.elementFromPoint(event.clientX, event.clientY) ?? holder };
    if (drag.tool === 'eraser') return erase(under);
    if (drag.tool === 'pen') {
      for (const step of event.getCoalescedEvents?.().length ? event.getCoalescedEvents() : [event]) {
        const { point } = viewer.locate(step, drag.spot.page);
        const last = drag.points.at(-1);
        if (Math.hypot(point[0] - last[0], point[1] - last[1]) >= 0.8) drag.points.push(point.map((v) => Math.round(v * 100) / 100));
      }
      drag.mark = { id: 'preview', type: 'pen', page: drag.spot.page.number, points: drag.points, color: app.color() };
    } else if (drag.tool === 'move') {
      const { shown } = viewer.locate(event, drag.spot.page);
      const { width, height } = noteSize(drag.note);
      const { viewport } = drag.spot.page;
      const keep = (value, most) => Math.round(Math.max(0, Math.min(most, value)) * 100) / 100;
      drag.mark = {
        ...drag.note, x: keep(drag.note.x + shown[0] - drag.spot.shown[0], viewport.width - width), y: keep(drag.note.y + shown[1] - drag.spot.shown[1], viewport.height - height),
      };
    } else {
      drag.mark = markedText(drag.tool, drag.spot, viewer.locate(under) ?? viewer.locate(event, drag.spot.page));
    }
    app.preview(drag.mark ? [...app.marks().filter((mark) => mark !== drag.note), drag.mark] : app.marks());
  });

  const release = (event) => {
    if (!drag) return;
    const { mark, note, tool } = drag;
    drag = null;
    if (event.type === 'pointercancel' || tool === 'eraser') return app.preview(app.marks());
    if (mark) app.change([...app.marks().filter((m) => m !== note), { ...mark, id: note?.id ?? app.newId() }]);
  };
  holder.addEventListener('pointerup', release);
  holder.addEventListener('pointercancel', release);

  holder.addEventListener('dblclick', (event) => {
    if (app.tool() !== 'move') return;
    const spot = viewer.locate(event);
    const note = spot && markAt(app.visible().filter((mark) => mark.type === 'note'), spot.page, spot.point, spot.shown);
    if (note) editNote(spot.page, note);
  });
}

/** Where a spoken note goes: in the right margin, level with the words it is about, clear of other notes. */
export function placeNote(page, marks, text, anchorBox, textRight) {
  const { width, height } = page.viewport;
  const margin = width - textRight - 14;
  const size = margin < 90 ? 8 : 9;
  const wide = Math.max(48, Math.min(140, margin));
  const lines = wrapNote(text, size, wide);
  const note = { type: 'note', page: page.number, text, lines, size, x: 0, y: anchorBox ? page.viewport.convertToViewportPoint(...anchorBox.corners[0])[1] : 24 };
  const box = noteSize(note);
  note.x = Math.max(0, width - box.width - 8);
  const others = marks.filter((mark) => mark.type === 'note' && mark.page === page.number).sort((a, b) => a.y - b.y);
  for (const other of others) {
    const taken = noteSize(other);
    const clear = note.y + box.height <= other.y || note.y >= other.y + taken.height || other.x + taken.width <= note.x;
    if (!clear) note.y = other.y + taken.height + 4;
  }
  note.y = Math.min(note.y, height - box.height);
  return note;
}

/** Counts the ink in any rectangle of a page quickly. `inkAt(x, y)` is in the page as it is shown. */
export function inkCounter(inkAt, width, height) {
  const across = Math.ceil(width) + 1, down = Math.ceil(height) + 1;
  const sums = new Uint32Array(across * down);
  for (let y = 1; y < down; y += 1) {
    for (let x = 1, row = 0; x < across; x += 1) {
      row += inkAt(x - 1, y - 1) || inkAt(x - 0.5, y - 0.5) ? 1 : 0;
      sums[y * across + x] = sums[(y - 1) * across + x] + row;
    }
  }
  const cut = (value, most) => Math.max(0, Math.min(most, Math.round(value)));
  return (left, top, right, bottom) => {
    const [x1, x2] = [cut(left, across - 1), cut(right, across - 1)], [y1, y2] = [cut(top, down - 1), cut(bottom, down - 1)];
    return sums[y2 * across + x2] - sums[y1 * across + x2] - sums[y2 * across + x1] + sums[y1 * across + x1];
  };
}

const EDGE = 10, CLEAR = 3; // points kept free at the page's edge and around a note
/**
 * Where a note fits on the page without covering anything: next to a box if there is one,
 * otherwise in the largest writing that fits, near `middle` (what is on the screen). Null if nothing is empty.
 */
export function placeFree(page, inkAt, marks, text, anchorBox, middle = page.viewport.height / 2) {
  const { width, height } = page.viewport;
  const big = Math.max(1, width / 700); // a scan can be several times as large as a sheet of paper
  const inkIn = inkCounter(inkAt, width, height);
  const shown = anchorBox?.corners.map((corner) => page.viewport.convertToViewportPoint(...corner));
  const [xs, ys] = shown ? [shown.map(([x]) => x), shown.map(([, y]) => y)] : [];
  const by = shown && { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  const taken = marks.filter((mark) => mark.type === 'note' && mark.page === page.number).map((mark) => { const size = noteSize(mark); return [mark.x, mark.y, mark.x + size.width, mark.y + size.height]; });
  if (by) taken.push([by.left, by.top, by.right, by.bottom]);
  let best = null;
  // A note about nothing in particular goes in open space, not squeezed between two lines.
  for (const clear of (by ? [CLEAR] : [16, 8, CLEAR]).map((gap) => gap * big)) {
    if (best) break;
    for (const [step, points] of [12, 10.5, 9, 8, 7].entries()) {
      const size = points * big;
      const tried = new Set();
      for (const wide of [220, 160, 120, 90, 65, 48]) {
        const lines = wrapNote(text, size, wide * big);
        if (tried.has(lines.length)) continue;
        tried.add(lines.length);
        const box = noteSize({ lines, size });
        const shape = step * 7 + (points < 9 ? 60 : 0) + // small writing can't be read from the back of the room
          Math.max(0, lines.length - 3) * 3;
        for (let y = EDGE; y + box.height <= height - EDGE; y += 2 * big) {
          for (let x = EDGE; x + box.width <= width - EDGE; x += 3 * big) {
            // Beside is better than above or below, and following the words is better than coming before them.
            const across = by ? Math.max(0, x - by.right, by.left - x - box.width) : 0;
            const down = by ? Math.max(0, y - by.bottom, by.top - y - box.height) : Math.abs(y + box.height / 2 - middle);
            const cost = shape + (by ? Math.hypot(across, down * 1.5) + (x + box.width <= by.left ? 14 : 0) + (y >= by.bottom ? 5 : 0) : down * 0.15);
            if (best && cost >= best.cost) continue;
            const [left, top, right, bottom] = [x - clear, y - clear / 2, x + box.width + clear, y + box.height + clear / 2];
            if (inkIn(left, top, right, bottom) > 0 || taken.some((other) => left < other[2] && other[0] < right && top < other[3] && other[1] < bottom)) continue;
            best = { cost, note: { type: 'note', page: page.number, text, lines, size, x, y } };
          }
        }
      }
    }
  }
  return best?.note ?? null;
}

/** Where a word's meaning goes: small, just above the word if that space is empty. Null if it isn't. */
export function placeAbove(page, inkAt, box, text, taken, underlined = []) {
  // Where underlines run, as [left, right, height on the page].
  const lines = underlined.map(({ corners }) => { const shown = corners.map((corner) => page.viewport.convertToViewportPoint(...corner)); const xs = shown.map(([x]) => x); return [Math.min(...xs), Math.max(...xs), Math.max(...shown.map(([, y]) => y))]; });
  const points = box.corners.map((corner) => page.viewport.convertToViewportPoint(...corner));
  const left = Math.min(...points.map(([x]) => x)), top = Math.min(...points.map(([, y]) => y));
  for (const size of [8, 7, 6]) {
    const note = { type: 'note', page: page.number, text, lines: [text], size, x: left, y: top - size * 1.12 };
    const { width, height } = noteSize(note);
    note.x = Math.max(4, Math.min(left, page.viewport.width - width - 4));
    if (note.y < 2 || taken.some((other) => { const o = noteSize(other); return note.x < other.x + o.width && other.x < note.x + width && note.y < other.y + o.height && other.y < note.y + height; })) continue;
    if (lines.some(([from, to, y]) => note.x < to && from < note.x + width && y > note.y - 0.5 && y < note.y + size)) continue;
    let ink = 0;
    for (let y = note.y + size * 0.25; y < note.y + size; y += 0.5) for (let x = note.x; x < note.x + width; x += 0.5) if (inkAt(x, y)) ink++;
    if (ink < width * size * 0.06) return note;
  }
  if (text.length > 26) return null;
  // Between tight lines, or below an underline: small, with a white edge, where the least is behind it. By the word is better than far from it.
  let best = null;
  for (const size of [7, 6]) for (const aside of [0, 4, -4, 8, -8, 14, -14]) {
    const note = { type: 'note', page: page.number, text, lines: [text], size, x: left + aside, y: top - size * 1.08, halo: true }, { width, height } = noteSize(note);
    note.x = Math.max(4, Math.min(note.x, page.viewport.width - width - 4));
    if (note.y < 2 || taken.some((other) => { const o = noteSize(other); return note.x < other.x + o.width && other.x < note.x + width && note.y < other.y + o.height && other.y < note.y + height; })) continue;
    let ink = 0;
    for (let y = note.y + size * 0.25; y < note.y + size; y += 0.5) for (let x = note.x; x < note.x + width; x += 0.5) if (inkAt(x, y)) ink += 1;
    const cost = ink / (width * size) + Math.abs(aside) * 0.004 + (7 - size) * 0.02;
    if (ink < width * size * 0.9 && (!best || cost < best.cost)) best = { cost, note };
  }
  return best?.note ?? null;
}

/** Where a note about a paragraph goes: above its first line, as large as fits, or beside that line in the left margin. Null if there is no room. */
export function placeHeading(page, inkAt, marks, text, box) {
  const { width, height } = page.viewport;
  const big = Math.max(1, width / 700);
  const inkIn = inkCounter(inkAt, width, height);
  const shown = box.corners.map((corner) => page.viewport.convertToViewportPoint(...corner));
  const left = Math.min(...shown.map(([x]) => x)), top = Math.min(...shown.map(([, y]) => y)), bottom = Math.max(...shown.map(([, y]) => y));
  const taken = marks.filter((mark) => mark.type === 'note' && mark.page === page.number).map((mark) => { const size = noteSize(mark); return [mark.x, mark.y, mark.x + size.width, mark.y + size.height]; });
  let best = null;
  for (const [step, points] of [12, 10.5, 9, 8, 7].entries()) {
    const size = points * big;
    for (const wide of [220, 90, 60]) {
      const lines = wrapNote(text, size, wide * big), one = noteSize({ lines, size });
      // Writing is lower than its box, so it may come close to the line above it.
      const free = (x, y) => inkIn(x - 3, y + size * 0.25, x + one.width + 3, y + one.height - size * 0.2) === 0 && !taken.some((other) => x < other[2] && other[0] < x + one.width && y < other[3] && other[1] < y + one.height);
      const consider = (x, y, cost) => { if (x >= 4 && y >= 4 && x + one.width <= width - 4 && !(best && cost >= best.cost) && free(x, y)) best = { cost, note: { type: 'note', page: page.number, text, lines, size, x, y } }; };
      for (let y = top - one.height + size * 0.2; y > top - one.height - 30 * big; y -= big) for (let x = left; x + one.width <= width - 4; x += 4 * big) consider(x, y, step * 9 + (top - y - one.height) * 1.5 + (x - left) * 0.06 + lines.length * 4);
      for (let x = left - one.width - 5 * big; x >= 4; x -= 4 * big) consider(x, (top + bottom - one.height) / 2, step * 9 + 45 + (left - x - one.width) * 0.12 + lines.length * 4);
    }
  }
  return best?.note ?? null;
}
