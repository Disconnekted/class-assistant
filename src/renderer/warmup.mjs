// "Warm up": a few minutes before a passage is read. The class thinks about the topic, a few new words and the kind of text, and guesses.
// The page is covered meanwhile, so that nobody reads ahead, and nothing shows what the passage says until it has been read.

import { mix } from './activity-talk.mjs';
import { thingsIn, wordInPassage } from './page-warmup.mjs';
import { readUnpicture } from './board-talk.mjs';
import { placeIn, readSwap, sourceOf } from './photo-talk.mjs';
import { cluesIn, settleType, typeChoices, TYPES } from './text-type.mjs';
import { checkOpeners, checkPairs, guessesFrom, openerStarter, readWarmTalk, readWarmUp } from './warmup-talk.mjs';

const make = (tag, props = {}, ...children) => { const element = Object.assign(document.createElement(tag), props); element.append(...children.filter((one) => one != null)); return element; };
const WORDS = 3, PRINTED = 6, TILES = 3;
const LONG = 5 * 60000; // longer than this takes time from the reading
const OVER = 5 * 60000, OLD = 30 * 60000; // after that the next "warm up" is for another class, or another lesson
const SEEN_AS = [[/^(?:video|computer|online)\s+games?$|^gam(?:es|ing)$/i, 'game controller']]; // what has no photo of its own
const SAYINGS = /^\W*(?:read\s+(?:the|this|that|your|number)\b.*|go\s+ahead|all\s?right|(?:that[’']?s\s+|it[’']?s\s+)?(?:very|really|so|how)\s+(?:interesting|good|nice|funny|cool|true|exciting|lovely)|(?:good|nice|great|interesting)\s+(?:idea|ideas|answer|one|job|try|point|question))\W*$/i; // not something that a student thought of
const NAMES = { know: 'What do you know?', words: 'New words', type: 'What kind of text is it?', guess: 'Guess before you read' };

/** A guess as a question for everybody. */
export const asQuestion = ({ says, yes, right, sentence, source, vote }) => ({
  question: `Does the passage say this? “${says}”`, options: ['Yes', 'No'], answer: yes ? 'Yes' : 'No', sentence,
  detail: `${vote === null ? '' : `We guessed ${vote ? 'yes' : 'no'}${vote === yes ? ', and that was right' : ''}. `}The passage says: ${source ? `“${source}”` : right}`,
});

/**
 * @param {{$: Function, desktop: object, say: Function, warn: Function,
 *   passage(): Promise<{key: string, page: number, title: string, text: string, doc: object, sentences: {text: string}[], still(): boolean, printed: {page: number, asks: string[], words: {word, meaning, noun}[]}, pictures(): Promise<string[]>} | {message: string}>,
 *   begin(title: string, text: string): Promise<{about, see, asks, kind} | null>, pairs(title: string, text: string): Promise<{pairs: {right, wrong}[], known: Map} | null>,
 *   words(warm: {page: number, doc: object}, named: string[]): AsyncGenerator<{word: string, meaning: string}>, picture(text: string): string | null, ideasIn(text: string): string[] | null,
 *   pdf(): string, go(page: number): void, check(items: object[]): void, busy(): boolean, learn(words: object[]): void, onOpen(): void}} app
 */
