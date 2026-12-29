// Class activities on a card that the class can read: questions about the passage, a word quiz, a student's turn, groups.
// Each question gives everybody time to think before anybody answers. Names stay on this computer, in students.json.

import { groupsOf, mix, pickNext, readActivity, readCardTalk, splitActivities, starterFor } from './activity-talk.mjs';

const make = (tag, props = {}, ...children) => { const element = Object.assign(document.createElement(tag), props); element.append(...children); return element; };
const LETTERS = 'ABCD';
const CHOICES = 4;

/** Lets a box be dragged by its empty parts, when it covers something. */
export function draggable(box) {
  addEventListener('resize', () => box.removeAttribute('style')); // or it could be left outside a smaller window
  box.addEventListener('pointerdown', (event) => {
    if (event.button || box.classList.contains('docked') || event.target.closest('button, input, textarea')) return;
    const from = box.getBoundingClientRect(), x = event.clientX - from.left, y = event.clientY - from.top;
    box.setPointerCapture(event.pointerId);
    const move = (at) => {
      const left = Math.max(0, Math.min(innerWidth - from.width, at.clientX - x)), top = Math.max(0, Math.min(innerHeight - 60, at.clientY - y));
      Object.assign(box.style, { left: `${left}px`, top: `${top}px`, right: 'auto', bottom: 'auto', transform: 'none' });
    };
    box.addEventListener('pointermove', move);
    box.addEventListener('lostpointercapture', () => box.removeEventListener('pointermove', move), { once: true });
  });
}

/**
 * @param {{$: Function, desktop: object, say: Function, warn: Function, open(): void, classId(): string,
 *   passage(what: string | null, options): Promise<{name: string, sentences: {text, start, end}[]} | {message: string}>,
 *   write(sentences: string[], some: (made: object[]) => void): Promise<{question, answer, sentence}[]>, gaps(sentences): Promise<{question, answer, sentence}[]>,
 *   words(): AsyncGenerator<{word, meaning} | {others: string[]}>, printed(): AsyncGenerator<{question, choices?: string[], answer: string, place}>, point(sentence | null): void}} app
 */
