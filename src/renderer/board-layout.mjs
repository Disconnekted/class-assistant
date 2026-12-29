// Decides where the boxes on the board go. Nothing here draws: it takes the size of each box and gives back places and lines.

const GAP = 34;

/**
 * @param {{kind: string, items: object[], like?: boolean}} board
 * @param {{title: {w, h}, items: {w, h}[], sides?: {w, h}[]}} sizes
 * @param {number} aspect How wide the space is compared with its height.
 * @returns {{places: {x, y}[], title: {x, y}, sides?: {x, y}[], lines: {path: string, arrow?: boolean, item?: number, to?: number, solid?: boolean}[], width, height}} Places are the middles of the boxes.
 *   A line has the colour of its `item`, and leads `to` one. A `solid` one is a shape to fill, not a stroke.
 */
export function layOut({ kind, items, like }, sizes, aspect) {
  const made = { map: web, steps: rows, cycle: ring, timeline: dates, compare: columns, cause: layers }[kind](items, sizes, aspect, like);
  // Move everything so that the drawing starts at 0, 0.
  const boxes = [...made.places.map((place, i) => [place, sizes.items[i]]), [made.title, sizes.title], ...(made.sides ?? []).map((place, i) => [place, sizes.sides[i]])];
  const left = Math.min(...boxes.map(([{ x }, { w }]) => x - w / 2)), top = Math.min(...boxes.map(([{ y }, { h }]) => y - h / 2));
  const right = Math.max(...boxes.map(([{ x }, { w }]) => x + w / 2)), bottom = Math.max(...boxes.map(([{ y }, { h }]) => y + h / 2));
  const move = ({ x, y }) => ({ x: x - left, y: y - top });
  return {
    places: made.places.map(move), title: move(made.title), ...(made.sides && { sides: made.sides.map(move) }),
    lines: made.lines.map(({ points, arrow, curve, item, to = item, wide }) => ({ arrow, item, to, solid: Boolean(wide), path: path(points.map(move), curve, wide) })), width: right - left, height: bottom - top,
  };
}

const n = (value) => Math.round(value * 10) / 10;
/** A branch that starts wide at the topic and gets thinner on its way out, like a hand-drawn stroke of a brush. */
function branch([a, b], [from, to]) {
  const middle = (a.x + b.x) / 2, over = [], under = [];
  for (let i = 0; i <= 20; i += 1) {
    const t = i / 20, u = 1 - t, half = (from + (to - from) * Math.min(1, t * 1.25)) / 2;
    const x = u ** 3 * a.x + 3 * u * u * t * middle + 3 * u * t * t * middle + t ** 3 * b.x, y = (u ** 3 + 3 * u * u * t) * a.y + (3 * u * t * t + t ** 3) * b.y;
    const [dx, dy] = [3 * (u * u + t * t) * (middle - a.x) , 6 * u * t * (b.y - a.y)], long = Math.hypot(dx, dy) || 1;
    over.push({ x: x - (dy / long) * half, y: y + (dx / long) * half });
    under.unshift({ x: x + (dy / long) * half, y: y - (dx / long) * half });
  }
  return `M${[...over, ...under].map(({ x, y }) => `${n(x)} ${n(y)}`).join('L')}Z`;
}
function path(points, curve, wide) {
  if (wide) return branch(points, wide);
  const [first, ...rest] = points;
  // Straight lines with round corners
  if (curve === 'corner') return `M${n(first.x)} ${n(first.y)}${rest.slice(0, -1).map((at, i) => {
    const [was, next] = [points[i], points[i + 2]], round = Math.min(14, Math.hypot(at.x - was.x, at.y - was.y) / 2, Math.hypot(next.x - at.x, next.y - at.y) / 2);
    const to = (other) => { const far = Math.hypot(other.x - at.x, other.y - at.y) || 1; return `${n(at.x + ((other.x - at.x) / far) * round)} ${n(at.y + ((other.y - at.y) / far) * round)}`; };
    return `L${to(was)}Q${n(at.x)} ${n(at.y)} ${to(next)}`;
  }).join('')}L${n(rest.at(-1).x)} ${n(rest.at(-1).y)}`;
  if (curve === 'side') { const [a, b] = points; const middle = (a.x + b.x) / 2; return `M${n(a.x)} ${n(a.y)}C${n(middle)} ${n(a.y)} ${n(middle)} ${n(b.y)} ${n(b.x)} ${n(b.y)}`; }
  if (curve === 'round') { const [a, through, b] = points; return `M${n(a.x)} ${n(a.y)}Q${n(through.x)} ${n(through.y)} ${n(b.x)} ${n(b.y)}`; }
  return `M${n(first.x)} ${n(first.y)}${rest.map(({ x, y }) => `L${n(x)} ${n(y)}`).join('')}`;
}
const above = (title, width, top = 0) => ({ x: width / 2, y: top - title.h / 2 - GAP * 0.8 });

