// Finds the sentence that is about something, when the teacher doesn't say its exact words.

import { paragraphs, sentences } from './match.mjs';

const COMMON = new Set(('the a an of to in on at is are was were be been it its they their them he she his her him that this these those which what how why where when who '
  + 'whose do does did for and or but as by with from has have had not no so if than then can could will would we us you your i my me our about into part').split(' '));
const stem = (word) => word.replace(/(?:ing|ed|es|s|e)$/, '');
const keywords = (text) => new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => !COMMON.has(word)).map(stem));
const alike = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i++) sum += a[i] * b[i]; return sum; };

export const LEAST = 0.28; // below this, nothing in the PDF is about the topic
const AHEAD = 80; // pages to read ahead, so that a long book doesn't keep the computer busy
const CONTEXT = 0.4, WORDS = 0.15, SECOND_LOOK = 0.02;

/** The places on a page that a meaning can be found in, each with the sentence before it. */
export function passages(text, page, kind) {
  return paragraphs(text, page).flatMap((block) => (kind === 'paragraph' ? [block] : sentences(text, block))
    .map((range, i, all) => ({ ...range, text: tidy(text, range), before: i ? tidy(text, all[i - 1]) : '' })))
    .filter((passage) => passage.text.split(' ').length >= 3);
}
const tidy = (text, { start, end }) => text.slice(start, end).replace(/-\s*\n\s*(?=\p{Ll})/gu, '').replace(/\s+/g, ' ').trim();
const inContext = (passage) => (passage.before ? `${passage.before} ${passage.text}` : passage.text);

/** The best passages for a topic. `vectorOf` gives what the meaning model made of a text. */
export function rank(list, topic, vectorOf, { least = LEAST, most = 10 } = {}) {
  const wanted = [...keywords(topic)];
  const holds = list.map((passage) => ({ own: keywords(passage.text), near: keywords(passage.before) }));
  // A word that is everywhere in the PDF says little about which sentence is meant.
  const weight = wanted.map((word) => 1 / (1 + holds.filter(({ own }) => own.has(word)).length));
  const total = weight.reduce((a, b) => a + b, 0) || 1;
  const goal = vectorOf(topic);
  return list.map((passage, i) => {
    const shared = wanted.reduce((sum, word, w) => sum + weight[w] * (holds[i].own.has(word) ? 1 : holds[i].near.has(word) ? 0.5 : 0), 0) / total;
    const meaning = (1 - CONTEXT) * alike(vectorOf(passage.text), goal) + CONTEXT * alike(vectorOf(inContext(passage)), goal);
    return { ...passage, meaning, score: meaning + WORDS * shared };
  }).filter(({ score }) => score >= least).sort((a, b) => b.score - a.score).slice(0, most);
}

/** Keeps what the model made of each sentence, so that a question is answered quickly. */
export class MeaningFinder {
  #vectors = new Map();
  #waiting = new Map();
  #worker = null;
  #preparing = 0;

  async #learn(texts) {
    const fresh = [...new Set(texts)].filter((text) => !this.#vectors.has(text));
    for (let i = 0; i < fresh.length; i += 8) {
      const batch = fresh.slice(i, i + 8);
      const vectors = await this.#ask(batch);
      batch.forEach((text, n) => this.#vectors.set(text, vectors[n]));
    }
  }

  #ask(texts, topic) {
    if (!this.#worker) {
      this.#worker = new Worker(new URL('./meaning-worker.mjs', import.meta.url), { type: 'module' });
      this.#worker.onmessage = ({ data: { id, result, error } }) => {
        const { resolve, reject } = this.#waiting.get(id);
        this.#waiting.delete(id);
        error ? reject(new Error(error)) : resolve(result);
      };
      this.#worker.onerror = (event) => {
        for (const { reject } of this.#waiting.values()) reject(new Error(event.message));
        this.#waiting.clear();
        this.#worker = null;
      };
    }
    const id = crypto.randomUUID();
    return new Promise((resolve, reject) => { this.#waiting.set(id, { resolve, reject }); this.#worker.postMessage({ id, texts, topic }); });
  }

  /** Reads ahead, nearest pages first, until another PDF is opened. */
  async prepare(read, from) {
    const turn = ++this.#preparing;
    for (const page of nearestFirst(read.pages, from).slice(0, AHEAD)) {
      if (turn !== this.#preparing) return;
      await this.#learn(passages(read.text, page).flatMap((passage) => [passage.text, inContext(passage)]));
    }
  }
  /** Loads both models. */
  warm() { return Promise.all([this.#ask(['ready']), this.#ask(['ready'], 'ready')]); }
  forget() { this.#preparing++; this.#vectors.clear(); }

  /** @returns {Promise<{places: object[], unread: number}>} `unread` counts pages there was no time for. */
  async find(read, topic, { kind, pages = read.pages, from = 1, milliseconds = 6000 }) {
    this.#preparing++;
    await this.#learn([topic]);
    const until = Date.now() + milliseconds;
    const order = pages.length === read.pages.length ? nearestFirst(pages, from) : pages;
    const list = [];
    let done = 0;
    for (const page of order) {
      if (done && Date.now() > until) break;
      const found = passages(read.text, page, kind);
      await this.#learn(found.flatMap((passage) => [passage.text, inContext(passage)]));
      list.push(...found);
      done++;
    }
    const likely = rank(list, topic, (text) => this.#vectors.get(text));
    if (likely.length > 1) {
      const scores = await this.#ask(likely.flatMap((passage) => [passage.text, inContext(passage)]), topic);
      likely.forEach((passage, i) => { passage.order = passage.score + SECOND_LOOK * (scores[2 * i] + scores[2 * i + 1]); });
      likely.sort((a, b) => b.order - a.order);
    }
    this.prepare(read, from).catch(() => {});
    return { places: likely, unread: order.length - done };
  }

  /** How alike a text is to each of some others, from 0 to 1. */
  async alike(text, others) {
    await this.#learn([text, ...others]);
    return others.map((other) => alike(this.#vectors.get(text), this.#vectors.get(other)));
  }

  /** The sentence that says most of what a stretch of text says. */
  async gist(text, range) {
    const list = passages(text, range);
    if (!list.length) return null;
    await this.#learn(list.map((passage) => passage.text));
    const vectors = list.map((passage) => this.#vectors.get(passage.text));
    const middle = vectors[0].map((_, d) => vectors.reduce((sum, vector) => sum + vector[d], 0));
    // Writers often put the main idea first.
    const worth = vectors.map((vector, i) => alike(vector, middle) / vectors.length + (i === 0 ? 0.05 : 0));
    return list[worth.indexOf(Math.max(...worth))];
  }
}

function nearestFirst(pages, from) {
  return pages.map((page, i) => ({ page, far: Math.abs(i + 1 - from) })).sort((a, b) => a.far - b.far).map(({ page }) => page);
}
