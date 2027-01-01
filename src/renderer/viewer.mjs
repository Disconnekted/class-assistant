// Shows the pages of a PDF, drawing only the ones near the part being looked at.

import * as pdfjs from '/node_modules/pdfjs-dist/build/pdf.min.mjs';
import { draw } from './hand.mjs';
import { drawMarks } from './marks.mjs';

const PDFJS = '/node_modules/pdfjs-dist';
pdfjs.GlobalWorkerOptions.workerSrc = `${PDFJS}/build/pdf.worker.min.mjs`;

export const { OPS } = pdfjs;
export const loadPdf = (bytes) => pdfjs.getDocument({
  data: bytes, // a Uint8Array, which can't be used again afterwards
  cMapUrl: `${PDFJS}/cmaps/`, standardFontDataUrl: `${PDFJS}/standard_fonts/`, wasmUrl: `${PDFJS}/wasm/`, iccUrl: `${PDFJS}/iccs/`,
}).promise;

export class Viewer {
  constructor(scroller, holder) {
    this.scroller = scroller;
    this.holder = holder;
    this.pages = [];
    this.scale = 1;
    this.side = null; // the numbers of the pages shown side by side
    this.focus = null; // the one of them that instructions are about
    this.onLayout = () => {};
    for (const type of ['wheel', 'pointerdown', 'touchstart', 'keydown']) scroller.addEventListener(type, () => { this.turning = null; }, { passive: true }); // now the teacher decides where it goes
    scroller.addEventListener('wheel', () => this.stepBack(), { passive: true });
    // While the teacher draws, the page stays where it is.
    holder.addEventListener('pointerdown', () => clearTimeout(this.leaving), true);
    const soon = () => { if (this.lens) { clearTimeout(this.leaving); this.leaving = setTimeout(() => this.stepBack(), 1500); } };
    for (const type of ['pointerup', 'pointercancel', 'blur']) addEventListener(type, soon, true); // also when the pointer was let go somewhere else
    holder.addEventListener('pointerdown', (event) => { const page = event.target.closest('.page'); if (page) this.setFocus(Number(page.dataset.number)); }, true);
  }

  /** Shows only these pages, next to each other. `margins` has the blank space at the left and right of each page, which is hidden. */
  together(numbers, margins = this.margins) {
    this.stepBack(true);
    this.turning = null;
    this.margins = margins;
    const kept = this.side ? this.before : { scale: this.scale, page: this.pageInView() };
    const focus = this.pageInView();
    this.side = [...numbers];
    this.before = kept;
    this.holder.classList.add('together');
    for (const { number, element } of this.pages) { element.hidden = !numbers.includes(number); element.style.order = numbers.indexOf(number); }
    this.setFocus(numbers.includes(focus) ? focus : numbers[0]);
    this.fillWidth();
    this.scroller.scrollTo(0, 0);
    if (!this.resizing) (this.resizing = new ResizeObserver(() => this.side && this.fillWidth())).observe(this.scroller);
  }

  #margins({ number }) { return (this.side && this.margins?.get(number)) || [0, 0]; }

  /** Goes back to all the pages, one under another. */
  apart(number = this.focus) {
    if (!this.side) return;
    this.side = this.focus = this.usual = null;
    this.holder.classList.remove('together');
    for (const { element } of this.pages) { element.hidden = false; element.style.order = ''; element.classList.remove('focus'); }
    this.#layOut();
    this.zoom(this.before.scale / this.scale);
    this.fit();
    this.goTo(number, false);
    this.onLayout();
  }

  setFocus(number) {
    if (!this.side?.includes(number)) return;
    this.focus = number;
    for (const page of this.pages) page.element.classList.toggle('focus', page.number === number);
    this.onLayout();
  }