/** The topic in the middle, with branches on both sides and smaller branches beyond them. */
function web(items, sizes, aspect) {
  // On both sides, or all on the right under the title, whichever can be shown larger.
  const [both, single] = [false, true].map((one) => spread(items, sizes, one));
  const room = ({ places, title }) => { const boxes = [...places.map((place, i) => [place, sizes.items[i]]), [title, sizes.title]]; const span = (axis, size) => Math.max(...boxes.map(([place, box]) => place[axis] + box[size] / 2)) - Math.min(...boxes.map(([place, box]) => place[axis] - box[size] / 2)); return Math.min(1.9, 900 * Math.min(aspect / span('x', 'w'), 1 / span('y', 'h'))); };
  return room(single) > room(both) * 1.15 ? single : both;
}

function spread(items, { title, items: sizes }, single) {
  const children = (parent) => items.map((item, i) => i).filter((i) => (items[i].under ?? null) === parent);
  const tall = (i) => Math.max(sizes[i].h, children(i).reduce((sum, child) => sum + tall(child) + 14, -14));
  const main = children(null);
  const places = [], lines = [];
  const total = main.reduce((sum, i) => sum + tall(i) + GAP, 0);
  const right = [], left = [];
  // The ideas stay in the order in which they came, and both sides get as equally high as that allows.
  const high = (count) => main.slice(0, count).reduce((sum, i) => sum + tall(i) + GAP, 0);
  const split = single ? main.length : main.map((_, i) => i + 1).reduce((best, count) => (Math.abs(total - 2 * high(count)) < Math.abs(total - 2 * high(best)) - 1 ? count : best), 1);
  right.push(...main.slice(0, split));
  left.push(...main.slice(split));
  const grow = (list, way, from, x) => {
    let y = from.y - list.reduce((sum, i) => sum + tall(i) + (from.main ? GAP : 14), from.main ? -GAP : -14) / 2;
    for (const i of list) {
      const height = tall(i);
      places[i] = { x: x + way * sizes[i].w / 2, y: y + height / 2 };
      lines.push({ curve: 'side', item: i, ...(from.main && !single && { wide: [11, 4] }), points: [{ x: from.x - (from.main ? way * 14 : 0), y: from.y }, { x: x + way * 2, y: places[i].y }] });
      grow(children(i), way, { x: x + way * sizes[i].w, y: places[i].y }, x + way * (sizes[i].w + 46));
      y += height + (from.main ? GAP : 14);
    }
  };
  if (single) {
    grow(right, 1, { x: 0, y: 0, main: true }, 34);
    const top = Math.min(0, ...right.map((i) => places[i].y - tall(i) / 2));
    return { places, lines: lines.map((line) => (main.includes(line.item) ? { curve: 'corner', to: line.item, points: [{ x: 0, y: top - GAP - 4 }, { x: 0, y: line.points[1].y }, line.points[1]] } : line)), title: { x: title.w / 2 - 28, y: top - GAP - title.h / 2 } };
  }
  grow(right, 1, { x: title.w / 2, y: 0, main: true }, title.w / 2 + 84);
  grow(left, -1, { x: -title.w / 2, y: 0, main: true }, -title.w / 2 - 84);
  return { places, lines, title: { x: 0, y: 0 } };
}