export function createActivities({ $, desktop, say, warn, open, classId, passage, write, gaps, words, printed, point, onDock = () => {} }) {
  const card = $('card');
  let deck = null; // {kind: 'ask' | 'quiz' | 'pick' | 'groups', items, index, shown}
  let run = 0, docked = false;
  let all = {}; // {[class]: {names: string[], away: string[]}}
  let had = {}; // {[class]: names that had a turn}
  const ready = desktop.students.read().then((saved) => { all = saved; }).catch(() => {});
  const today = () => new Date().toDateString();
  /** Who is away counts for one day. */
  const mine = (id = classId()) => { const { names = [], away = [], day } = all[id] ?? {}; return { names, away: day === today() ? away : [] }; };
  const here = () => { const { names, away } = mine(); return names.filter((name) => !away.includes(name)); };
  const keep = (change, id = classId()) => { all = { ...all, [id]: { ...mine(id), ...change, day: today() } }; desktop.students.write(all).catch(() => warn("I couldn't save the names.")); };

  /** A card about the passage stands beside the page, because the class has to read both. */
  function dock(yes) { if (card.classList.toggle('docked', yes) !== docked) { docked = yes; onDock(); } }

  function close() {
    run += 1;
    if (deck) point(null);
    deck = null;
    card.hidden = true;
    card.removeAttribute('style');
    dock(false);
  }

  function show(next) {
    if (deck?.kind !== next.kind) card.removeAttribute('style');
    deck = next;
    card.hidden = false;
    card.dataset.kind = next.kind;
    dock(['ask', 'quiz', 'check'].includes(next.kind));
    draw();
  }

  function draw() {
    const { kind, items = [], index = 0, shown, label, busy } = deck, item = items[index];
    $('card-label').textContent = busy ? '' : items.length > 1 ? `${label} · ${index + 1} of ${items.length}` : label;
    $('card-title').textContent = busy ?? item?.question ?? deck.title ?? '';
    $('card-who').hidden = !deck.who;
    $('card-who').textContent = deck.who ?? '';
    $('card-starter').hidden = kind !== 'ask' || !item || shown || !item.starter;
    $('card-starter').textContent = item?.starter ? `You can start like this: “${item.starter}”` : '';
    const options = item?.options ?? item?.choices; // the right one of printed choices is for the class to find
    $('card-options').hidden = !options;
    $('card-options').replaceChildren(...(options ?? []).map((option, i) => {
      const button = make('button', { textContent: option });
      button.prepend(make('b', { textContent: LETTERS[i] }));
      if (shown && item.options) button.className = option === item.answer ? 'right' : i === deck.chosen ? 'wrong' : 'rest';
      button.onclick = () => reveal(i);
      return button;
    }));
    $('card-groups').hidden = !deck.groups;
    $('card-groups').replaceChildren(...(deck.groups ?? []).map((group, i) => make('li', {}, make('b', { textContent: `Group ${i + 1}` }), group.join(', '))));
    $('card-answer').hidden = !shown || Boolean(item?.options && !item.detail);
    $('card-answer').textContent = shown ? (item.options ? item.detail ?? '' : item.answer) : '';
    $('card-think').hidden = !item || shown;
    if (item && !shown && deck.thinking !== item) { // starts the bar again
      deck.thinking = item;
      const [bar] = $('card-think').children;
      bar.replaceWith(bar.cloneNode());
    }
    $('card-show').hidden = !item || shown;
    $('card-next').hidden = items.length < 2 && !deck.more;
    $('card-next').textContent = index + 1 < items.length || deck.more ? 'Next' : 'Start again';
    $('card-pick').hidden = Boolean(deck.groups) || (kind !== 'pick' && here().length < 2);
    $('card-pick').textContent = kind === 'pick' || deck.who ? 'Pick another' : 'Pick a student';
  }

  function reveal(chosen) {
    if (!deck?.items?.[deck.index] || deck.shown) return;
    deck.shown = true;
    deck.chosen = chosen;
    draw();
    if (deck.items[deck.index].place) point(deck.items[deck.index].place);
  }
  function next() {
    if (!deck?.items?.length) return;
    point(null);
    if (deck.index + 1 >= deck.items.length) {
      if (deck.more) { deck.waiting = true; return void say('The next one is coming.'); }
      if (deck.kind === 'quiz') deck.items = mix(deck.items);
    }
    Object.assign(deck, { index: (deck.index + 1) % deck.items.length, shown: false, chosen: undefined, who: null, thinking: null });
    draw();
  }

  /** Another item has joined the card, or `more` is false: that was all. */
  function joined(more = true) {
    const wanted = deck.waiting;
    Object.assign(deck, { more, waiting: false });
    if (wanted && deck.index + 1 < deck.items.length) next(); else draw();
  }

  /** Works on a card while the lesson goes on, and says how it went. */
  function later(kind, label, busy, work) {
    const my = ++run;
    point(null);
    show({ kind, label, busy });
    // More of a scan may have been read meanwhile, and then the places are looked up again.
    /** Shows a card before all of it is there. */
    let begun = false;
    const begin = (made, message) => {
      if (my !== run) return;
      begun = true;
      show({ ...made, who: deck?.who, more: Boolean(made.items) });
      say(message);
    };
    const attempt = (left) => work(my, begin).catch((error) => { if (!left || begun || my !== run) throw error; return new Promise((resolve) => setTimeout(resolve, 600)).then(() => attempt(left - 1)); });
    attempt(2).catch((error) => { console.warn(error); return { message: 'That did not work. Please say it again in a moment.' }; }).then((result) => {
      if (my !== run) return;
      if (begun) return joined(false);
      if (!result) return;
      const { message, card: made } = result;
      if (!made) { close(); return void (message && warn(message)); }
      begin(made, message);
    });
    return { done: true, message: busy };
  }

  const actions = {
    ask: ({ what }, options) => later('ask', 'Question', 'Thinking of questions…', async (my, begin) => {
      const found = await passage(what, options);
      if (my !== run) return null;
      if (!found.sentences?.length) return found;
      const { name, sentences } = found, texts = sentences.map(({ text }) => text);
      const itemsOf = (made) => made.slice(0, 5).map(({ question, answer, sentence, gap }) => ({ question, answer, starter: gap ? null : starterFor(question), place: sentences[sentence] }));
      const message = 'Here is a question. Say “show the answer” or “next question”.';
      let items = null;
      /** The first question is shown at once. The others join it when they are written. */
      const some = (made) => {
        if (my !== run || made.length <= (items?.length ?? 0)) return;
        if (items) { items.push(...itemsOf(made).slice(items.length)); joined(); } else begin({ kind: 'ask', label: `Question about ${name}`, items: items = itemsOf(made), index: 0 }, message);
      };
      let made = await write(texts, some);
      if (my !== run) return null;
      if (made.length < 2) made = [...made, ...await gaps(sentences)];
      if (!made.length) return { message: "I couldn't make a question about that part. It may be too short." };
      some(made);
      return null;
    }),
    /** The questions that are printed on the page, one by one, each with the sentence of the passage that answers it. */
    check: () => later('ask', 'Check the answers', 'Looking for the answers…', async (my, begin) => {
      const items = [];
      for await (const { question, choices, answer, place } of printed()) {
        if (my !== run) return null;
        items.push({ question, choices, answer, place, starter: choices ? null : starterFor(question) });
        if (items.length === 1) begin({ kind: 'ask', label: 'Check the answers', items, index: 0 }, 'Say “show the answer” or “next question”.'); else joined();
      }
      return items.length ? null : { message: "I couldn't find questions with a passage near this page." };
    }),
    quiz: () => later('quiz', 'Word quiz', 'Getting the words ready…', async (my, begin) => {
      const root = (word) => word.toLowerCase().slice(0, Math.max(4, word.length - 3)); // "village" and "villages" are not two choices
      const items = [];
      let pool = [];
      for await (const { others, word, meaning } of words()) {
        if (my !== run) return null;
        if (others) { pool = others.filter((one, i) => others.findIndex((other) => root(other) === root(one)) === i); continue; }
        if (items.length >= 10) break;
        const wrong = mix(pool.filter((one) => root(one) !== root(word) && !one.startsWith(root(word)))).slice(0, CHOICES - 1);
        if (!wrong.length) continue;
        items.push({ question: meaning, answer: word, options: mix([word, ...wrong]) });
        // The first word is shown at once. The others join it when their meanings are found.
        if (items.length === 1) begin({ kind: 'quiz', label: 'Word quiz: which word is it?', items, index: 0 }, 'Which word is it? Say “show the answer” or “next word”.'); else joined();
      }
      return items.length ? null : { message: 'I found no words for a quiz here. Press Prepare to choose some, or ask what a few words mean first.' };
    }),
    async pick() {
      await ready;
      saveNames();
      const names = here();
      if (!names.length) { panel(); return { done: false, message: mine().names.length ? 'Everyone is away. Press a name to bring that student back.' : 'Type the names of your students first. They stay on this computer.' }; }
      const turn = pickNext(names, had[classId()] ?? []);
      had[classId()] = turn.had;
      if (['ask', 'quiz'].includes(deck?.kind)) { deck.who = turn.name; draw(); } else { run += 1; show({ kind: 'pick', label: 'Whose turn is it?', title: turn.name }); }
      return { done: true, message: `${turn.name}, it is your turn.` };
    },
    async groups(wish) {
      await ready;
      saveNames();
      const names = here();
      if (names.length < 2) { panel(); return { done: false, message: 'Type the names of your students first. They stay on this computer.' }; }
      if (!(wish.size > 1 || wish.many > 0)) return { done: false, message: 'Say how many students to put in a group.' };
      run += 1;
      point(null);
      const groups = groupsOf(names, wish);
      show({ kind: 'groups', label: 'Groups', title: '', groups });
      return { done: true, message: `Made ${groups.length} group${groups.length === 1 ? '' : 's'}.` };
    },
  };

  // ---------- The panel ----------

  function drawNames() {
    const { names, away } = mine();
    if (unsaved === null) { $('names').value = names.join('\n'); boxOf = classId(); }
    $('names-list').replaceChildren(...names.map((name) => {
      const button = make('button', { textContent: name, title: away.includes(name) ? 'Away today. Press to bring back.' : 'Press if this student is away today' });
      button.setAttribute('aria-pressed', !away.includes(name));
      button.onclick = () => { keep({ away: away.includes(name) ? away.filter((one) => one !== name) : [...away, name] }); drawNames(); };
      return button;
    }));
    $('names-help').textContent = names.length ? 'Everyone gets a turn before anyone gets a second one. Press a name if that student is away.' : 'One name on each line. They stay on this computer.';
  }
  async function panel() { await ready; saveNames(); drawNames(); open(); }
  /** The names that are being typed, which belong to the class that the box was drawn for. */
  let unsaved = null, boxOf = '', typing;
  function saveNames() {
    clearTimeout(typing);
    if (unsaved === null) return;
    unsaved = null;
    const names = [...new Set($('names').value.split(/[\n,;]/).map((name) => name.replace(/\s+/g, ' ').trim().slice(0, 40)).filter(Boolean))].slice(0, 60);
    keep({ names, away: mine(boxOf).away.filter((name) => names.includes(name)) }, boxOf);
  }
  $('names').oninput = () => { unsaved = true; clearTimeout(typing); typing = setTimeout(saveNames, 800); };
  $('names').onchange = async () => { await ready; saveNames(); drawNames(); };

  $('card-close').onclick = close;
  $('card-show').onclick = () => reveal();
  $('card-next').onclick = next;
  $('card-pick').onclick = () => actions.pick();
  draggable(card);

  return {
    panel,
    /** Closes the card, and the names of this class are kept. */
    close() { saveNames(); close(); },
    get isOpen() { return Boolean(deck); },
    /** True for words that are something to do, also when it is not sure that the teacher said them. */
    wants: (text) => Boolean(readActivity(text) || splitActivities(text) || (deck && readCardTalk(text))),
    run: (wish, options) => actions[wish.do](wish, options),
    /** Tries some words as something for an activity. Null if they are not. */
    async take(text, options) {
      const talk = deck && readCardTalk(text, { choices: Boolean(deck.items?.[deck.index]?.options) });
      if (talk?.do === 'close') { close(); return { done: true, message: 'Closed the card.' }; }
      if (talk?.do === 'next' && (deck.items?.length > 1 || deck.more)) { next(); return { done: true, message: deck.waiting ? 'The next one is coming.' : 'Here is the next one.' }; }
      if (talk && ['answer', 'letter'].includes(talk.do) && deck.items) { reveal(talk.index); return { done: true, message: 'Here is the answer.' }; }
      const wish = readActivity(text);
      return wish && actions[wish.do](wish, options);
    },
  };
}
