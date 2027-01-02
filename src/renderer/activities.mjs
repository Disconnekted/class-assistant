// Class activities on a card that the class can read: questions about the passage, a word quiz, a student's turn, groups.
// Each question gives everybody time to think before anybody answers. Names stay on this computer, in students.json.

import { answered, met, tidy, wordsFor } from './review.mjs';
import { OWN_IDEAS } from './questions.mjs';
import { readTimer } from './timer.mjs';
import { groupsOf, mix, pickNext, readActivity, readCardTalk, splitActivities, starterFor } from './activity-talk.mjs';

const make = (tag, props = {}, ...children) => { const element = Object.assign(document.createElement(tag), props); element.append(...children); return element; };
const LETTERS = 'ABCD';
const CHOICES = 4;
const EASY = 1, MIDDLE = 2, HARD = 3; // how hard the questions are: in one sentence, in the passage, or put together from it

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
 *   passage(what: string | null, options): Promise<{name: string, sentences: {text, start, end}[], still(): boolean} | {message: string}>,
 *   write(sentences: string[], some: (made: object[]) => void, level: number): Promise<{question, answer, sentence}[]>,
 *   choices(sentences, some: (made: object[]) => void): Promise<{question, answer, wrong: string[], sentence}[]>, yesNo(sentences: string[]): Promise<{question, answer, options, detail, sentence}[]>,
 *   prepared(): {word, meaning}[], gaps(sentences): Promise<{question, answer, sentence}[]>,
 *   words(): AsyncGenerator<{word, meaning} | {others: string[]}>, printed(): AsyncGenerator<{question, choices?: string[], answer: string, place}>, point(sentence | null): void}} app
 */
