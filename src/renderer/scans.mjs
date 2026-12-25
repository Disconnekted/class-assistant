// Reads the words on scanned pages, with Tesseract, on this computer.

import Tesseract from '/node_modules/tesseract.js/dist/tesseract.esm.min.js';
import { inColumns, startsIndented } from './columns.mjs';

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
  const lines = inColumns((data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines
    .map(({ words, baseline, bbox }) => ({ words: words.filter((word) => word.text.trim() && word.confidence >= 35), baseline, height: bbox.y1 - bbox.y0 }))
    .filter(({ words }) => words.length).map((line, i) => ({ ...line, first: i === 0 })))));
  const gaps = lines.slice(1).map((line, i) => line.baseline.y0 - lines[i].baseline.y0).filter((gap) => gap > 0).sort((a, b) => a - b);
  const usual = gaps[Math.floor(gaps.length * 0.4)] ?? 0;
  for (const [n, line] of lines.entries()) {
    const { words } = line;
    const above = lines[n - 1];
    let first = line.first || !above || (usual > 0 && line.baseline.y0 - above.baseline.y0 > usual * 1.25) || startsIndented(lines, n);
    const tall = [...words].map(({ bbox }) => bbox.y1 - bbox.y0).sort((a, b) => a - b)[words.length >> 1];
    const height = Math.min(tall * 1.35, line.height * 1.1) / scale;
    const { x0, y0, x1, y1 } = line.baseline;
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
  return items;
}