/** One step after another, in rows that are read like lines of writing. */
function rows(items, { title, items: sizes }, aspect) {
  const w = Math.max(...sizes.map((size) => size.w)), h = Math.max(...sizes.map((size) => size.h));
  const [stepX, stepY] = [w + 64, h + 56];
  let best = 1;
  const fit = (columns) => { const width = columns * stepX, height = Math.ceil(items.length / columns) * stepY + title.h; return Math.min(aspect / width, 1 / height); };
  for (let columns = 2; columns <= items.length; columns += 1) if (fit(columns) > fit(best) * 1.02) best = columns;
  const places = items.map((_, i) => ({ x: (i % best) * stepX + w / 2, y: Math.floor(i / best) * stepY + h / 2 }));
  const lines = places.slice(1).map((to, i) => {
    const from = places[i];
    if (best === 1) return { arrow: true, points: [{ x: from.x, y: from.y + sizes[i].h / 2 + 4 }, { x: to.x, y: to.y - sizes[i + 1].h / 2 - 6 }] };
    if (from.y === to.y) return { arrow: true, points: [{ x: from.x + sizes[i].w / 2 + 4, y: from.y }, { x: to.x - sizes[i + 1].w / 2 - 6, y: to.y }] };
    const between = (from.y + to.y) / 2;
    return { arrow: true, curve: 'corner', points: [{ x: from.x, y: from.y + sizes[i].h / 2 + 4 }, { x: from.x, y: between }, { x: to.x, y: between }, { x: to.x, y: to.y - sizes[i + 1].h / 2 - 6 }] };
  });
  return { places, lines, title: above(title, Math.min(items.length, best) * stepX - 64) };
}

function ring(items, sizes, aspect) {
  if (items.length < 3) return rows(items, sizes, aspect);
  const w = Math.max(...sizes.items.map((size) => size.w)), h = Math.max(...sizes.items.map((size) => size.h));
  const count = items.length;
  const angle = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / count;
  const at = (a, rx, ry) => ({ x: Math.cos(a) * rx, y: Math.sin(a) * ry });
  let rx, ry;
  const clash = () => items.some((_, i) => items.some((__, j) => { if (j <= i) return false; const [a, b] = [at(angle(i), rx, ry), at(angle(j), rx, ry)]; return Math.abs(a.x - b.x) < w + 26 && Math.abs(a.y - b.y) < h + 34; }))
    || items.some((_, i) => { const { x, y } = at(angle(i), rx, ry); return Math.abs(x) < (sizes.items[i].w + sizes.title.w) / 2 + 22 && Math.abs(y) < (sizes.items[i].h + sizes.title.h) / 2 + 22; });
  // Grow the ring sideways, upwards or both ways until nothing touches, and keep the shape that can be shown largest.
  let best = null;
  for (const [wider, taller] of [[1.05, 1], [1.05, 1.02], [1.04, 1.04], [1.02, 1.05], [1, 1.05]]) {
    [rx, ry] = [w * 0.6, h * 1.1];
    for (let i = 0; i < 120 && clash(); i += 1) { rx *= wider; ry *= taller; }
    const shown = clash() ? 0 : Math.min(aspect / (2 * rx + w), 1 / (2 * ry + h));
    if (!best || shown > best.shown) best = { shown, rx, ry };
  }
  ({ rx, ry } = best);
  const places = items.map((_, i) => at(angle(i), rx, ry));
  // Each arrow leaves one box and reaches the next where the curve between them crosses their edges.
  const outside = ({ x, y }, i, room) => Math.abs(x - places[i].x) > sizes.items[i].w / 2 + room || Math.abs(y - places[i].y) > sizes.items[i].h / 2 + room;
  const lines = items.map((_, i) => {
    const next = (i + 1) % count, from = angle(i), to = angle(i) + (2 * Math.PI) / count;
    let [a, b] = [from, to];
    while (a < to && !outside(at(a, rx, ry), i, 6)) a += 0.01;
    while (b > a && !outside(at(b, rx, ry), next, 9)) b -= 0.01;
    const middle = (a + b) / 2, stretch = 1 / Math.max(0.5, Math.cos((b - a) / 2));
    return { arrow: true, curve: 'round', to: next, points: [at(a, rx, ry), at(middle, rx * stretch, ry * stretch), at(b, rx, ry)] };
  });
  return { places, lines, title: { x: 0, y: 0 } };
}

/** Dates down a line in a narrow space, along a line in a wide one. */
function dates(items, { title, items: sizes }, aspect) {
  const w = Math.max(...sizes.map((size) => size.w)), h = Math.max(...sizes.map((size) => size.h));
  if (aspect > 1.25 && items.length <= 7) {
    const step = Math.max(w * 0.56, w / 2 + 24);
    const places = items.map((_, i) => ({ x: i * step + w / 2, y: (i % 2 ? 1 : -1) * (sizes[i].h / 2 + 34) }));
    const end = places.at(-1).x + w / 2;
    return { places, title: above(title, end, -h - 34), lines: [{ arrow: true, points: [{ x: 0, y: 0 }, { x: end + 20, y: 0 }] }, ...places.map(({ x, y }, i) => ({ to: i, points: [{ x, y: 0 }, { x, y: y - Math.sign(y) * sizes[i].h / 2 }] }))] };
  }
  let y = 0;
  const places = items.map((_, i) => { const place = { x: 40 + sizes[i].w / 2, y: y + sizes[i].h / 2 }; y += sizes[i].h + 22; return place; });
  return { places, title: { x: title.w / 2, y: -title.h / 2 - GAP * 0.8 }, lines: [{ arrow: true, points: [{ x: 0, y: 0 }, { x: 0, y: y + 6 }] }, ...places.map((place, i) => ({ to: i, points: [{ x: 0, y: place.y }, { x: 40, y: place.y }] }))] };
}