export function createActivities({ $, desktop, say, warn, open, classId, passage, write, choices, yesNo, prepared, gaps, words, printed, point, picture = () => null, onDock = () => {} }) {
  const card = $('card');
  let deck = null; // {kind: 'ask' | 'quiz' | 'pick' | 'groups', items, index, shown}
  let run = 0, docked = false;
  let all = {}; // {[class]: {names: string[], away: string[]}}
  let had = {}; // {[class]: names that had a turn}
  const ready = desktop.students.read().then((saved) => { all = saved; }).catch(() => {});
  let reviews = {}; // {[class]: the words that it has met}
  const reviewsReady = desktop.reviews.read().then((saved) => { reviews = Object.fromEntries(Object.entries(saved).map(([id, list]) => [id, tidy(list, Date.now())])); }).catch(() => {});
  let savingWords;
  /** Changes what is known about the words of this class. */
  async function remember(change, id = classId()) {
    await reviewsReady;
    const list = reviews[id] ?? {}, next = change(list);
    if (next === list) return;
    reviews = { ...reviews, [id]: next };
    clearTimeout(savingWords);
    savingWords = setTimeout(saveWords, 400);
  }
  function saveWords() { clearTimeout(savingWords); savingWords = null; desktop.reviews.write(reviews).catch(() => warn("I couldn't save the words for a later lesson.")); }
  addEventListener('pagehide', () => { if (savingWords) saveWords(); });
  const meet = (some) => remember((list) => some.reduce((all, one) => (one.word && one.meaning ? met(all, one, Date.now()) : all), list));
  const today = () => new Date().toDateString();
  /** Who is away counts for one day. */
  const mine = (id = classId()) => { const { names = [], away = [], day } = all[id] ?? {}; return { names, away: day === today() ? away : [] }; };
  const here = () => { const { names, away } = mine(); return names.filter((name) => !away.includes(name)); };
  const keep = (change, id = classId()) => { all = { ...all, [id]: { ...mine(id), ...change, day: today() } }; desktop.students.write(all).catch(() => warn("I couldn't save the names.")); };

  /** A card fills the screen, in bright colours. When the class needs the page too, it stands beside it: for the answer, and when the teacher asks for the page. */
  function dock(yes) { if (card.classList.toggle('docked', yes) !== docked) { docked = yes; onDock(); } }
  const PAGED = ['ask', 'quiz']; // they are about the page
  const besides = () => deck.beside ?? (deck.printed || Boolean(deck.shown && deck.items?.[deck.index]?.place));
  function place() {
    dock(PAGED.includes(deck.kind) && besides());
    $('card-page').hidden = !PAGED.includes(deck.kind);
    $('card-page').lastChild.textContent = docked ? 'Fill the screen' : 'Show the page';
  }
  function turn(beside) { deck.beside = beside; draw(); }

  function close() {
    run += 1;
    clearInterval(clock);
    if (deck) point(null);
    const { gone } = deck ?? {};
    deck = null;
    gone?.();
    card.hidden = true;
    card.removeAttribute('style');
    if (docked) dock(false); else onDock();
  }

  function show(next) {
    clearInterval(clock);
    if (deck?.kind !== next.kind) card.removeAttribute('style');
    const { gone } = deck ?? {};
    deck = next;
    if (gone && gone !== next.gone) gone();
    card.hidden = false;
    card.dataset.kind = next.printed ? 'check' : next.kind;
    draw();
  }

  /** Drawn alone each second, so that the choices stay where they are when one is pressed. */
  function drawCount() {
    const { count, items, index, shown } = deck;
    $('card-count').hidden = !items?.[index] || shown || count === undefined;
    $('card-count').dataset.count = count === 0 ? 'show' : count <= 3 && deck.together ? 'soon' : 'think';
    $('card-count').textContent = count === 0 ? deck.together ? 'Show your answer!' : 'Time’s up!' : count <= 3 && deck.together ? count : `Think… ${count < 60 ? count : `${Math.floor(count / 60)}:${String(count % 60).padStart(2, '0')}`}`;
  }
  function draw() {
    place();
    const { kind, items = [], index = 0, shown, label, busy } = deck, item = items[index];
    const drawn = kind === 'ask' && !docked && item && !(item.options ?? item.choices) ? picture(item.question) : null; // beside the page, or above choices, there is no room for it
    $('card-picture').hidden = !drawn;
    $('card-picture').replaceChildren(...(drawn ? [drawn] : []));
    $('card-label').textContent = busy ? '' : items.length > 1 ? `${label} · ${index + 1} of ${items.length}` : label;
    $('card-own').replaceChildren(...(deck.own ?? []));
    $('card-again').hidden = !deck.again;
    $('card-again').textContent = deck.againText ?? 'Show it again';
    $('card-title').hidden = Boolean(deck.own);
    $('card-title').textContent = busy ?? item?.question ?? deck.title ?? '';
    $('card-who').hidden = !deck.who;
    $('card-who').textContent = deck.who ?? '';
    const options = item?.options ?? item?.choices; // the right one of printed choices is for the class to find
    drawCount();
    const how = deck.together && (options ? `Show with your fingers: ${options.map((_, i) => `${LETTERS[i]} = ${i + 1}`).join(', ')}` : 'Write it on paper, and hold it up at “Show your answer!”');
    $('card-starter').hidden = !item || shown || !(how || (kind === 'ask' && item.starter));
    $('card-starter').textContent = how || (item?.starter ? `You can start like this: “${item.starter}”` : '');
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
    $('card-think').hidden = !item || shown || Boolean(deck.together) || deck.count !== undefined;
    if (item && !shown && deck.thinking !== item) { // starts the bar again
      deck.thinking = item;
      const [bar] = $('card-think').children;
      bar.replaceWith(bar.cloneNode());
    }
    $('card-show').hidden = !item || shown;
    $('card-next').hidden = items.length < 2 && !deck.more;
    $('card-next').textContent = index + 1 < items.length || deck.more ? 'Next' : 'Start again';
    $('card-together').hidden = !item || shown || Boolean(deck.together);
    $('card-easier').hidden = $('card-harder').hidden = !deck.level;
    $('card-easier').disabled = deck.level === EASY;
    $('card-harder').disabled = deck.level === HARD;
    $('card-missed').hidden = !shown || !deck.saves;
    $('card-missed').setAttribute('aria-pressed', Boolean(item?.missed));
    $('card-pick').hidden = Boolean(deck.groups || deck.own) || (kind !== 'pick' && here().length < 2);
    $('card-pick').textContent = kind === 'pick' || deck.who ? 'Pick another' : 'Pick a student';
  }

  function reveal(chosen) {
    if (!deck?.items?.[deck.index] || deck.shown) return;
    Object.assign(deck, { shown: true, chosen, waiting: false, beside: deck.beside || undefined }); // the answer shows its place, also after "hide the page"
    clearInterval(clock);
    const item = deck.items[deck.index];
    if (deck.saves) {
      const right = chosen === undefined ? null : item.options[chosen] === item.answer;
      if (right === false) missed(); else remember((list) => answered(list, item.word, right, Date.now()));
    }
    draw();
    if (item.place) point(item.place);
  }
  /** The class didn't know this word: once more at the end, and again in the next lesson. */
  function missed() {
    const item = deck?.items?.[deck.index];
    if (!item || !deck.saves || item.missed) return false;
    item.missed = true;
    if (!item.again) (deck.more ? deck.later ??= [] : deck.items).push({ ...item, missed: false, again: true, options: mix(item.options) }); // while words still join, it would come right after itself
    remember((list) => answered(list, item.word, false, Date.now()));
    return true;
  }

  let clock = null;
  /** With `deck.seconds`, as long as the teacher said. Otherwise everybody thinks first, and then all show their answers at once, so that nobody waits for the quick ones. */
  function countDown(together = true) {
    clearInterval(clock);
    const item = deck?.items?.[deck.index];
    if (!item) return;
    const words = `${item.question} ${(item.options ?? item.choices ?? []).join(' ')}`.split(/\s+/).length;
    Object.assign(deck, { together: together || deck.together, waiting: false }); // a question that joins now doesn't take its place
    deck.count = deck.seconds ?? Math.round(Math.min(25, 8 + words * 0.4));
    draw();
    tick();
  }
  function tick() {
    clearInterval(clock);
    clock = setInterval(() => { deck.count -= 1; if (deck.count <= 0) clearInterval(clock); drawCount(); }, 1000);
  }
  function next() {
    if (!deck?.items?.length) return;
    point(null);
    if (deck.index + 1 >= deck.items.length) {
      if (deck.more) { deck.waiting = true; return void say('The next one is coming.'); }
      if (deck.kind === 'quiz') deck.items = mix(deck.items.filter(({ again }) => !again).map((item) => ({ ...item, missed: false })));
    }
    Object.assign(deck, { index: (deck.index + 1) % deck.items.length, shown: false, chosen: undefined, who: null, thinking: null, count: undefined });
    if (deck.together || deck.seconds) countDown(false); else draw();
  }

  /** Another item has joined the card, or `more` is false: that was all. */
  function joined(more = true) {
    const wanted = deck.waiting;
    if (!more) deck.items.push(...(deck.later?.splice(0) ?? []));
    Object.assign(deck, { more, waiting: false });
    if (wanted && deck.index + 1 < deck.items.length) next(); else draw();
  }

  /** Works on a card while the lesson goes on, and says how it went. */
  function later(kind, label, busy, work) {
    const my = ++run;
    point(null);
    if (kind === 'ask') picture(''); // so that the drawings are there in time
    show({ kind, label, busy, beside: deck?.beside, ...(deck?.kind === kind && { seconds: deck.seconds }) });
    // More of a scan may have been read meanwhile, and then the places are looked up again.
    /** Shows a card before all of it is there. */
    let begun = false;
    const begin = (made, message) => {
      if (my !== run) return;
      begun = true;
      show({ ...made, who: deck?.who, beside: deck?.beside, more: Boolean(made.items), seconds: deck?.seconds });
      if (deck.seconds && deck.items && !deck.together) countDown(false);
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

  const root = (word) => word.toLowerCase().slice(0, Math.max(4, word.length - 3)); // "village" and "villages" are not two choices
  const othersFor = (word, pool) => mix(pool.filter((one) => root(one) !== root(word) && !one.startsWith(root(word)))).slice(0, CHOICES - 1);
  const capital = (word) => word[0].toUpperCase() + word.slice(1);
  /** A sentence with a gap, with other words of the passage to choose from. Null if there are too few. */
  function withWrong(one) { const wrong = othersFor(one.answer, one.others ?? []); return wrong.length > 1 ? { ...one, answer: capital(one.answer), wrong: wrong.map(capital) } : null; } // all alike, or the capital letter of a name gives it away
  const withChoices = (one) => { const made = withWrong(one); return made ? { ...made, options: mix([made.answer, ...made.wrong.slice(0, 2)]) } : one; };

  const LONGEST = 300; // more than five minutes is for work, not for one question
  /** "I'll give you 30 seconds", "Ten more seconds", "Stop the timer": the time for the question on the card, and for those after it. Null if it is about something else. */
  function timeFor(text) {
    const item = deck?.items?.[deck.index];
    if (!['ask', 'quiz'].includes(deck?.kind) || !(deck.busy || (item && !deck.shown))) return null;
    const counting = deck.count !== undefined;
    // "Thirty seconds" alone may be the answer to "How long does it take?"
    const wish = readTimer(text, { running: counting, up: true, fresh: !/\b(?:how\s+(?:long|fast|soon|many|much)|when|minutes?|seconds?)\b/i.test(item?.question ?? '') });
    const more = /\b(?:more|another|extra)\b/i.test(text);
    if (wish?.do === 'start' && more && !counting) return null; // for the time of the whole class
    if (wish?.do === 'start' && wish.seconds <= LONGEST) return more ? { add: wish.seconds } : { start: wish.seconds }; // "Ten more seconds"
    if (counting && wish?.do === 'add') return { add: wish.seconds };
    if (counting && ['pause', 'resume'].includes(wish?.do)) return { [wish.do]: true };
    return counting && wish?.do === 'stop' && !/\bstop\s+(?:it|that)\b/i.test(text) ? { stop: true } : null; // "Stop it!" is for a student
  }
  const spell = (seconds) => (seconds % 60 ? `${seconds} seconds` : `${seconds / 60} minute${seconds === 60 ? '' : 's'}`);
  function setTime({ start, add, stop, pause, resume }) {
    if (pause) { clearInterval(clock); return { done: true, message: 'The time stands still. Say “continue the timer” to go on.' }; }
    if (resume) { tick(); return { done: true, message: 'The time goes on.' }; }
    if (stop) { clearInterval(clock); Object.assign(deck, { seconds: undefined, count: undefined, together: false }); draw(); return { done: true, message: 'No time limit any more.' }; }
    if (add) { deck.count += add; drawCount(); tick(); return { done: true, message: `${spell(add)} more.` }; }
    deck.seconds = start;
    if (deck.items) countDown(false);
    return { done: true, message: `${spell(start)[0].toUpperCase()}${spell(start).slice(1)} for each question. Say “stop the timer” for no limit.` };
  }

  const actions = {
    ask({ what, level: step }, options) {
      const open = deck?.level ? deck : null; // "an easier question" is about the same part
      const level = step ? Math.max(EASY, Math.min(HARD, (open?.level ?? MIDDLE) + step)) : MIDDLE;
      if (step && open && !what && level === open.level) return { done: false, message: level === EASY ? 'These are the easiest questions I have.' : 'These are the hardest questions I have.' };
      const part = what ?? (step ? open?.what : null) ?? null, together = Boolean(step && open?.together);
      return later('ask', 'Question', level === EASY ? 'Thinking of easier questions…' : level === HARD ? 'Thinking of harder questions…' : 'Thinking of questions…', async (my, begin) => {
      const found = !what && open?.found?.still() ? open.found : await passage(part, options); // about the same sentences as before
      if (my !== run) return null;
      if (!found.sentences?.length) return found;
      const { name, sentences } = found, texts = sentences.map(({ text }) => text);
      const itemsOf = (made) => made.slice(0, 5).map(({ question, answer, sentence, gap, options: some }) => ({ question, answer, options: some, starter: gap ? null : starterFor(question), place: sentences[sentence] }));
      const message = 'Here is a question. Say “show the answer” or “next question”.';
      let items = null;
      /** The first question is shown at once. The others join it when they are written. */
      const some = (made) => {
        if (my !== run || made.length <= (items?.length ?? 0)) return;
        if (items) { items.push(...itemsOf(made).slice(items.length)); joined(); } else begin({ kind: 'ask', label: `${{ [EASY]: 'Easier question', [HARD]: 'Harder question' }[level] ?? 'Question'} about ${name}`, items: items = itemsOf(made), index: 0, level, what: part, found }, message);
        if (together) countDown();
      };
      let made = await write(texts, level === HARD ? (some3) => some(some3.slice(0, 3)) : some, level);
      if (my !== run) return null;
      // The last harder question asks for the students' own ideas.
      if (level === HARD) made = [...made.slice(0, 3), ...mix(OWN_IDEAS).slice(0, made.length ? 1 : 3).map((question) => ({ question, answer: 'There is more than one good answer. Give a reason for yours.' }))];
      else if (made.length < 2) made = [...made, ...(await gaps(sentences)).map((one) => (level === EASY ? withChoices(one) : one))];
      if (!made.length) return { message: "I couldn't make a question about that part. It may be too short." };
      some(made);
      return null;
      });
    },
    /** Everybody answers at once: the question on the card, or a new one with choices. */
    together({ what }, options) {
      if (deck?.items?.[deck.index] && !what) {
        if (deck.shown) next();
        if (!deck.shown) countDown(); // unless the next one is still being written
        deck.together = true;
        return { done: true, message: 'Everybody thinks first. Then all show their answers at once.' };
      }
      return later('ask', 'Everybody answers', 'Thinking of a question for everybody…', async (my, begin) => {
        const found = await passage(what, options);
        if (my !== run) return null;
        if (!found.sentences?.length) return found;
        const { name, sentences } = found;
        const itemsOf = (made) => made.map(({ question, answer, wrong, sentence, options: fixed, detail }) => ({ question, answer, detail, options: fixed ?? mix([answer, ...wrong]), place: sentences[sentence] }));
        let items = null;
        const some = (made) => {
          if (my !== run || made.length <= (items?.length ?? 0)) return;
          if (items) { items.push(...itemsOf(made).slice(items.length)); return joined(); }
          begin({ kind: 'ask', label: `Everybody answers · ${name}`, items: items = itemsOf(made), index: 0, together: true, level: MIDDLE, what: what ?? null, found }, 'Think first. Then everybody shows the answer at once.');
          countDown();
        };
        let made = await choices(sentences.map(({ text }) => text), some);
        if (my !== run) return null;
        // Whether the passage says something can always be asked with choices.
        if (made.length < 3) {
          if (made.length) some(made);
          made = [...made, ...await yesNo(sentences.map(({ text }) => text))].slice(0, 5);
        }
        if (my !== run) return null;
        if (made.length < 2) made = [...made, ...(await gaps(sentences)).map(withWrong).filter(Boolean)].slice(0, 5);
        if (my !== run) return null;
        if (!made.length) return { message: "I couldn't make a question about that part. It may be too short." };
        some(made);
        return null;
      });
    },
    /** Words from earlier lessons. */
    review: ({ when }) => later('quiz', 'Review', 'Getting the words of earlier lessons…', async (my, begin) => {
      await reviewsReady;
      if (my !== run) return null;
      const list = reviews[classId()] ?? {}, { words: some, exact } = wordsFor(list, when, Date.now());
      const fresh = some.length ? [] : prepared().slice(0, 10); // the first time, only what was prepared is known
      const chosen = some.length ? some : fresh;
      const pool = [...new Set([...Object.values(list), ...prepared()].map(({ word }) => word.toLowerCase()))];
      const meant = new Map([...Object.values(list), ...prepared()].map(({ word, meaning }) => [word.toLowerCase(), meaning.toLowerCase()]));
      const items = chosen.flatMap(({ word, meaning }) => {
        if (meaning.toLowerCase().split(/[^\p{L}'’-]+/u).some((one) => one.startsWith(root(word)))) return []; // it says the word itself
        const wrong = othersFor(word, pool.filter((one) => meant.get(one) !== meaning.toLowerCase()));
        return wrong.length ? [{ word, question: meaning, answer: word, options: mix([word, ...wrong]) }] : [];
      });
      if (!items.length) return { message: 'I have no words from earlier lessons yet. From now on I keep the words that you prepare, ask about or quiz.' };
      if (fresh.length) meet(fresh);
      const label = !some.length ? 'Words you prepared' : { week: 'Words from last week', yesterday: 'Words from yesterday', lesson: 'Words from last lesson' }[exact ? when : 'old'] ?? 'Words from earlier lessons';
      begin({ kind: 'quiz', label, items, index: 0, saves: true }, exact || !some.length ? 'Which word is it? Say “show the answer” or “next word”.' : `I have no words from ${{ week: 'last week', yesterday: 'yesterday' }[when] ?? 'then'}, so these are from earlier lessons.`);
      return null;
    }),
    /** The questions that are printed on the page, one by one, each with the sentence of the passage that answers it. */
    check: () => later('ask', 'Check the answers', 'Looking for the answers…', async (my, begin) => {
      const items = [];
      for await (const { question, choices, answer, place } of printed()) {
        if (my !== run) return null;
        items.push({ question, choices, answer, place, starter: choices ? null : starterFor(question) });
        if (items.length === 1) begin({ kind: 'ask', printed: true, label: 'Check the answers', items, index: 0 }, 'Say “show the answer” or “next question”.'); else joined();
      }
      return items.length ? null : { message: "I couldn't find questions with a passage near this page." };
    }),
    quiz: () => later('quiz', 'Word quiz', 'Getting the words ready…', async (my, begin) => {
      const items = [];
      let pool = [];
      for await (const { others, word, meaning } of words()) {
        if (my !== run) return null;
        if (others) { pool = others.filter((one, i) => others.findIndex((other) => root(other) === root(one)) === i); continue; }
        if (items.length >= 10) break;
        const wrong = othersFor(word, pool);
        if (!wrong.length) continue;
        items.push({ word, question: meaning, answer: word, options: mix([word, ...wrong]) });
        meet([{ word, meaning }]);
        // The first word is shown at once. The others join it when their meanings are found.
        if (items.length === 1) begin({ kind: 'quiz', label: 'Word quiz: which word is it?', items, index: 0, saves: true }, 'Which word is it? Say “show the answer” or “next word”.'); else joined();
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
      return { done: true, message: `${turn.name}, it is your turn. Say “next” for another student.` };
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
  $('card-again').onclick = () => deck?.again?.();
  $('card-show').onclick = () => reveal();
  $('card-next').onclick = next;
  $('card-page').onclick = () => turn(!docked);
  $('card-pick').onclick = () => actions.pick();
  $('card-missed').onclick = () => { missed(); draw(); };
  $('card-together').onclick = () => actions.together({});
  const change = (level) => { const { done, message } = actions.ask({ what: null, level }); (done ? say : warn)(message); };
  $('card-easier').onclick = () => change(-1);
  $('card-harder').onclick = () => change(1);

  return {
    panel,
    /** Words that the class met in this lesson: {word, meaning}. */
    meet,
    /** Closes the card, and the names of this class are kept. */
    close() { saveNames(); close(); },
    get isOpen() { return Boolean(deck); },
    /** True for words that are something to do, also when it is not sure that the teacher said them. */
    wants: (text) => Boolean(timeFor(text) || readActivity(text) || splitActivities(text) || (deck && readCardTalk(text))),
    /** Questions with their answers, made elsewhere: {question, options, answer, detail, place}. */
    ask(label, items) { run += 1; point(null); show({ kind: 'ask', label, items, index: 0 }); },
    /** Something made elsewhere, with a button to do it again. `gone` hears when it is closed. */
    own(label, own, { kind = 'word', again, againText, gone }) { run += 1; point(null); show({ kind, label, own, again, againText, gone }); },
    /** Something happens on the page: it stands beside the card, or the card makes way. */
    showPage() { if (!deck || docked) return; if (PAGED.includes(deck.kind)) turn(true); else close(); },
    /** Another number whenever something else comes on the card. */
    get changes() { return `${run} ${Boolean(deck)}`; },
    get shows() { return deck?.kind ?? null; },
    run: (wish, options) => actions[wish.do](wish, options),
    /** Tries some words as something for an activity. Null if they are not. */
    async take(text, options) {
      const time = timeFor(text);
      if (time) return setTime(time);
      const talk = deck && readCardTalk(text, { choices: Boolean(deck.items?.[deck.index]?.options) });
      if (talk?.do === 'close') { close(); return { done: true, message: 'Closed the card.' }; }
      if (talk?.do === 'page' && PAGED.includes(deck.kind)) { turn(talk.beside); return { done: true, message: talk.beside ? 'Here is the page.' : 'Here is the question.' }; }
      if (talk?.do === 'page' && deck.own) { close(); return { done: true, message: 'Here is the page.' }; }
      if (talk?.do === 'next' && (talk.who || deck.kind === 'pick')) return actions.pick();
      if (talk?.do === 'next' && (deck.items?.length > 1 || deck.more)) { next(); return { done: true, message: deck.waiting ? 'The next one is coming.' : 'Here is the next one.' }; }
      if (talk && ['answer', 'letter'].includes(talk.do) && deck.items) { reveal(talk.index); return { done: true, message: 'Here is the answer.' }; }
      if (talk?.do === 'level' && deck.level) return actions.ask({ what: null, level: talk.level }, options);
      if (talk?.do === 'now' && (deck.together || deck.count !== undefined) && !deck.shown) { clearInterval(clock); deck.count = 0; draw(); return { done: true, message: 'Everybody, show your answer.' }; }
      if (talk?.do === 'together' && deck.items) return actions.together({});
      if (talk?.do === 'missed' && deck.saves && deck.shown) { missed(); draw(); return { done: true, message: 'That word comes back later.' }; }
      const wish = readActivity(text);
      return wish && actions[wish.do](wish, options);
    },
  };
}
