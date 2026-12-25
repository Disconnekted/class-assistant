// Reads the words on scanned pages, with Tesseract, on this computer.

import Tesseract from '/node_modules/tesseract.js/dist/tesseract.esm.min.js';

const FEW = 15; // a page with fewer letters than this is treated as a picture
const SHARP = 2600; // pixels along the longer side: enough for small print

/** Pages that have hardly any text of their own. */
export const pagesWithoutText = ({ text, pages }) => pages.map((page, i) => [i + 1, text.slice(page.start, page.end)])
  .filter(([, words]) => words.replace(/[^\p{L}\p{N}]/gu, '').length < FEW).map(([number]) => number);

export async function openReader() {
  const reader = await Tesseract.createWorker('eng', 1, {
    workerPath: '/node_modules/tesseract.js/dist/worker.min.js', corePath: '/node_modules/tesseract.js-core', langPath: '/src/models/reading',
    workerBlobURL: false, cacheMethod: 'none', gzip: true,
  });
  await reader.setParameters({ preserve_interword_spaces: '0', user_defined_dpi: '230' });
  return reader;
}

/** @returns {Promise<object[]>} the words, in the same form that pdf.js gives text in. */
export async function readScan(reader, proxy) {
  const plain = proxy.getViewport({ scale: 1 });
  const scale = SHARP / Math.max(plain.width, plain.height);
  const viewport = proxy.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  await proxy.render({ canvas, viewport }).promise;
  const { data } = await reader.recognize(canvas, {}, { blocks: true, text: false });
  const items = [];
  const tops = (data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines.map((line) => line.baseline.y0)));
  const gaps = tops.slice(1).map((top, i) => top - tops[i]).filter((gap) => gap > 0).sort((a, b) => a - b);
  const usual = gaps[Math.floor(gaps.length * 0.4)] ?? 0;
  let above = null;
  for (const block of data.blocks ?? []) for (const paragraph of block.paragraphs) {
    let first = true;
    for (const line of paragraph.lines) {
      const words = line.words.filter((word) => word.text.trim() && word.confidence >= 35);
      if (!words.length) continue;
      const tall = [...words].map(({ bbox }) => bbox.y1 - bbox.y0).sort((a, b) => a - b)[words.length >> 1];
      const height = Math.min(tall * 1.35, (line.bbox.y1 - line.bbox.y0) * 1.1) / scale;
      const { x0, y0, x1, y1 } = line.baseline;
      if (above !== null && usual && y0 - above > usual * 1.25) first = true;
      above = y0;
      const slope = x1 > x0 ? (y1 - y0) / (x1 - x0) : 0;
      words.forEach(({ text, bbox }, i) => {
        const at = (x) => viewport.convertToPdfPoint(x, y0 + slope * (x - x0));
        const [from, to] = [at(bbox.x0), at(bbox.x1)];
        const width = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
        const dir = [(to[0] - from[0]) / width, (to[1] - from[1]) / width];
        const last = i === words.length - 1;
        items.push({ str: text, width, height, transform: [dir[0] * height, dir[1] * height, 0, 0, ...from].map((v) => Math.round(v * 1000) / 1000), newBlock: first, hasEOL: last });
        if (!last) items.push({ str: ' ' });
        first = false;
      });
    }
  }
  return items;
}