function columns(items, { title, items: sizes, sides }, aspect, like) {
  const w = Math.max(...sizes.map((size) => size.w), ...sides.map((size) => size.w));
  const middles = [w / 2, w * 1.5 + (like ? 90 : 60)];
  const top = Math.max(...sides.map((size) => size.h)) + 20;
  const places = [], lines = [];
  const down = [top, top];
  if (like) {
    lines.push({ points: [{ x: middles[0] + sides[0].w / 2 + 8, y: sides[0].h / 2 }, { x: middles[1] - sides[1].w / 2 - 8, y: sides[0].h / 2 }] });
    for (let i = 0; i < items.length; i += 2) {
      const height = Math.max(sizes[i].h, sizes[i + 1]?.h ?? 0);
      for (const j of [i, i + 1]) if (items[j]) places[j] = { x: middles[j - i], y: down[0] + height / 2 };
      if (items[i + 1]) lines.push({ to: i + 1, points: [{ x: middles[0] + sizes[i].w / 2 + 8, y: down[0] + height / 2 }, { x: middles[1] - sizes[i + 1].w / 2 - 8, y: down[0] + height / 2 }] });
      down[0] += height + 16;
    }
  } else {
    items.forEach(({ side }, i) => { if (side === 2) return; places[i] = { x: middles[side ?? 0], y: down[side ?? 0] + sizes[i].h / 2 }; down[side ?? 0] += sizes[i].h + 14; });
    let both = Math.max(...down) + 16;
    items.forEach(({ side }, i) => { if (side !== 2) return; places[i] = { x: (middles[0] + middles[1]) / 2, y: both + sizes[i].h / 2 }; both += sizes[i].h + 14; });
  }
  return { places, lines, sides: sides.map((size, i) => ({ x: middles[i], y: size.h / 2 })), title: above(title, middles[1] + w / 2) };
}

/** Causes above, their effects below. */
function layers(items, { title, items: sizes }) {
  const depth = (i, seen = 0) => (items[i].after == null || seen > 30 ? 0 : depth(items[i].after, seen + 1) + 1);
  const depths = items.map((_, i) => depth(i));
  const places = [], lines = [];
  // Each box sits under its cause: every tree of causes takes the width that its widest row needs.
  const children = (i) => items.map((_, j) => j).filter((j) => items[j].after === i);
  const wide = (i) => Math.max(sizes[i].w, children(i).reduce((sum, child) => sum + wide(child) + 26, -26));
  const heights = [];
  items.forEach((_, i) => { heights[depths[i]] = Math.max(heights[depths[i]] ?? 0, sizes[i].h); });
  const tops = heights.map((_, d) => heights.slice(0, d).reduce((sum, height) => sum + height + 46, 0));
  const put = (i, left) => {
    const width = wide(i);
    places[i] = { x: left + width / 2, y: tops[depths[i]] + sizes[i].h / 2 };
    let x = left + (width - children(i).reduce((sum, child) => sum + wide(child) + 26, -26)) / 2;
    for (const child of children(i)) {
      put(child, x);
      const from = { x: places[i].x, y: places[i].y + sizes[i].h / 2 + 2 }, to = { x: places[child].x, y: places[child].y - sizes[child].h / 2 - 7 }, between = tops[depths[child]] - 26;
      lines.push(Math.abs(from.x - to.x) < 1 ? { arrow: true, to: child, points: [from, to] } : { arrow: true, curve: 'corner', to: child, points: [from, { x: from.x, y: between }, { x: to.x, y: between }, to] });
      x += wide(child) + 26;
    }
  };
  let x = 0;
  items.forEach((item, i) => { if (item.after == null) { put(i, x); x += wide(i) + 40; } });
  return { places, lines, title: above(title, x - 40) };
}