export function createWarmUp({ $, desktop, say, warn, passage, begin, pairs, words, picture, ideasIn, pdf, go, check, busy, learn, onOpen }) {
  const box = $('warmup'), viewer = $('viewer');
  const known = new Map(); // {[PDF and page]: a warm-up}, until the app is closed
  const lastRead = new Map(); // {[PDF]: its newest warm-up}
  let now = null; // the warm-up that is open
  let run = 0, drawings = null, tooLong;

  // It lies over the pages alone, so that what stands beside them can still be used.
  const place = () => { if (now) Object.assign(box.style, { left: `${viewer.offsetLeft}px`, top: `${viewer.offsetTop}px`, width: `${viewer.offsetWidth}px`, height: `${viewer.offsetHeight}px` }); };
  new ResizeObserver(place).observe(viewer);

  const stepsOf = (warm) => ['know', ...(warm.words.length || !warm.wordsDone ? ['words'] : []), 'type', 'guess'];
  const step = () => now.step;
  const hidesMore = () => (step() === 'words' ? now.words.some(({ shown }) => !shown) : step() === 'type' && !now.typeShown);

  function symbol(name) {
    if (!name) return null;
    const art = drawings?.[name];
    return make('span', { className: 'symbol' }, art ? make('img', { alt: '', src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${art}</svg>`)}` }) : name);
  }
  function chips(list) {
    return make('div', { className: 'warm-ideas' }, ...list.map((idea, i) => {
      const chip = make('button', { textContent: idea, title: 'Press to take this away' });
      chip.onclick = () => { list.splice(i, 1); draw(); };
      return chip;
    }));
  }

  const draws = {
    know() {
      const ask = now.asks[now.ask % Math.max(1, now.asks.length)];
      const side = now.tiles.length ? make('div', { className: 'warm-tiles' }, ...now.tiles.map((tile) => ({ tile, ...tile })).map(({ tile, src, name, symbol: mark }) => make('figure', { className: src ? '' : 'drawn', title: src ? name ? 'Press for another photo' : 'Press to take this away' : '', onclick: () => { if (src) showPhoto(change(now, tile)); } }, src ? make('img', { src, alt: name }) : symbol(mark), name ? make('figcaption', { textContent: name }) : null))) : null;
      return [make('div', { className: side ? 'warm-know' : 'warm-know alone' }, side, make('div', {},
        now.title ? make('p', { className: 'warm-title', textContent: now.printed.asks.includes(ask) && !now.again ? `${now.title} · from page ${now.printed.page}` : now.title }) : null,
        make('h2', { textContent: now.again ? 'What did we think before? What is new to you now?' : ask ?? (now.title ? 'Look at the title. What do you think of?' : 'What do you think this passage is about?') }),
        now.again ? null : make('p', { className: 'warm-start', textContent: `You can start like this: “${ask ? openerStarter(ask) : now.title ? 'I think of …' : 'I think it is about …'}”` }),
        chips(now.ideas)))];
    },
    words() {
      if (!now.words.length) return [make('h2', { textContent: 'Choosing a few words…' })];
      const from = now.printed.words.length ? `The key words on page ${now.printed.wordsPage}` : `You will meet these words in ${now.title ? `“${now.title}”` : 'the passage'}`;
      return [make('p', { className: 'warm-title', textContent: from }), make('h2', { textContent: 'What do you think these words mean?' }), make('div', { className: now.words.length > 3 ? 'warm-words many' : 'warm-words' }, ...now.words.map((one) => {
        // Once the meaning is shown, the words around it in the passage show what it has to do with it.
        const place = one.shown && one.place && (now.words.length <= WORDS || one === now.latest) ? make('i', {}, '“', one.place.before, make('mark', { textContent: one.place.word }), one.place.after, '”') : null;
        const card = make('button', { className: one.shown ? 'shown' : '' }, one.photo ? make('img', { src: one.photo, alt: '' }) : symbol(one.symbol) ?? '', make('b', { textContent: one.word }), make('span', { textContent: one.shown ? one.meaning : '?' }), place);
        card.onclick = () => { one.shown = true; now.latest = one; draw(); };
        return card;
      }))];
    },
    type() {
      const { name, parts, look } = TYPES[now.type], clues = now.typeShown ? cluesIn(now.type, now.text) : [];
      return [make('p', { className: 'warm-title', textContent: now.title }), make('h2', { textContent: now.typeShown ? name : 'What kind of text do you think it is?' }),
        make('div', { className: 'warm-types' }, ...now.types.map((type) => {
          const button = make('button', { textContent: TYPES[type].name, className: !now.typeShown ? '' : type === now.type ? 'right' : 'rest' });
          // After that, a press on another one puts a mistake of the app right.
          if (now.typeShown && type !== now.type) button.title = 'Press if this is the right kind';
          button.onclick = () => { if (now.typeShown) now.type = type; now.typeShown = true; draw(); };
          return button;
        })),
        now.typeShown ? make('ol', { className: 'warm-parts' }, ...parts.map((part) => make('li', { textContent: part }))) : null,
        clues.length ? make('p', { className: 'warm-clues' }, 'Words to look for: ', ...clues.map((clue) => make('b', { textContent: clue }))) : null,
        now.typeShown ? make('p', { className: 'warm-start', textContent: look }) : null];
    },
    guess() {
      if (!now.guesses.length) {
        return [make('p', { className: 'warm-title', textContent: now.title }), make('h2', { textContent: now.pairsDone ? 'What will the passage tell us? Guess!' : 'Writing something to guess…' }),
          make('p', { className: 'warm-start', textContent: 'You can start like this: “I think it will tell us …”' }), chips(now.hopes)];
      }
      return [make('h2', { textContent: 'Will the passage say this? Guess!' }), make('ol', { className: 'warm-guesses' }, ...now.guesses.map((one, i) => make('li', {}, make('b', { textContent: i + 1 }), make('span', { textContent: one.says }),
        ...[true, false].map((yes) => {
          const button = make('button', { textContent: yes ? 'Yes' : 'No' });
          button.setAttribute('aria-pressed', one.vote === yes);
          button.onclick = () => { one.vote = one.vote === yes ? null : yes; draw(); };
          return button;
        })))), make('p', { className: 'warm-start', textContent: 'You can start like this: “I think so, because …”' }), now.hopes.length ? chips(now.hopes) : null];
    },
  };

  let drawn = '';
  function draw() {
    if (!now) return;
    const steps = stepsOf(now), at = steps.indexOf(step());
    $('warm-label').textContent = now.again ? 'Our ideas' : `Warm-up ${at + 1} of ${steps.length} · ${NAMES[step()]}`;
    const body = $('warm-body');
    body.dataset.step = box.dataset.step = step();
    body.classList.toggle('fresh', drawn !== `${now.key} ${step()}`); // comes in once, not with each idea
    drawn = `${now.key} ${step()}`;
    body.replaceChildren(...draws[step()]().filter(Boolean));
    $('warm-back').hidden = !at || now.again;
    $('warm-other').hidden = step() !== 'know' || now.asks.length < 2 || now.again;
    $('warm-next').hidden = now.again;
    $('warm-next').textContent = hidesMore() ? step() === 'words' ? 'Show a meaning' : 'Show the answer' : at + 1 < steps.length ? 'Next' : 'Now read';
    $('warm-read').hidden = !now.again && at + 1 === steps.length && !hidesMore();
    $('warm-read').textContent = now.again ? 'Close' : 'Read now';
  }

  function open(warm) {
    now = warm;
    onOpen();
    warm.seen = Date.now();
    box.hidden = false;
    document.body.classList.add('warming');
    place();
    if (!drawings) { drawings = {}; import('./drawings.mjs').then(({ DRAWINGS }) => { drawings = DRAWINGS; draw(); }).catch(console.error); }
    draw();
    clearTimeout(tooLong);
    if (!warm.again) tooLong = setTimeout(() => say('You have warmed up for five minutes. Say “now read” to begin the passage.'), LONG);
  }
  function close() {
    clearTimeout(tooLong);
    if (now) now.seen = Date.now();
    now = null;
    box.hidden = true;
    document.body.classList.remove('warming');
  }

  /** Real pictures: first those that the book has here, then photos of what the passage is about. Until a photo is there, a small drawing. */
  function look(warm, still, topics) {
    const last = (text) => text.toLowerCase().split(/\s+/).at(-1).replace(/(?:es|s)$/, '');
    warm.topics = [...new Set([...(warm.topics ?? []), ...topics])];
    warm.looking = Promise.resolve(warm.looking).then(async () => {
      const refresh = () => { if (now === warm && !warm.again) draw(); };
      if (!warm.pictured) { warm.tiles = (await warm.pictures().catch(() => [])).slice(0, TILES).map((src) => ({ src, name: '' })); if (!still()) return; warm.pictured = true; refresh(); }
      for (const topic of topics) {
        if (!still()) return;
        // A drawing that stands there already may still get its photo, unless it was turned down.
        const there = warm.tiles.find(({ name }) => name && last(name) === last(topic));
        if (there ? there.src || there.refused : warm.tiles.length >= TILES) continue;
        const tile = there ?? { name: topic, symbol: picture(topic) };
        if (tile.symbol && !there) { warm.tiles.push(tile); refresh(); }
        const photo = await desktop.photo(SEEN_AS.find(([pattern]) => pattern.test(topic))?.[1] ?? topic).catch(() => null);
        if (!photo?.picture) continue;
        tile.src = photo.picture;
        if (!warm.tiles.includes(tile)) warm.tiles.push(tile);
        refresh();
      }
    }).catch(console.warn);
    return warm.looking;
  }
  /** It does not come back with the next "warm up" either. */
  const drop = (warm, tile) => { if (!warm.tiles.includes(tile)) return; warm.tiles.splice(warm.tiles.indexOf(tile), 1); warm.topics = (warm.topics ?? []).filter((topic) => topic.toLowerCase() !== tile.name.toLowerCase()); };
  const photoOfOne = (one) => one.src ?? one.photo;
  /** Another photo in the place of this one. A wrong one never comes back. Without another one, the small drawing stays. */
  async function change(warm, one, { bad = false, said = false } = {}) {
    const old = photoOfOne(one), from = sourceOf(old), named = one.name ?? one.word;
    const refresh = () => { if (now === warm) draw(); };
    const put = (picture) => { if ('word' in one) one.photo = picture; else one.src = picture; };
    if (!from) { put(undefined); if (!one.symbol && !('word' in one)) drop(warm, one); refresh(); return { done: true, message: 'Took the picture away.' }; }
    const found = await desktop.photo(from.topic, from.file, bad).catch(() => null);
    if (photoOfOne(one) !== old || !('word' in one || warm.tiles.includes(one))) return { done: true, message: '' };
    if (!found) return { done: false, message: 'I couldn\'t get another picture. Check the internet connection.' };
    if (!found.picture && said && !bad) return { done: false, message: `I have no other good photo of ${named}.` };
    put(found.picture);
    if (!found.picture) { one.refused = true; one.symbol ??= picture(named); if (!one.symbol && !('word' in one)) drop(warm, one); }
    refresh();
    return { done: true, message: found.picture ? `Here is another photo of ${named}.` : `I have no other good photo of ${named}, so I took it away.` };
  }
  const showPhoto = async (changing) => { const { done, message } = await changing; if (message) (done ? say : warn)(message); };
  /** "Change the water picture", "Remove the picture": the one named, or the only one. */
  function onPhoto(talk) {
    const list = (step() === 'know' ? now.tiles : step() === 'words' ? now.words : []).filter(photoOfOne), warm = now;
    const key = (text) => text.toLowerCase().replace(/^(?:the|an?)\s+/, '').replace(/(?:es|s)$/, '');
    const nth = placeIn(talk.of, list.length), one = nth >= 0 ? list[nth] : talk.of ? list.find((each) => key(each.name ?? each.word) === key(talk.of)) : list.length === 1 ? list[0] : null;
    if (!list.length) return null;
    if (talk.do === 'unpicture' && (talk.all || one)) {
      for (const each of talk.all ? list : [one]) { if ('word' in each) each.photo = undefined; else drop(warm, each); }
      draw();
      return { done: true, message: talk.all ? 'Removed the photos.' : 'Removed the photo.' };
    }
    if (!one) return { done: false, message: talk.of ? `There is no photo of ${talk.of} here.` : `Which one? Say “change the ${list.map((each) => each.name ?? each.word).find(Boolean)?.toLowerCase() ?? 'first'} picture”.` };
    showPhoto(change(warm, one, { bad: Boolean(talk.bad), said: true })); // not waited for: what is said next counts at once
    return { done: true, message: 'Looking for another photo…' };
  }
  /** One of the words. Only a thing gets a picture: to train a dog has nothing to do with a railway. */
  function add(warm, { word, meaning, noun }, still) {
    const thing = noun ?? new RegExp(`\\b(?:an?|the|this|these|those|some|many|its|their|his|her)\\s+${word}s?\\b`, 'i').test(warm.text);
    const one = { word, meaning, symbol: noun === false ? null : picture(word), place: wordInPassage(word, warm.sentences.map(({ text }) => text)), shown: false };
    warm.words.push(one);
    if (thing) desktop.photoTopic(word).then((fits) => (fits === 'fine' && still() ? desktop.photo(word) : null)).then((photo) => { if (photo?.picture) { one.photo = photo.picture; if (now === warm && !warm.again) draw(); } }).catch(() => {});
  }
  /** Gets everything ready, first what is shown first. The class can begin at once. */
  async function fill(warm) {
    const { still } = warm; // of this time: the PDF may be closed and opened again meanwhile
    const refresh = () => { if (now === warm) draw(); };
    const texts = warm.sentences.map(({ text }) => text);
    const made = await begin(warm.title, warm.text).catch(() => null);
    if (!still()) return; // another PDF was opened: the rest is made when the class comes back
    warm.hasAi = Boolean(made);
    warm.asks = [...warm.printed.asks, ...checkOpeners(made?.asks, { title: warm.title, about: made?.about, text: warm.text })];
    if (!warm.typeShown) { warm.type = settleType(made?.kind, warm.title, warm.text); warm.types = typeChoices(warm.type, mix); }
    if (!warm.asks.length && warm.title && !/\?\s*$/.test(warm.title) && warm.title.split(' ').length <= 5) warm.asks = [`What do you know about “${warm.title}”?`];
    refresh();
    // A name that the passage tells about, such as a place, is worth more than "rock".
    const about = String(made?.about ?? '').trim(), name = /^\p{Lu}/u.test(about) && warm.text.includes(about) && about;
    const looking = look(warm, still, [name, ...[made?.see].flat().map((one) => String(one ?? '').trim()), ...(made ? [] : [warm.title])].filter(Boolean));
    // With the AI model now on, better ones may take their place, unless the class has seen them.
    if (made && !warm.printed.words.length && !warm.words.some(({ shown }) => shown)) Object.assign(warm, { words: [], wordsDone: false });
    if (!warm.wordsDone) for await (const { word, meaning } of words(warm, Array.isArray(made?.words) ? made.words : [])) {
      if (!still()) return;
      if (!meaning || warm.words.some((one) => one.word === word)) continue;
      add(warm, { word, meaning, noun: null }, still);
      refresh();
      if (warm.words.length === WORDS) break;
    }
    if (!still()) return;
    warm.wordsDone = true;
    if (now === warm && step() === 'words' && !warm.words.length) warm.step = 'type';
    refresh();
    if (!warm.guesses.length) {
      const found = await pairs(warm.title, warm.text).catch(() => null);
      if (!still()) return;
      // Not about a sentence that stood beside a word already.
      const told = new Set(warm.words.map(({ place }) => place?.sentence)), good = checkPairs(found?.pairs, texts, found?.known);
      warm.guesses = guessesFrom([...good.filter((one) => !told.has(texts[one.sentence])), ...good.filter((one) => told.has(texts[one.sentence]))].slice(0, 3));
    }
    warm.pairsDone = true;
    refresh();
    await looking;
  }
  /** Makes what is still missing, after what is being made already. */
  function prepare(warm) {
    warm.making = Promise.resolve(warm.making).then(async () => {
      const { still } = warm;
      if (!still() || (warm.pairsDone && warm.hasAi)) return;
      try { await fill(warm); } catch (error) {
        console.warn(error);
        if (!still()) return; // the PDF was closed: tried again when the class comes back
        Object.assign(warm, { wordsDone: true, pairsDone: true });
        if (now !== warm) return;
        if (!stepsOf(warm).includes(step())) warm.step = 'type';
        draw();
      }
    });
  }

  /** The warm-up to look back at: of this page, or the newest one of this PDF, because a passage goes on over the page. */
  const before = async () => known.get((await passage()).key) ?? lastRead.get(pdf());
  const actions = {
    async start() {
      const my = ++run, found = await passage();
      if (my !== run) return { done: true, message: '' };
      if (!found.key) return { done: false, message: found.message };
      let warm = known.get(found.key);
      if (warm) {
        // Read already, or long ago: this is another class, with ideas of its own.
        const fresh = Date.now() - (warm.readAt ?? Infinity) > OVER || Date.now() - warm.seen > OLD;
        if (fresh) Object.assign(warm, { step: 'know', ideas: [], hopes: [], typeShown: false, readAt: undefined, words: warm.words.map((one) => ({ ...one, shown: false })), guesses: warm.guesses.map((one) => ({ ...one, vote: null })) });
        Object.assign(warm, { again: false, still: found.still, doc: found.doc, pictures: found.pictures });
        lastRead.set(pdf(), warm);
        open(warm);
        look(warm, warm.still, warm.topics ?? []); // photos that were not there yet when the PDF was closed
        prepare(warm);
        if (fresh) return { done: true, message: 'Here is a new warm-up.' };
        return { done: true, message: 'Here is the warm-up again.' }; }
      warm = { ...found, step: 'know', asks: [], ask: 0, ideas: [], hopes: [], words: [], guesses: [], type: 'facts', types: [], typeShown: false, tiles: [] };
      warm.asks = [...warm.printed.asks];
      if (warm.printed.words.length) { for (const one of warm.printed.words.slice(0, PRINTED)) add(warm, one, warm.still); learn(warm.printed.words); warm.wordsDone = true; }
      warm.type = settleType(null, warm.title, warm.text);
      warm.types = typeChoices(warm.type, mix);
      known.set(found.key, warm);
      lastRead.set(pdf(), warm);
      open(warm);
      look(warm, warm.still, thingsIn(warm.title));
      prepare(warm);
      return { done: true, message: 'Say “next” to go on, and “now read” to begin the passage. The ideas that you repeat appear on the screen.' };
    },
    /** After reading: what the class said before. */
    async ideas() {
      const warm = await before();
      if (!warm?.ideas.length) return { done: false, message: warm ? 'There are no ideas from the warm-up of this passage.' : 'There was no warm-up for this passage yet. Say “warm up” to begin one.' };
      Object.assign(warm, { again: true, step: 'know' });
      open(warm);
      return { done: true, message: 'Here are the ideas from before reading. Say “close the warm-up” to go back.' };
    },
    async guesses() {
      const warm = await before();
      if (!warm?.guesses.length) return { done: false, message: warm ? 'There is nothing to check for this passage.' : 'There was no warm-up for this passage yet. Say “warm up” to begin one.' };
      close();
      check(warm.guesses.map((one) => ({ ...asQuestion(one), place: warm.sentences[one.sentence] })));
      return { done: true, message: 'Say “show the answer” or “next question”.' };
    },
    read() {
      const { page, again, type, typeShown, guesses } = now;
      if (!again) now.readAt = Date.now();
      close();
      if (again) return { done: true, message: 'Closed it.' };
      go(page);
      return { done: true, message: `${typeShown ? `${TYPES[type].look} ` : 'Now read. '}${guesses.length ? 'After reading, say “check our guesses”.' : ''}`.trim() };
    },
    next() {
      if (step() === 'words' && hidesMore()) { now.latest = now.words.find(({ shown }) => !shown); now.latest.shown = true; draw(); return { done: true, message: 'Here is what it means.' }; }
      if (step() === 'type' && hidesMore()) { now.typeShown = true; draw(); return { done: true, message: `${TYPES[now.type].name}.` }; }
      return actions.skip();
    },
    skip() {
      const steps = stepsOf(now), at = steps.indexOf(step());
      if (now.again || at + 1 === steps.length) return actions.read();
      now.step = steps[at + 1];
      draw();
      return { done: true, message: `${NAMES[now.step]}` };
    },
    back() {
      const steps = stepsOf(now), at = steps.indexOf(step());
      if (!at || now.again) return { done: false, message: 'This is the beginning of the warm-up.' };
      now.step = steps[at - 1];
      draw();
      return { done: true, message: NAMES[now.step] };
    },
    other() {
      if (step() !== 'know' || now.asks.length < 2) return { done: false, message: 'I have no other question.' };
      now.ask += 1;
      draw();
      return { done: true, message: 'Here is another question.' };
    },
  };

  /** "Were we right?" is about the guesses, when the class has just read and nothing else is shown. */
  const justRead = () => { const warm = lastRead.get(pdf()); return !now && !busy() && Boolean(warm?.guesses.length) && Date.now() - (warm.readAt ?? 0) < OLD; };
  const wishOf = (text) => { const wish = readWarmUp(text); return wish === 'right' ? justRead() ? 'guesses' : null : wish; };

  /** The list that the teacher's words go to now. */
  const listNow = () => (step() === 'know' ? now.ideas : step() === 'guess' && !now.guesses.length ? now.hopes : null);

  $('warm-back').onclick = () => actions.back();
  $('warm-next').onclick = () => { const { message } = actions.next(); if (!now) say(message); };
  $('warm-other').onclick = () => actions.other();
  $('warm-read').onclick = () => say(actions.read().message);
  $('start-warmup').onclick = async () => { const { done, message } = await actions.start(); if (message) (done ? say : warn)(message); };

  return {
    get isOpen() { return Boolean(now); },
    get step() { return now?.step; },
    close,
    /** Another PDF, or the home page. */
    leave() { run += 1; close(); },
    wants: (text) => Boolean(wishOf(text) || (now && (readWarmTalk(text) || readSwap(text) || readUnpicture(text)))),
    /** Tries some words as something for the warm-up. Null if they are not. */
    async take(text) {
      const photo = now && !now.again && (readSwap(text) ?? readUnpicture(text)), changed = photo && await onPhoto(photo);
      if (changed) return changed;
      const talk = now && readWarmTalk(text);
      if (talk?.do === 'asks') return { done: true, message: '' };
      if (talk?.do === 'all') { if (step() === 'words') { for (const one of now.words) one.shown = true; now.latest = null; draw(); return { done: true, message: 'Here are all the meanings.' }; } } else if (talk?.do === 'show') { if (hidesMore()) return actions.next(); } else if (talk?.do === 'take') {
        const list = listNow();
        if (list?.length) { list.pop(); draw(); return { done: true, message: 'Took it away.' }; }
        return { done: false, message: 'There is nothing to take away here.' };
      } else if (talk?.do === 'vote') {
        const one = step() === 'guess' && now.guesses[talk.number - 1];
        if (one) { one.vote = talk.yes; draw(); return { done: true, message: `Number ${talk.number}: ${talk.yes ? 'yes' : 'no'}.` }; }
      } else if (talk) return actions[talk.do]();
      const wish = wishOf(text);
      return wish && (wish !== 'ideas' || known.size) ? actions[wish]() : null;
    },
    /** What the teacher repeats after a student, while the class is thinking. Null if that is not an idea. */
    idea(text) {
      const list = now && !now.again && listNow(), ideas = list && !SAYINGS.test(text) && ideasIn(text);
      if (!ideas) return null;
      const fresh = ideas.filter((idea) => !list.some((old) => old.toLowerCase() === idea.toLowerCase())).map((idea) => idea[0].toUpperCase() + idea.slice(1));
      if (list.length + fresh.length > 14) return { done: false, message: 'There is no room for more ideas. Say “next” to go on.' };
      list.push(...fresh);
      draw();
      $('warm-body').querySelector('.warm-ideas')?.lastElementChild?.scrollIntoView({ block: 'nearest' });
      return { done: true, message: '' };
    },
  };
}
