// The pictures that a page of the book has: a class may talk about them before it reads.

/** Where the pictures stand, as shares of the page: {left, top, width, height}. Pictures cut into strips count as one; backgrounds and icons are left out. */
export function placesOf({ fnArray, argsArray }, OPS, viewport) {
  const times = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  let now = [...viewport.transform];
  const saved = [], found = [];
  fnArray.forEach((name, i) => {
    const args = argsArray[i];
    if (name === OPS.save) saved.push(now);
    else if (name === OPS.restore) now = saved.pop() ?? now;
    else if (name === OPS.transform) now = times(now, args);
    else if (name === OPS.paintFormXObjectBegin) { saved.push(now); if (args?.[0]) now = times(now, args[0]); } else if (name === OPS.paintFormXObjectEnd) now = saved.pop() ?? now;
    else if (name === OPS.paintImageXObject || name === OPS.paintInlineImageXObject) {
      const xs = [now[4], now[4] + now[0], now[4] + now[2], now[4] + now[0] + now[2]], ys = [now[5], now[5] + now[1], now[5] + now[3], now[5] + now[1] + now[3]];
      const left = Math.max(0, Math.min(...xs) / viewport.width), top = Math.max(0, Math.min(...ys) / viewport.height), right = Math.min(1, Math.max(...xs) / viewport.width), bottom = Math.min(1, Math.max(...ys) / viewport.height);
      if (right > left && bottom > top) found.push({ left, top, right, bottom });
    }
  });
  const near = 0.004;
  for (let joined = true; joined;) {
    joined = false;
    for (let i = 0; i < found.length && !joined; i += 1) for (let j = i + 1; j < found.length && !joined; j += 1) {
      const a = found[i], b = found[j];
      const strips = (Math.abs(a.left - b.left) < near && Math.abs(a.right - b.right) < near && a.top <= b.bottom + near && b.top <= a.bottom + near) || (Math.abs(a.top - b.top) < near && Math.abs(a.bottom - b.bottom) < near && a.left <= b.right + near && b.left <= a.right + near);
      if (!strips) continue;
      found[i] = { left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom) };
      found.splice(j, 1);
      joined = true;
    }
  }
  return found.map(({ left, top, right, bottom }) => ({ left, top, width: right - left, height: bottom - top })).filter(({ width, height }) => {
    const size = width * height, shape = (width * viewport.width) / (height * viewport.height);
    return size > 0.025 && size < 0.6 && shape > 0.35 && shape < 3.2;
  });
}

/** The largest pictures of a page, cut out of it, as data addresses. Those with much text on them are backgrounds. */
export async function picturesOn(proxy, OPS, many = 3) {
  const view = proxy.getViewport({ scale: 1 }), places = placesOf(await proxy.getOperatorList(), OPS, view);
  if (!places.length) return [];
  const { items } = await proxy.getTextContent();
  const words = ({ left, top, width, height }) => items.filter(({ str, transform }) => { const [x, y] = view.convertToViewportPoint(transform[4], transform[5]); return x / view.width > left && x / view.width < left + width && y / view.height > top && y / view.height < top + height && /\p{L}/u.test(str); }).reduce((sum, { str }) => sum + str.trim().split(/\s+/).length, 0);
  const good = places.filter((place) => words(place) <= 12).sort((a, b) => b.width * b.height - a.width * a.height).slice(0, many);
  if (!good.length) return [];
  const scale = Math.min(3, 2400 / Math.max(view.width, view.height)), viewport = proxy.getViewport({ scale });
  const sheet = Object.assign(document.createElement('canvas'), { width: Math.floor(viewport.width), height: Math.floor(viewport.height) });
  await proxy.render({ canvas: sheet, viewport }).promise;
  return good.sort((a, b) => a.top - b.top || a.left - b.left).flatMap(({ left, top, width, height }) => {
    const cut = Object.assign(document.createElement('canvas'), { width: Math.round(width * sheet.width), height: Math.round(height * sheet.height) }), pen = cut.getContext('2d');
    pen.drawImage(sheet, Math.round(left * sheet.width), Math.round(top * sheet.height), cut.width, cut.height, 0, 0, cut.width, cut.height);
    // One plain colour is part of the design, not a picture.
    const { data } = pen.getImageData(0, 0, cut.width, cut.height), seen = new Set();
    for (let i = 0; i < data.length; i += 4 * 997) seen.add(`${data[i] >> 4} ${data[i + 1] >> 4} ${data[i + 2] >> 4}`);
    return seen.size < 12 ? [] : [cut.toDataURL('image/jpeg', 0.88)];
  });
}
