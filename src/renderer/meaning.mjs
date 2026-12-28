// Finds the sentence that is about something, when the teacher doesn't say its exact words.

import { paragraphs, sentences } from './match.mjs';

const COMMON = new Set(('the a an of to in on at is are was were be been it its they their them he she his her him that this these those which what how why where when who '
  + 'whose do does did for and or but as by with from has have had not no so if than then can could will would we us you your i my me our about into part').split(' '));
const stem = (word) => word.replace(/(?:ing|ed|es|s|e)$/, '');
const keywords = (text) => new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => !COMMON.has(word)).map(stem));
const alike = (a, b) => { let sum = 0; for (let i = 0; i < a.length; i++) sum += a[i] * b[i]; return sum; };

export const LEAST = 0.28; // below this, nothing in the PDF is about the topic
const BEHIND = 1, AHEAD = 3; // pages to read around the one on the screen, so that a long book doesn't keep the computer busy
const SIZE = 384; // numbers for each sentence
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
  #learning = new Map(); // text to the work that is under way on it
  #waiting = new Map();
  #worker = null;
  #preparing = 0;
  #own = new Set(); // the open book's sentences
  #fresh = 0; // sentences worked out since the last time they were kept

  #book = 0; // goes up when another PDF is opened
  #saved = null; // where the open PDF's sentences are kept. A new model needs a new file name in library.js.

  /** `ahead`: whole pages, where the order may change. The model rounds each batch a little differently, so small choices keep their order. */
  async #learn(texts, ahead = false) {
    const book = this.#book;
    const all = [...new Set(texts)].filter((text) => !this.#vectors.has(text));
    const fresh = all.filter((text) => !this.#learning.has(text));
    if (ahead) fresh.sort((a, b) => a.length - b.length); // a batch takes as long as its longest text
    const batches = [];
    for (let i = 0; i < fresh.length; i += 8) batches.push(fresh.slice(i, i + 8));
    for (const batch of batches) {
      if (book !== this.#book) return;
      const wanted = batch.filter((text) => !this.#vectors.has(text) && !this.#learning.has(text)); // somebody else may have asked meanwhile
      if (!wanted.length) continue;
      const work = this.#ask(wanted).then((vectors) => {
        if (book !== this.#book) return;
        wanted.forEach((text, n) => this.#vectors.set(text, vectors[n]));
        this.#fresh += wanted.length;
      }).finally(() => { for (const text of wanted) if (this.#learning.get(text) === work) this.#learning.delete(text); });
      for (const text of wanted) this.#learning.set(text, work);
      await work;
    }
    await Promise.all(all.map((text) => this.#learning.get(text)));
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

  /** Reads the page on the screen and the ones around it. Called again when the page is turned. @param {() => number} here */
  async prepare(read, here, saved) {
    const turn = ++this.#preparing;
    const book = this.#book;
    if (saved) {
      this.#saved = saved;
      const kept = await saved.read().catch(() => null);
      if (book === this.#book) this.#recall(kept);
    }
    const done = new Set();
    for (;;) {
      if (turn !== this.#preparing) return;
      const from = here() - 1;
      const number = [from, from + 1, from - BEHIND, ...Array.from({ length: AHEAD - 1 }, (_, i) => from + 2 + i)].find((one) => read.pages[one] && !done.has(one));
      if (number === undefined) break;
      done.add(number);
      const texts = passages(read.text, read.pages[number]).flatMap((passage) => [passage.text, inContext(passage)]);
      for (const text of texts) this.#own.add(text);
      await this.#learn(texts, true);
    }
    const keep = this.#saved;
    if (keep && turn === this.#preparing && this.#fresh) {
      this.#fresh = 0;
      // Only the book's own sentences, not what was asked about it.
      const texts = [...this.#own].filter((text) => this.#vectors.has(text));
      if (!texts.length) return;
      const vectors = new Float32Array(texts.length * SIZE);
      texts.forEach((text, i) => vectors.set(this.#vectors.get(text), i * SIZE));
      await keep.write({ texts, vectors }).catch((error) => console.error(error));
    }
  }
  /** What was worked out the last time this PDF was open. */
  #recall(kept) {
    if (!kept) return;
    const size = kept.vectors.length / kept.texts.length;
    if (size !== SIZE) return;
    kept.texts.forEach((text, i) => { this.#own.add(text); if (!this.#vectors.has(text)) this.#vectors.set(text, kept.vectors.slice(i * size, (i + 1) * size)); });
  }
  /** Frees the memory of the models. The next question loads them again. */
  rest() {
    if (this.#waiting.size) return; // tried again soon
    this.#worker?.terminate();
    this.#worker = null;
  }
  /** Loads both models. */
  warm() { return Promise.all([this.#ask(['ready']), this.#ask(['ready'], 'ready')]); }
  forget() { this.#preparing++; this.#book++; this.#saved = null; this.#vectors.clear(); this.#learning.clear(); this.#own.clear(); this.#fresh = 0; }

  /** @returns {Promise<{places: object[], unread: number}>} `unread` counts pages there was no time for. */
  async find(read, topic, { kind, pages = read.pages, from = 1, here = () => from, milliseconds = 6000, skip = () => false }) {
    const book = this.#book;
    this.#preparing++;
    await this.#learn([topic]);
    const until = Date.now() + milliseconds;
    const order = pages.length === read.pages.length ? likeliestFirst(read.text, pages, from, topic) : pages;
    const list = [];
    let done = 0;
    for (const page of order) {
      if (done && Date.now() > until) break;
      const every = passages(read.text, page, kind), kept = every.filter((passage) => !skip(passage)), found = kept.length ? kept : every;
      const texts = found.flatMap((passage) => [passage.text, inContext(passage)]);
      if (kind !== 'paragraph') for (const text of texts) this.#own.add(text);
      await this.#learn(texts, true);
      list.push(...found);
      done++;
    }
    const likely = rank(list, topic, (text) => this.#vectors.get(text));
    if (likely.length > 1) {
      const scores = await this.#ask(likely.flatMap((passage) => [passage.text, inContext(passage)]), topic);
      likely.forEach((passage, i) => { passage.order = passage.score + SECOND_LOOK * (scores[2 * i] + scores[2 * i + 1]); });
      likely.sort((a, b) => b.order - a.order);
    }
    if (book === this.#book) this.prepare(read, here).catch(() => {});
    return { places: likely, unread: order.length - done };
  }

  /** The texts that fit a topic best, by place in the list. */
  async closest(topic, texts, most = 4) {
    await this.#learn([topic, ...texts]);
    const goal = this.#vectors.get(topic), scores = texts.map((text) => alike(this.#vectors.get(text), goal));
    const likely = texts.map((_, i) => i).filter((i) => scores[i] >= LEAST).sort((a, b) => scores[b] - scores[a]), rest = likely.splice(6); // reading them more closely takes time
    if (likely.length < 2) return likely;
    const second = await this.#ask(likely.map((i) => texts[i]), topic);
    const order = new Map(likely.map((i, n) => [i, scores[i] + 0.04 * second[n]]));
    return [...likely.sort((a, b) => order.get(b) - order.get(a)), ...rest].slice(0, most);
  }

  /** How alike a text is to each of some others, from 0 to 1. */
  async alike(text, others) {
    await this.#learn([text, ...others]);
    return others.map((other) => alike(this.#vectors.get(text), this.#vectors.get(other)));
  }

  /** The sentences of a paragraph, the one most likely to be its main idea first: right about four times in five. */
  async mainIdeas(text, range) {
    const list = passages(text, range);
    if (!list.length) return [];
    await this.#learn(list.map((passage) => passage.text));
    const vectors = list.map((passage) => this.#vectors.get(passage.text));
    return list.map((passage, i) => {
      const others = vectors.reduce((sum, vector, j) => sum + (i === j ? 0 : alike(vectors[i], vector)), 0) / Math.max(1, list.length - 1);
      return { ...passage, worth: 0.5 * others + clues(passage.text, i, list) };
    }).sort((a, b) => b.worth - a.worth);
  }

  /** The sentences of a paragraph that support its main idea, in order. */
  async details(text, range) {
    const [main, ...rest] = await this.mainIdeas(text, range);
    if (!main) return [];
    const near = await this.alike(main.text, rest.map((passage) => passage.text));
    return rest.filter((passage, i) => !passage.text.endsWith('?') && near[i] + (FACT.test(passage.text) ? 0.1 : 0) >= 0.15).sort((a, b) => a.start - b.start);
  }
}

// How writers show which sentence is the main idea. Chosen on practice paragraphs and checked on others.
const FACT = /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|dozen|hundred|thousand|million|half|third)s?\b|\b(?:also|such as|for example|for instance)\b/i;
const CLUES = [
  [0.2, /^(?:for (?:all )?these reasons|therefore|in (?:short|conclusion|summary|fact)|overall|as a result|clearly|so,|that is why|this (?:shows|means)|to sum up)\b/i],
  [-0.05, /^(?:for (?:example|instance)|also|in addition|another|they also|on the (?:one|other) hand|some|others|one study|before|after|during|today|now|last \w+|in \d{4}|when)\b|\b(?:also|such as|for example)\b/i],
  [-0.05, /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|dozen|hundred|thousand|million|half|third)s?\b/i],
  [-0.05, /(?<=\s)(?!I\b)\p{Lu}\p{L}+/u], // a name
  [0.05, /\b(?:important|should|must|many|several|both|useful|dangerous|not (?:as|always)|never|ways?|reasons?|helpful|well adapted|changed|most)\b/i],
  [-0.5, /\?$/],
];
const TURN = /^(?:however|but|yet|in fact|in reality|actually|instead|these days|still)\b/i;
function clues(sentence, i, list) {
  return CLUES.reduce((sum, [worth, pattern]) => sum + (pattern.test(sentence) ? worth : 0), 0)
    + (i === 0 ? 0.15 : 0) + (list[i - 1]?.text.endsWith('?') ? 0.2 : 0) + (i > 0 && i <= 2 && i < list.length - 1 && TURN.test(sentence) ? 0.25 : 0);
}

/** There may not be time for every page of a long book: first those that share words with the topic, then the nearest. */
export function likeliestFirst(text, pages, from, topic) {
  const wanted = [...keywords(topic)];
  const has = pages.map((page) => { const own = keywords(text.slice(page.start, page.end)); return wanted.map((word) => own.has(word)); });
  const weight = wanted.map((_, w) => 1 / (1 + has.filter((own) => own[w]).length)); // a word that is on every page says little
  return pages.map((page, i) => ({ page, shared: has[i].reduce((sum, yes, w) => sum + (yes ? weight[w] : 0), 0), far: Math.abs(i + 1 - from) }))
    .sort((a, b) => b.shared - a.shared || a.far - b.far).map(({ page }) => page);
}