  /** How wide the pages are at their real size. */
  #widest() {
    const wide = (page) => page.viewport.width - this.#margins(page).reduce((a, b) => a + b);
    return this.side ? this.side.reduce((sum, number) => sum + wide(this.pages[number - 1]), 0) : Math.max(...this.pages.map(wide));
  }
  #room() { return this.scroller.clientWidth - 40 - (this.side ? (this.side.length - 1) * 18 : 0); }

  async show(pdf) {
    this.close();
    this.pdf = pdf;
    this.observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const page = this.pages[entry.target.dataset.number - 1];
        if (!page) continue;
        page.near = entry.isIntersecting;
        page.near ? this.#draw(page) : this.#clear(page);
      }
    }, { root: this.scroller, rootMargin: '800px 0px' });
    const pages = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const proxy = await pdf.getPage(number);
      if (this.pdf !== pdf) return false;
      const viewport = proxy.getViewport({ scale: 1 });
      const element = document.createElement('div');
      element.className = 'page';
      element.dataset.number = number;
      const layers = ['under', 'over'].map((name) => {
        const layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        layer.setAttribute('viewBox', `0 0 ${viewport.width} ${viewport.height}`);
        layer.classList.add(name);
        return layer;
      });
      element.append(...layers);
      pages.push({ number, proxy, viewport, element, under: layers[0], over: layers[1] });
    }
    this.pages = pages;
    const widest = Math.max(...pages.map((page) => page.viewport.width));
    this.scale = Math.min(1.6, Math.max(0.5, (this.scroller.clientWidth - 50) / widest));
    this.#layOut();
    this.holder.replaceChildren(...pages.map((page) => page.element));
    for (const page of pages) this.observer.observe(page.element);
    this.scroller.scrollTo(0, 0);
    return true;
  }

  close() {
    this.stepBack(true);
    this.turning = null;
    this.side = this.usual = this.focus = this.lit = null;
    this.margins = undefined;
    this.holder.classList.remove('together');
    this.observer?.disconnect();
    this.pdf?.loadingTask.destroy();
    this.pdf = null;
    this.pages = [];
    this.holder.replaceChildren();
  }

  /** @param plan when the strokes of new marks are drawn, from planStrokes */
  showMarks(marks, plan) {
    const used = new Map();
    for (const mark of marks) for (const number of mark.boxes ? new Set(mark.boxes.map((b) => b.page)) : [mark.page]) {
      used.has(number) ? used.get(number).push(mark) : used.set(number, [mark]);
    }
    for (const page of this.pages) {
      if (!used.has(page.number) && !page.under.firstChild && !page.over.firstChild) continue;
      const { under, over, moves } = drawMarks(used.get(page.number) ?? [], page, plan);
      page.under.replaceChildren(...under);
      page.over.replaceChildren(...over);
      for (const [element, stroke, how] of moves) draw(element, stroke, how, performance.now());
    }
  }

  /** Marks that come back into sight appear softly. */
  fadeIn() { for (const page of this.pages) if (page.near) for (const layer of [page.under, page.over]) layer.animate({ opacity: [0, 1] }, 450); }

  /** Dims the pages except for some boxes. Null ends it. @returns whether anything changed */
  light(boxes) {
    const was = Boolean(this.lit);
    this.lit = boxes?.length ? { page: boxes[0].page, boxes, seen: false } : null;
    for (const { element } of this.pages) element.querySelector('.dim')?.remove();
    if (!boxes) return was;
    for (const page of this.pages) {
      const { width, height } = page.viewport, room = 6;
      const mine = boxes.filter((box) => box.page === page.number).flatMap(({ corners }) => corners.map((corner) => page.viewport.convertToViewportPoint(...corner)));
      const [left, right, top, bottom] = mine.length ? [Math.min(...mine.map(([x]) => x)) - room, Math.max(...mine.map(([x]) => x)) + room, Math.min(...mine.map(([, y]) => y)) - 4, Math.max(...mine.map(([, y]) => y)) + 4] : [0, 0, 0, 0];
      const dim = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      dim.setAttribute('viewBox', `0 0 ${width} ${height}`);
      dim.classList.add('dim');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M0 0H${width}V${height}H0Z${mine.length ? `M${left} ${top}V${bottom}H${right}V${top}Z` : ''}`);
      dim.append(path);
      page.element.append(dim);
    }
    return true;
  }

  /** Ends the dimming once its page has been turned away. */
  checkLight() {
    if (!this.lit) return;
    if (this.pagesShown().includes(this.lit.page)) this.lit.seen = true; else if (this.lit.seen) this.light(null);
  }

  /** Whether a box is in the part that is not dimmed. */
  inLight({ page, corners }) {
    const all = this.lit?.boxes.filter((box) => box.page === page).flatMap((box) => box.corners) ?? [];
    if (!all.length) return false;
    return corners.every(([x, y]) => x >= Math.min(...all.map(([a]) => a)) - 8 && x <= Math.max(...all.map(([a]) => a)) + 8 && y >= Math.min(...all.map(([, b]) => b)) - 8 && y <= Math.max(...all.map(([, b]) => b)) + 8);
  }

  /** `itself`: the app makes room, so the size that the teacher chose comes back afterwards. */
  zoom(factor, itself = false) {
    if (!itself) this.usual = null;
    this.stepBack(true);
    this.turning = null;
    const { scroller } = this;
    const middle = (scroller.scrollTop + scroller.clientHeight / 2) / scroller.scrollHeight;
    this.scale = Math.min(4, Math.max(0.4, this.scale * factor));
    this.#layOut();
    scroller.scrollTop = middle * scroller.scrollHeight - scroller.clientHeight / 2;
    for (const page of this.pages) if (page.near) this.#draw(page);
  }

  /** The height on a page, in its own units, of the middle of the part on the screen. */
  middleOf(number) {
    const { element, viewport } = this.pages[number - 1];
    const start = element.offsetTop, screen = this.scroller.scrollTop;
    const top = Math.max(start, screen), bottom = Math.min(start + element.offsetHeight, screen + this.scroller.clientHeight);
    return bottom > top ? ((top + bottom) / 2 - start) / this.scale : viewport.height / 2;
  }

  goToMark(mark) {
    if (mark.boxes) return this.reveal(mark.boxes[0]);
    const page = this.pages[mark.page - 1];
    const corner = mark.points ? mark.points[0] : page.viewport.convertToPdfPoint(mark.x, mark.y);
    this.reveal({ page: mark.page, corners: [corner] });
  }

  /** Makes the pages as wide as the screen allows, for reading from the back of a room. */
  fillWidth() {
    this.zoom(this.#room() / this.#widest() / this.scale, true);
  }

  /** Makes room for the board, and goes back to the old size when it closes. */
  makeRoom(open) {
    if (!this.pages.length || this.scroller.clientWidth < 80) return;
    if (this.side) return this.fillWidth();
    // The line at the top of the window stays there.
    const { scroller } = this;
    const page = this.pages[this.pageInView() - 1].element;
    const part = (scroller.scrollTop - page.offsetTop) / page.offsetHeight;
    if (this.usual || open) { this.usual ??= this.scale; const { usual } = this; if (usual !== this.scale) this.zoom(usual / this.scale, true); this.fit(); if (!open) this.usual = null; }
    scroller.scrollTop = page.offsetTop + part * page.offsetHeight;
  }

  /** Makes the pages narrower if they no longer fit beside the panel. */
  fit() {
    const widest = this.#widest() * this.scale;
    const room = this.#room();
    if (widest > room) this.zoom(room / widest, true);
  }

  pageInView() {
    if (this.side) return this.focus;
    // Counted in the layout, which stays the same while the pages are shown closer.
    const middle = this.scroller.scrollTop + this.scroller.clientHeight / 2;
    const page = this.pages.find(({ element }) => element.offsetTop + element.offsetHeight >= middle);
    return page?.number ?? this.pages.length;
  }

  /** Waits until the pages have stopped moving, after a page turn. */
  async settled() {
    if (this.turning) this.scroller.scrollTo({ top: this.turning.top, behavior: 'instant' });
    this.turning = null;
  }

  /** The pages the class can see now, the one being looked at first. A strip at the edge of the screen doesn't count. */
  pagesShown() {
    if (this.side) return [this.focus, ...this.side.filter((number) => number !== this.focus)];
    const here = this.pageInView(), top = this.scroller.scrollTop, bottom = top + this.scroller.clientHeight;
    const seen = ({ element }) => Math.min(element.offsetTop + element.offsetHeight, bottom) - Math.max(element.offsetTop, top);
    return [here, ...this.pages.filter((page) => page.number !== here && seen(page) >= (bottom - top) * 0.25).map(({ number }) => number)];
  }

  goTo(number, smooth = true) {
    const page = this.pages[number - 1];
    if (this.side && page) { if (this.side.includes(number)) return this.setFocus(number); return this.apart(number); }
    if (page) { this.stepBack(); this.#scrollTo(page.element.offsetTop - 12, smooth, true); }
  }

  /** Glides to a place nearby. Far away it is there at once, because everybody would wait for a blur. */
  #scrollTo(wanted, smooth = true, turns = false) {
    const { scroller } = this;
    const top = Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, wanted)), far = Math.abs(top - scroller.scrollTop);
    const glide = smooth && far > 1 && far < scroller.clientHeight * 2;
    scroller.scrollTo({ top, behavior: glide ? 'smooth' : 'instant' });
    this.headed = glide ? { top, until: performance.now() + 700 } : null;
    const turning = this.turning = glide && turns ? { top } : null;
    if (turning) scroller.addEventListener('scrollend', () => { if (this.turning === turning) this.turning = null; }, { once: true });
  }

  reveal({ page: number, corners }, covered = 0) {
    const page = this.pages[number - 1];
    if (this.side) this.side.includes(number) ? this.setFocus(number) : this.apart(number);
    const top = page.element.offsetTop + page.viewport.convertToViewportPoint(...corners[0])[1] * this.scale;
    const { scroller } = this;
    const height = Math.max(120, scroller.clientHeight - covered); // a card may lie over the lower part
    const visible = top > scroller.scrollTop + 40 && top < scroller.scrollTop + height - 80;
    if (!visible) { this.stepBack(); this.#scrollTo(top - height / 3); }
  }

  /**
   * Moves to a part of a page and a little closer to it, so that everybody sees where something is about to be written.
   * @param {{left: number, top: number, right: number, bottom: number}} part in the page as it is shown. `left` and `right`: all that is printed there, which stays whole.
   * @param {number} lasts how long the writing takes. After that, the page goes back to its size.
   * @returns {number} the time to wait before writing, in milliseconds
   */
  approach(number, part, lasts) {
    const { scroller, holder, scale } = this, page = this.pages[number - 1];
    const [wide, high] = [scroller.clientWidth, scroller.clientHeight];
    if (this.side || !page || wide < 80) return 0;
    const top = page.element.offsetTop + part.top * scale, bottom = page.element.offsetTop + part.bottom * scale, tall = bottom - top;
    let at = this.headed?.until > performance.now() ? this.headed.top : scroller.scrollTop;
    if (tall < high - 80 && (top < at + 30 || bottom > at + high - 40)) { this.#scrollTo((top + bottom) / 2 - high / 2); at = Math.max(0, Math.min(scroller.scrollHeight - high, (top + bottom) / 2 - high / 2)); }
    const far = Math.abs(at - scroller.scrollTop), wait = far > 1 && far < high * 2 ? 450 : 0;
    const across = (part.right - part.left) * scale;
    const closer = Math.min(1.3, (wide - 24) / across, (high - 90) / tall);
    if (closer < 1.05) { this.stepBack(); return wait; }
    const middle = (top + bottom) / 2 - at, room = (tall * closer) / 2 + 30;
    const shownAt = Math.max(room, Math.min(high - room, middle));
    const center = page.element.offsetLeft + ((part.left + part.right) / 2) * scale - scroller.scrollLeft, side = (across * closer) / 2 + 10;
    const x = scroller.scrollLeft + (center * closer - Math.max(side, Math.min(wide - side, center))) / (closer - 1), y = at + (middle * closer - shownAt) / (closer - 1);
    scroller.classList.add('closer');
    this.#lens(`translate(${x * (1 - closer)}px, ${y * (1 - closer)}px) scale(${closer})`, 500);
    this.leaving = setTimeout(() => this.stepBack(), 500 + lasts + 1500);
    return Math.max(wait, 350);
  }

  /** Shows the pages in their own size again. */
  stepBack(atOnce = false) {
    clearTimeout(this.leaving);
    if (!this.lens || (this.back && !atOnce)) return;
    if (!atOnce) this.#lens('none', 500); else { this.lens.cancel(); this.lens = null; }
    if (atOnce) this.scroller.classList.remove('closer');
  }

  #lens(transform, duration) {
    clearTimeout(this.leaving);
    const from = this.lens ? getComputedStyle(this.holder).transform : 'none';
    const lens = this.holder.animate([{ transform: from }, { transform }], { duration, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' });
    this.lens?.cancel();
    this.lens = lens;
    this.back = transform === 'none';
    if (transform === 'none') lens.onfinish = () => { if (this.lens === lens) this.stepBack(true); };
  }

  /** The page under the pointer, with the point as shown (`shown`) and in PDF units (`point`). */
  locate(event, page = this.pages[event.target.closest?.('.page')?.dataset.number - 1]) {
    if (!page) return null;
    const box = page.element.getBoundingClientRect(), size = this.scale * (box.width / page.element.offsetWidth || 1); // larger while the pages are shown closer
    const shown = [(event.clientX - box.left) / size, (event.clientY - box.top) / size];
    return { page, shown, point: page.viewport.convertToPdfPoint(...shown) };
  }

  #layOut() {
    for (const page of this.pages) {
      const { element, viewport } = page;
      const [left, right] = this.#margins(page).map((blank) => blank * this.scale);
      element.style.clipPath = left || right ? `inset(-6px ${right - 6}px -6px ${left - 6}px)` : '';
      element.style.marginInline = left || right ? `${-left}px ${-right}px` : '';
      element.style.width = `${Math.floor(viewport.width * this.scale)}px`;
      element.style.height = `${Math.floor(viewport.height * this.scale)}px`;
    }
  }

  async #draw(page) {
    // Very large pages are drawn less finely, because a canvas can only be so big.
    const { width, height } = page.viewport;
    const pixels = Math.min(this.scale * window.devicePixelRatio, 4, Math.sqrt(3e7 / (width * height)));
    if (page.drawnAt === pixels) return;
    page.task?.cancel();
    page.drawnAt = pixels;
    const viewport = page.proxy.getViewport({ scale: pixels });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    const task = page.task = page.proxy.render({ canvas, viewport });
    try {
      await task.promise;
      if (page.task !== task) return;
      page.canvas?.remove();
      page.canvas = canvas;
      page.element.prepend(canvas);
    } catch (error) {
      if (error?.name !== 'RenderingCancelledException') console.warn(`Page ${page.number} could not be drawn`, error);
    }
  }

  #clear(page) {
    page.task?.cancel();
    page.canvas?.remove();
    page.task = page.canvas = page.drawnAt = null;
  }
}
