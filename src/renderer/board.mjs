// The board: mind maps, and pictures of what the teacher explains, beside the PDF or over the whole window.

import { placeIn, sourceOf } from './photo-talk.mjs';
import { readKind, readSubject } from './drawing-kind.mjs';
import { explain, shorten, titleFrom } from './explain.mjs';
import { aiIsOn, aiIsSlow, askDrawing, onAi, warmAi } from './ai.mjs';
import { checkDrawing, looksLikeComparison } from './ai-check.mjs';
import { layOut } from './board-layout.mjs';
import { isNewExplanation, isStop, readBoardTalk, readContinue, readIdea, readQuestion, sentenceIdeas } from './board-talk.mjs';
import { isManaging } from './talk.mjs';
import { amountsIn } from './amounts.mjs';
import { pictureFor, picturesFor } from './picture-for.mjs';

const $ = (id) => document.getElementById(id);
const NAMES = { map: 'Mind map', steps: 'Steps', cycle: 'Cycle', timeline: 'Timeline', compare: 'Comparison', cause: 'Causes and effects' };
const CARDS = ['steps', 'timeline', 'cause']; // with the picture above the words, if there is room
const QUIET = 120000; // after this long without a word, an explanation is over
const newId = () => crypto.randomUUID();
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const keyOf = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\b(?:the|a|an)\b/g, '').replace(/\s+/g, ' ').trim().replace(/s$/, '');

/** @param {{history, say(text), warn(text), ask({question, what, yes()}), grammar(): Promise, findPicture(topic): Promise<{picture, title, url}|null>, onResize(), pdf(): string}} app */
export function createBoard({ history, say, warn, ask, grammar, mend, findPicture, onResize, pdf }) {
  const { desktop } = window;
  let boards = [];
  let board = null; // the one on the screen
  let question = null; // the hidden box that the teacher asked about last: {id, time}
  let busy = null; // 'explain' or 'brainstorm'
  let lastWord = 0;
  let warned = false;
  let explaining = null; // the id of the drawing of this explanation
  let addedAt = 0;
  let into = null; // the id of the box that new ideas go under
  let ended = null; // the drawing finished last: {id, time}
  let renaming = null; // "Change the topic." was said, and the next words are it: {id, time}
  let waiting = null; // the words of an explanation that has nothing to draw yet
  const hasPhoto = () => Boolean(board && (board.photo || board.items.some(({ photo }) => photo)));
  let lastPhoto = null; // the box that got the newest photo, or 'title'
  const loaded = desktop.boards.read().then(async (saved) => {
    boards = saved;
    // Photos from before 0.20 were not checked. They go at once, and come back if a fresh one passes the check.
    const old = boards.filter((one) => !one.photosChecked && (one.photo || one.items.some(({ photo }) => photo)));
    const again = old.flatMap((one) => [one.photo && { id: one.id, words: one.title }, ...one.items.map((item) => item.photo && { id: one.id, item: item.id, words: item.text })]).filter(Boolean);
    for (const one of old) { delete one.photo; for (const item of one.items) delete item.photo; one.photosChecked = true; }
    if (old.length) (async () => {
      for (const { id, item, words: topic } of again) {
        const found = await findPicture(topic), one = boards.find((other) => other.id === id), to = item ? one?.items.find((other) => other.id === item) : one;
        if (found?.picture && to && !to.photo) { to.photo = found.picture; if (board?.id === id) draw(); }
      }
      keep();
    })();
  });

  const keep = () => desktop.boards.write(boards.slice(-200)).catch(() => { if (!warned) warn("I couldn't keep that drawing. It will be gone when the app closes."); warned = true; });
  const mine = () => boards.filter((one) => one.pdf === pdf());

  function setBusy(mode) {
    if (busy === 'explain' && !mode && aiIsSlow()) improve(boards.find(({ id }) => id === explaining)); // on a slow computer, only once it is over
    if (busy && !mode && board) ended = { id: board.id, time: Date.now() };
    if (!mode) explaining = null;
    busy = mode;
    lastWord = Date.now();
    $('board-busy').hidden = !mode;
    $('board-continue').hidden = Boolean(mode);
    $('board-busy-text').textContent = mode === 'brainstorm' ? 'Adding your ideas' : 'Drawing what you explain';
    if (mode !== 'brainstorm') into = null;
    showState();
  }
  /** On the board itself: whether the drawing goes on, and where the next idea goes. */
  function showState() {
    const under = board?.items.find(({ id }) => id === into);
    if (!under) into = null;
    $('board-state').hidden = !board || (!busy && !board.items.length && !board.title);
    $('board-state').classList.toggle('on', Boolean(busy));
    $('board-state-text').textContent = under ? `Adding to “${under.text}”` : busy === 'brainstorm' ? (board?.kind === 'map' && board.items.length ? 'Say an idea, or the name of a branch to add to it' : 'Say an idea') : busy ? 'Drawing what you explain' : 'Finished. Say “continue” to add more';
    $('board-main').hidden = !under;
    $('board-go').textContent = busy ? 'Finish' : 'Continue';
    for (const element of $('board-sheet').querySelectorAll('.box')) element.classList.toggle('into', board?.items[element.dataset.index]?.id === into && into !== null);
  }
  setInterval(() => { if (busy && Date.now() - lastWord > QUIET) { setBusy(null); waiting = null; } }, 5000);

  let only = null; // what was brought forward: {id} of an idea, or {side}
  function open(next) {
    if (next?.id !== board?.id) only = last = into = null;
    board = next;
    $('board').hidden = !board;
    $('board').classList.toggle('full', Boolean(board?.full));
    $('show-board').setAttribute('aria-pressed', Boolean(board));
    if (!board) setBusy(null);
    onResize();
    draw();
  }

  /** Every change to a board goes through here, so that it can be undone. */
  function change(what, edit) {
    const { id } = board;
    const before = structuredClone(board);
    edit(board);
    const put = (state) => { boards = boards.map((one) => (one.id === id ? structuredClone(state) : one)); if (pdf() === state.pdf) open(boards.find((one) => one.id === id)); keep(); };
    const made = history.add({ what, pdf: pdf(), board: id, after: structuredClone(board), undo: () => put(before), redo: () => put(made.after) });
    keep();
    draw();
  }

  /** A change by the teacher's own hand. After it, the AI model leaves the drawing as it is, and new sentences are only added. */
  const changeByHand = (what, edit) => change(what, (now) => { edit(now); if (now.said) now.edited = true; });

  /** A better version of what was drawn last: Undo takes both back together. */
  function improved(target, edit) {
    const last = history.next;
    edit(target);
    if (last?.board === target.id) last.after = structuredClone(target);
    keep();
    if (target === board) draw();
  }

  function start({ kind = 'map', topic = '', sides }) {
    const made = { id: newId(), pdf: pdf(), kind, title: sides ? sides.map(capital).join(' and ') : capital(topic), items: [], full: board?.full ?? false, ...(kind === 'compare' && { sides: sides?.map(capital) ?? ['', ''] }) };
    const before = board;
    const put = (add) => { boards = add ? [...boards, made] : boards.filter((one) => one.id !== made.id); if (pdf() === made.pdf) open(add ? made : boards.includes(before) ? before : null); keep(); };
    history.add({ what: `the ${NAMES[kind].toLowerCase()}`, pdf: pdf(), undo: () => put(false), redo: () => put(true) });
    put(true);
    return made;
  }

  const find = (words) => {
    const wanted = keyOf(words);
    if (!wanted || !board) return -1;
    const all = board.items.map((item) => keyOf(item.text));
    const exact = all.indexOf(wanted);
    if (exact >= 0) return exact;
    const near = all.findIndex((text) => text.startsWith(`${wanted} `) || text.endsWith(` ${wanted}`) || text.includes(` ${wanted} `));
    return near >= 0 || wanted.length < 4 ? near : all.findIndex((text) => text.length > 3 && wanted.includes(text));
  };
  const sideOf = (words) => (board?.kind === 'compare' ? board.sides.findIndex((side) => side && (keyOf(side) === keyOf(words) || keyOf(side).split(' ').includes(keyOf(words)))) : -1);
  const isTitle = (words) => Boolean(board) && keyOf(words) === keyOf(board.title);

  function add(texts, to, top) {
    // The name of a branch, said alone while ideas are added: the next ones belong to it.
    const named = !to && !top && busy === 'brainstorm' && board.kind === 'map' && texts.length === 1 ? board.items.find((item) => keyOf(item.text) === keyOf(texts[0])) : null;
    if (named && named === board.items.at(-1) && Date.now() - addedAt < 15000) return { done: false, message: `“${named.text}” is already there. Say “go to ${named.text.toLowerCase()}” to add to it.` }; // a student's idea, said again by the teacher
    if (named) return actions.into({ what: named.text });
    const inside = !to && !top && busy === 'brainstorm' && board.kind === 'map' ? board.items.findIndex(({ id }) => id === into) : -1;
    if (top) into = null;
    const fresh = texts.map(capital).filter((text) => !board.items.some((item) => keyOf(item.text) === keyOf(text)));
    if (!fresh.length) return { done: false, message: `“${capital(texts[0])}” is already there.` };
    if (!board.title && board.kind === 'map' && !board.items.length && fresh.length === 1) {
      change('the topic', (now) => { now.title = fresh[0]; });
      return { done: true, message: `The topic is “${fresh[0]}”.` };
    }
    addedAt = Date.now();
    const under = inside >= 0 ? inside : to && !isTitle(to) ? find(to) : -1, side = to ? sideOf(to) : -1;
    const both = /^(?:both|the middle)$/i.test(to ?? '');
    change(`adding “${fresh[0]}”`, (now) => {
      for (const text of fresh) {
        const last = now.items.length - 1;
        now.items.push({ id: newId(), text, own: true, ...(under >= 0 && now.kind === 'map' && { under }), ...(now.kind === 'cause' && { after: under >= 0 ? under : last >= 0 ? last : null }), ...(now.kind === 'compare' && { side: both ? 2 : side >= 0 ? side : now.items.at(-1)?.side ?? 0 }) });
      }
    });
    const where = under >= 0 ? board.items[under].text : side >= 0 ? board.sides[side] : null;
    return { done: true, message: `Added ${fresh.map((text) => `“${text}”`).join(', ')}${where ? ` to “${where}”` : ''}.` };
  }

  /** Takes out a box and what hangs from it. */
  function remove(index) {
    const gone = new Set([index]);
    if (board.kind === 'map') for (let size = 0; size !== gone.size;) { size = gone.size; board.items.forEach((item, i) => { if (gone.has(item.under)) gone.add(i); }); }
    const { text } = board.items[index];
    changeByHand(`removing “${text}”`, (now) => {
      const cause = now.items[index].after ?? null;
      const kept = now.items.map((_, i) => i).filter((i) => !gone.has(i));
      const at = (old) => (old == null ? old : kept.indexOf(old));
      now.items = kept.map((i) => { const item = now.items[i]; const after = item.after === index ? cause : item.after; return { ...item, ...('under' in item && { under: at(item.under) }), ...('after' in item && { after: at(after) }) }; });
      now.dropped = [...(now.dropped ?? []), keyOf(text)];
    });
    return { done: true, message: `Took out “${text}”.` };
  }

  // ---------- Explaining ----------

  /** Draws everything said so far again, keeping what was changed by hand. */
  async function redraw(more = []) {
    explaining = board.id;
    const nlp = await grammar();
    const said = [...board.said];
    // The recogniser puts no full stop where the teacher only paused: "These man-made" "things in the seasoning."
    let cutOff = '';
    if (more.length && said.length && !/^(?:and|but|so|then|because|also|it|they|he|she|we|you|i|this|there)\b/i.test(more[0]) && /[\p{L}\p{N},]\s*$/u.test(said.at(-1))) {
      const start = said.pop().replace(/[\s,]+$/, '');
      const joined = (words) => `${words} ${/^(?:I\b|\p{Lu}{2})/u.test(more[0]) ? more[0] : more[0][0].toLowerCase() + more[0].slice(1)}`;
      cutOff = start.split(/(?<=[.!?])\s+/).at(-1);
      said.push(joined(start), ...more.slice(1));
      more = [joined(cutOff), ...more.slice(1)];
    } else said.push(...more);
    change('the last thing drawn', (now) => {
      now.said = said;
      // What the AI model drew, or the teacher changed, stays. The new words are added to it.
      if ((now.better || now.edited) && !(now.chosen && !more.length)) {
        // The box made of half a sentence makes room for the whole one.
        const words = (text) => text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [], half = words(cutOff);
        const last = now.items.at(-1);
        if (cutOff && last && !last.own && !last.first && !last.photo && !now.items.some(({ under }) => under === now.items.length - 1) && words(last.text).every((word) => half.includes(word))) now.items.pop();
        append(now, nlp, more);
      }
      else fill(now, explain(nlp, said, { ...(now.topic && { topic: now.topic }), ...(now.chosen && { kind: now.chosen }) }));
    });
    if (!aiIsSlow() || !busy) improve(board);
  }

  /** Adds what some new sentences say to the end of a drawing. */
  function append(now, nlp, more) {
    if (!more.length) return;
    const wordsIn = (words) => words.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.map((word) => word.replace(/s$/, '')) ?? [];
    // The heading that some words name; "they" and "it" go on with the last one.
    const sideFor = (words) => {
      if (/\bboth\b/i.test(words)) return 2;
      const named = [0, 1].filter((side) => wordsIn(now.sides?.[side] ?? '').some((word) => word.length > 2 && wordsIn(words).includes(word)));
      return named.length === 1 ? named[0] : null;
    };
    for (const { text, more: rest, when } of explain(nlp, more, { kind: now.kind === 'compare' ? 'map' : now.kind }).items) {
      if (now.items.some((item) => keyOf(item.text) === keyOf(text)) || now.dropped?.includes(keyOf(text))) continue;
      const last = now.items.length - 1;
      now.items.push({ id: newId(), text, ...(rest && { more: rest }), ...(when && { when }), ...(now.kind === 'cause' && { after: last >= 0 ? last : null }), ...(now.kind === 'compare' && { side: sideFor(text) ?? sideFor(more.join(' ')) ?? now.items.at(-1)?.side ?? 0 }) });
    }
  }

  /** Puts a drawing on the board, keeping what was changed by hand. */
  function fill(now, made) {
    const old = new Map(now.items.map((item) => [keyOf(item.first ?? item.text), item]));
    const drawn = made.items.map((item) => { const was = old.get(keyOf(item.text)); return { ...item, id: was?.id ?? newId(), ...(was?.first && { first: was.first, text: was.text }), ...(was?.hidden && { hidden: true }), ...(was?.photo && { photo: was.photo }) }; });
    const skip = new Set(now.dropped ?? []);
    const keepAt = drawn.map((item, i) => i).filter((i) => !skip.has(keyOf(drawn[i].text)));
    now.items = keepAt.map((i) => ({ ...drawn[i], ...(drawn[i].under != null && { under: keepAt.indexOf(drawn[i].under) === -1 ? null : keepAt.indexOf(drawn[i].under) }), ...(drawn[i].after != null && { after: keepAt.indexOf(drawn[i].after) === -1 ? null : keepAt.indexOf(drawn[i].after) }) }));
    now.items.push(...[...old.values()].filter((item) => item.own && !now.items.some(({ id }) => id === item.id)).map((item) => ({ ...item, under: undefined, after: undefined })));
    now.kind = made.kind;
    now.title = now.titled ? now.title : made.title;
    now.sides = made.sides;
    now.like = made.like;
  }

  /** Lets the AI model draw the same explanation, if it is there. It only takes a second or two, and often understands more. */
  let improving = false; // only one question is asked at a time
  let next = null; // the drawing to improve after this one
  const isOwn = (one) => one.edited || one.items.some((item) => item.hidden) || (one === board && document.querySelector('.box-editor'));
  async function improve(one) {
    if (!one?.said?.length || !aiIsOn() || isOwn(one)) return;
    if (improving) { next = one.id; return; }
    improving = true;
    try {
      const { id, said, chosen, topic } = one;
      const answer = checkDrawing(await askDrawing({ said, topic, kind: chosen ?? (looksLikeComparison(said, topic) ? 'compare' : undefined) }), said, { topic, chosen });
      const nlp = await grammar();
      const now = boards.find((other) => other.id === id);
      // The teacher may have gone on talking: the rest is added to the answer. After an undo or a change by hand, it is dropped.
      if (answer && now && !isOwn(now) && now.chosen === chosen && said.every((text, i) => now.said?.[i] === text)) {
        const size = now.items.length;
        improved(now, () => { fill(now, answer); now.better = true; append(now, nlp, now.said.slice(said.length)); });
        if (busy === 'explain' && now.items.length > size) lastWord = Date.now();
      }
    } finally { improving = false; }
    if (next) { const { [0]: waitingOne } = boards.filter((other) => other.id === next); next = null; improve(waitingOne); }
  }

  // The model may come back from a rest in the middle of an explanation.
  onAi(({ type }) => { if (type === 'loaded' && busy === 'explain' && board?.said && !board.better) improve(board); });

  /** The kind is known before anything is explained: the drawing is there at once, and keeps its kind. */
  function begin({ kind, topic }) {
    waiting = null;
    Object.assign(start({ kind, topic: topic && titleFrom(topic) }), { said: [], topic, chosen: kind });
    explaining = board.id;
  }

  let cut = null; // the start of a sentence, said before a pause: "However."
  async function hear(text) {
    if (isManaging(text)) return null;
    text = await mend(text);
    if (cut) text = `${cut.replace(/[\s.,!?]+$/, '')}${/^(?:however|on the other hand|in contrast|therefore|as a result)\W*$/i.test(cut) ? ',' : ''} ${/^I\b/.test(text) ? text : text[0].toLowerCase() + text.slice(1)}`;
    cut = null;
    if (/^\W*(?:(?:okay|and|so|but|now)[\s,]+)*(?:however|on the other hand|in contrast|therefore|as a result|because|if|when|but|and|so|for example|(?:an?|one|another)(?:\s+of\s+the)?\s+(?:\w+\s+)?(?:\w+)\s+(?:is|are|was))[\s.,…]*$/i.test(text)) { cut = text; return { heard: true }; }
    // "Let me explain." "The life cycle of a frog." Now it is clear what to draw.
    const empty = board && board.chosen && !board.said.length && !board.items.length;
    if (empty ? !board.topic : !board && !waiting?.said?.length && !waiting?.topic) {
      const subject = readSubject(text);
      if (subject) {
        if (empty) { Object.assign(board, { topic: subject.topic, title: titleFrom(subject.topic) }); keep(); draw(); } else begin(subject);
        if (subject.alone) return { heard: true };
        text = text.trim().replace(/^[^.!?]+[.!?]\s+/, '');
      }
    } else if (empty) { // "The life cycle has four stages" says nothing new
      const subject = readSubject(text), all = keyOf(board.topic);
      if (subject?.alone && subject.topic.split(/\s+/).every((word) => /^(?:the|an?)$/i.test(word) || all.includes(keyOf(word)))) return { heard: true };
    }
    const size = () => (board?.items ?? []).map((item) => `${item.text}${item.more ?? ''}`).join().length;
    const drawn = size();
    if (!board?.said) {
      waiting = { ...waiting, said: [...(waiting?.said ?? []), text] };
      const nlp = await grammar();
      const made = explain(nlp, waiting.said, { topic: waiting.topic || undefined });
      if (made.items.length < 1) return { heard: true };
      const { said, topic } = waiting;
      waiting = null;
      const fresh = start({ kind: made.kind, topic: topic || made.title });
      Object.assign(fresh, { said: [], topic }); // undoing the first drawing takes its words away too
      await redraw(said);
    } else await redraw([text]);
    if (size() !== drawn) lastWord = Date.now(); // talk that adds nothing doesn't keep the drawing going
    return { heard: true };
  }

  // ---------- What to do with an instruction ----------

  const NOT_A_BOX = { done: false, message: 'That is a heading, not a box.' };
  const actions = {
    start({ kind, topic, sides, brainstorm }) {
      waiting = null;
      start({ kind, topic: topic && (kind === 'map' ? topic.replace(/^the\s+/i, '') : topic), sides });
      setBusy(brainstorm ? 'brainstorm' : null);
      return { done: true, message: brainstorm ? `Brainstorming${topic ? ` about ${topic}` : ''}. Say an idea and I'll add it. Say “stop” when you finish.` : `Started a ${NAMES[kind].toLowerCase()}${topic ? ` about ${topic}` : ''}. Say “add” and an idea.` };
    },
    async explain({ topic, said, kind }) {
      warmAi();
      waiting = { topic: topic ?? '', said: [] };
      cut = null;
      board = null;
      $('board').hidden = true;
      onResize();
      setBusy('explain');
      if (kind) begin({ kind, topic });
      if (said) await hear(said);
      if (kind) return { done: true, message: `Drawing ${kind === 'map' ? 'a mind map' : kind === 'steps' ? 'steps' : kind === 'cause' ? 'causes and effects' : `a ${NAMES[kind].toLowerCase()}`}. Explain it, and say “that\'s it” when you finish.` };
      return { done: true, message: 'Listening to your explanation. I draw it as you talk. Say “that\'s it” when you finish.' };
    },
    /** Goes on with a drawing that was finished: the one named, the one on the screen, or the last one. */
    async continue({ topic, explain: byExplaining, said } = {}) {
      const named = topic && mine().filter((one) => one.title && (keyOf(one.title).includes(keyOf(topic)) || keyOf(topic).includes(keyOf(one.title)))).at(-1);
      if (topic && !named) return { done: false, message: `There is no drawing about ${topic} for this PDF.` };
      const one = named || board || mine().find(({ id }) => id === ended?.id) || mine().at(-1);
      if (!one) return { done: false, message: 'There is no drawing for this PDF yet. Say “start a mind map about” and the topic.' };
      waiting = cut = null;
      if (one !== board) open(one);
      if (byExplaining && !one.said) { one.said = []; one.edited = true; } // what is there stays, and new sentences are added
      const mode = one.said ? 'explain' : 'brainstorm';
      if (mode === 'explain') { warmAi(); explaining = one.id; }
      setBusy(mode);
      const first = said ? await take(said, { spoken: true }) : null;
      return { done: true, message: first?.message || `Going on with ${one.title ? `“${one.title}”` : `the ${NAMES[one.kind].toLowerCase()}`}. ${mode === 'explain' ? 'Keep explaining' : 'Say an idea'}, and say “that's it” when you finish.` };
    },
    stop() { const was = busy; setBusy(null); waiting = null; return { done: true, message: was === 'brainstorm' ? 'Finished adding ideas. Say “continue the mind map” to add more.' : board ? 'Finished the drawing. Say “continue” to add more, or “hide the answers” to use it for questions.' : 'Stopped. There was nothing to draw yet.' }; },
    turn({ kind }) {
      if (kind === board.kind) { if (board.said) board.chosen = kind; return { done: true, message: `This is ${/s$/.test(NAMES[kind]) ? '' : 'a '}${NAMES[kind].toLowerCase()} now.` }; }
      if (board.said && !board.edited && !board.items.some((item) => item.hidden)) { board.chosen = kind; board.better = false; return redraw().then(() => ({ done: true, message: `Changed it to ${NAMES[kind].toLowerCase()}.` })); }
      change('changing the kind of drawing', (now) => {
        // The branches of a mind map are remembered for when it becomes one again.
        const parentOf = (item) => (now.kind === 'map' ? now.items[item.under]?.id : item.parent);
        const ids = now.items.map(({ id }) => id);
        now.items = now.items.map((item, i) => ({ id: item.id, parent: parentOf(item), text: item.text, own: item.own, hidden: item.hidden, photo: item.photo, more: item.more, when: item.when, ...(kind === 'map' && { under: ids.includes(item.parent) ? ids.indexOf(item.parent) : null }), ...(kind === 'cause' && { after: i ? i - 1 : null }), ...(kind === 'compare' && { side: item.side ?? i % 2 }) }));
        now.kind = kind;
        if (kind === 'compare') now.sides ??= ['', ''];
      });
      return { done: true, message: `Changed it to ${NAMES[kind].toLowerCase()}.` };
    },
    show() {
      const last = board ?? mine().at(-1);
      if (!last) return { done: false, message: 'There is no drawing for this PDF yet. Say “start a mind map about” and the topic.' };
      open(last);
      return { done: true, message: `Showing “${last.title || NAMES[last.kind]}”.` };
    },
    close() { open(null); return { done: true, message: 'Closed the board. Say “show the board” to see it again.' }; },
    delete() {
      const gone = board;
      const undoable = () => { history.add({ what: 'deleting the drawing', pdf: gone.pdf, undo: () => put(true), redo: () => put(false) }); put(false); };
      const put = (back) => { boards = back ? [...boards, gone] : boards.filter((one) => one.id !== gone.id); if (pdf() === gone.pdf && (back || board?.id === gone.id)) open(back ? gone : null); keep(); };
      ask({ question: `Delete the drawing${gone.title ? ` “${gone.title}”` : ''}?`, what: 'the drawing', yes: undoable });
      return { done: true, message: '' };
    },
    size({ full }) { board.full = full; $('board').classList.toggle('full', full); keep(); onResize(); draw(); return { done: true, message: full ? 'Made the board bigger.' : 'Showing the board beside the page.' }; },
    hide({ what }) {
      const at = what === undefined ? null : find(what);
      if (at === -1) return NOT_A_BOX;
      if (!board.items.length) return { done: false, message: 'There is nothing to hide yet.' };
      change('hiding', (now) => { now.items.forEach((item, i) => { if (at === null || at === i) item.hidden = true; }); });
      return { done: true, message: at === null ? 'Hid the boxes. Say “show the next one”, or press a box.' : `Hid “${board.items[at].text}”.` };
    },
    reveal({ what }) {
      const at = what === undefined ? null : find(what);
      if (at === -1) return NOT_A_BOX;
      if (only && (at === null || !branch(only).has(at))) only = null;
      change('showing', (now) => { now.items.forEach((item, i) => { if (at === null || at === i) delete item.hidden; }); });
      return { done: true, message: at === null ? 'Showing everything.' : `Showing “${board.items[at].text}”.` };
    },
    /** Brings one idea forward, with all that belongs to it. The others stay as shadows. */
    only({ what }) {
      const side = isTitle(what) ? null : sideOf(what), at = find(what);
      if (at < 0 && !(side >= 0 && side !== null)) return NOT_A_BOX;
      only = at >= 0 ? { id: board.items[at].id } : { side };
      if (at >= 0 && board.items[at].hidden) change('showing', (now) => { delete now.items[at].hidden; }); else draw();
      only.after = history.next;
      return { done: true, message: `Only “${at >= 0 ? board.items[at].text : board.sides[side]}”. Say “show everything” to see the rest.` };
    },
    whole() { only = null; draw(); return { done: true, message: 'Showing everything.' }; },
    next({ asked } = {}) {
      const wanted = asked && question && Date.now() - question.time < 120000 ? board.items.findIndex((item) => item.hidden && item.id === question.id) : -1;
      const inside = only && !(wanted >= 0) ? board.items.findIndex((item, i) => item.hidden && branch(only).has(i)) : -1; // what stands in front comes first
      const at = wanted >= 0 ? wanted : inside >= 0 ? inside : board.items.findIndex((item) => item.hidden);
      if (at < 0) return { done: false, message: 'Nothing is hidden.' };
      if (only && !branch(only).has(at)) only = null;
      change('showing', (now) => { delete now.items[at].hidden; });
      return { done: true, message: `Showing “${board.items[at].text}”.` };
    },
    remove: ({ what }) => (find(what) < 0 ? NOT_A_BOX : remove(find(what))),
    rename({ what, to }) {
      const at = find(what), side = isTitle(what) ? -1 : sideOf(what);
      changeByHand(`changing “${what}”`, (now) => { if (at < 0 && side >= 0) now.sides[side] = capital(to); else if (at < 0) { now.title = capital(to); now.titled = true; } else rewrite(now.items[at], to); });
      return { done: true, message: `Changed it to “${capital(to)}”.` };
    },
    add: ({ what, to, top }) => add(what, to, top),
    /** The next ideas go under this box, or, with null, straight to the topic. */
    into({ what, fresh }) {
      const at = what === null ? -1 : find(what);
      if (what !== null && at < 0) return NOT_A_BOX;
      waiting = cut = null;
      if (busy !== 'brainstorm') setBusy('brainstorm');
      into = at >= 0 ? board.items[at].id : null;
      showState();
      return { done: true, message: at >= 0 ? `Say an idea for “${board.items[at].text}”. Say “new branch” to go back to the topic.` : fresh ? 'Say the idea for the new branch.' : 'The next ideas go straight to the topic.' };
    },
    /** "Another idea?" The next words are one. */
    listen: () => ({ done: true, message: into ? `Say an idea for “${board.items.find(({ id }) => id === into)?.text}”.` : 'Say the idea.' }),
    async picture({ of, on }) {
      const place = pdf(), on_ = board;
      const looking = findPicture(of);
      // On slow internet the lesson goes on, and the picture comes when it comes.
      const soon = await Promise.race([looking, new Promise((resolve) => { setTimeout(resolve, 2500, 'later'); })]);
      if (soon !== 'later') return this.place(soon, { of, on });
      looking.then((found) => {
        if (pdf() !== place) return;
        if (board !== on_) { say(`The board changed, so I left out the picture of ${of}.`); return; }
        const { done, message } = this.place(found, { of, on });
        (done ? say : warn)(message);
      });
      return { done: true, message: `Looking for a picture of ${of}…` };
    },
    place(found, { of, on }) {
      if (!found) return { done: false, message: `I couldn't get a picture of ${of}. Check the internet connection.` };
      const name = capital(of.replace(/^(?:the|a|an|some)\s+/i, ''));
      if (!board) start({ kind: 'map', topic: name });
      let at = on ? find(on) : find(of);
      changeByHand(`the picture of ${of}`, (now) => {
        lastPhoto = 'title';
        now.photosChecked = true;
        if (at < 0 && isTitle(on ?? of)) { if (found.unfit) delete now.photo; else now.photo = found.picture; return; }
        if (at < 0) { at = now.items.length; now.items.push({ id: newId(), text: name, own: true, ...(now.kind === 'compare' && { side: 0 }), ...(now.kind === 'cause' && { after: at ? at - 1 : null }) }); }
        lastPhoto = now.items[at].id;
        if (found.unfit) delete now.items[at].photo; else now.items[at].photo = found.picture;
      });
      if (found.unfit) return { done: true, message: `I can't be sure that a photo of ${of} suits children, so I added ${pictureFor(name) ? 'a small drawing' : 'only the words'}.` };
      return { done: true, message: `Added a picture of ${of}, from Wikipedia (${found.title}).` };
    },
    /** "Change the picture": another photo of the same thing. The one that was turned down never comes back. */
    swap({ of, bad }) {
      const has = [...board.items.keys()].filter((i) => board.items[i].photo);
      const nth = of ? placeIn(of, has.length) : -1, at = nth >= 0 ? has[nth] : of ? find(of) : has.length ? (has.find((i) => board.items[i].id === lastPhoto) ?? has.at(-1)) : -1;
      const onTitle = of ? nth < 0 && isTitle(of) : board.photo && (lastPhoto === 'title' || !has.length);
      const old = onTitle ? board.photo : board.items[at]?.photo;
      if (!old && of) return this.picture({ of }); // "Another picture of a lion", and there is none yet
      if (!old) return { done: false, message: 'There is no photo on the board.' };
      lastPhoto = onTitle ? 'title' : board.items[at].id;
      const from = sourceOf(old), topic = from?.topic ?? (onTitle ? board.title : board.items[at].text), id = onTitle ? null : board.items[at].id, { id: on_ } = board;
      findPicture(topic, from?.file ?? '?', bad).then((found) => {
        const to = board?.id === on_ && (onTitle ? board : board.items.find((item) => item.id === id));
        if (!to || to.photo !== old) return;
        if (!found) { warn('I couldn\'t get another picture. Check the internet connection.'); return; }
        if (!found.picture && !bad) { warn(`I have no other good photo of ${topic}.`); return; }
        changeByHand('changing a photo', (now) => { const one = onTitle ? now : now.items.find((item) => item.id === id); if (found.picture) one.photo = found.picture; else delete one.photo; });
        say(found.picture ? `Here is another photo of ${topic}.` : `I have no other good photo of ${topic}, so I took it away.`);
      });
      return { done: true, message: `Looking for another photo of ${topic}…` };
    },
    /** "Change the topic to rivers". Without a topic, the next words are it. */
    retitle({ to }) {
      if (!board && !waiting) return { done: false, message: 'There is no drawing open.' };
      if (!to) { renaming = { id: board?.id ?? null, time: Date.now() }; return { done: true, message: 'Say the new topic.' }; }
      renaming = null;
      lastWord = Date.now();
      const { topic = to, kind } = readSubject(to) ?? {}, title = titleFrom(topic);
      if (!board) { // explained, and nothing is drawn yet
        if (kind) begin({ kind, topic }); else waiting = { ...waiting, topic };
        return { done: true, message: `The topic is “${title}”. Go on explaining.` };
      }
      const sides = board.kind === 'compare' && to.match(/^(?:the\s+difference\s+between\s+)?(.+?)\s+(?:and|or|with)\s+(.+)$/i)?.slice(1).map(capital);
      if (board.kind === 'compare' && !sides && board.sides.some(Boolean)) return { done: false, message: 'Say both things to compare, such as “Change the topic to cats and dogs”.' };
      change('changing the topic', (now) => {
        if (sides) now.sides = sides;
        now.title = sides ? sides.join(' and ') : title;
        now.titled = true;
        if (now.said) Object.assign(now, { topic }, kind && !now.items.length && { kind, chosen: kind });
      });
      return { done: true, message: `The topic is “${board.title}”.` };
    },
    /** "Remove the picture": the one named, or the newest. At once, because the class is looking at it. */
    unpicture({ of, all }) {
      if (all) { changeByHand('removing the photos', (now) => { delete now.photo; for (const item of now.items) delete item.photo; }); return { done: true, message: 'Removed the photos.' }; }
      const has = [...board.items.keys()].filter((i) => board.items[i].photo);
      const at = of ? find(of) : has.length ? (has.find((i) => board.items[i].id === lastPhoto) ?? has.at(-1)) : -1;
      const onTitle = of ? isTitle(of) : board.photo && (lastPhoto === 'title' || !has.length);
      if (onTitle ? !board.photo : !board.items[at]?.photo) return { done: false, message: of ? `There is no photo of ${of} on the board.` : 'There is no photo on the board.' };
      changeByHand('removing a photo', (now) => { if (onTitle) delete now.photo; else delete now.items[at].photo; });
      return { done: true, message: 'Removed the photo.' };
    },
  };
  const justFinished = () => Boolean(ended && ended.id === board?.id && Date.now() - ended.time < 180000);
  const rewrite = (item, to) => { item.first ??= item.text; item.text = capital(to); };

  /** Whether these words are the whole of a box or a heading: "your body language" is not the box “Body”. */
  const named = (words) => Boolean(board) && [...board.items.map(({ text }) => text), ...(board.kind === 'compare' ? board.sides : [])].some((text) => keyOf(text) === keyOf(words));

  /**
   * Tries some words as something for the board.
   * @returns {Promise<object|null>} {done, message}; {heard: true} for part of an explanation; null if they are not about the board.
   */
  async function take(text, { spoken = false, isInstruction = () => false, isReading = () => false } = {}) {
    await loaded;
    // "Under eating out, what was the second argument?" "That's right, show it."
    const about = board?.items.some((item) => item.hidden) ? readQuestion(text, { sides: board.kind === 'compare' ? board.sides : [], items: board.items }) : null;
    if (about !== null) question = { id: board.items[about].id, time: Date.now() };
    const talk = readBoardTalk(text, { open: Boolean(board), photos: hasPhoto(), only: Boolean(only), map: board?.kind === 'map' && busy !== 'explain', finished: justFinished(), busy: Boolean(busy), spoken, isInstruction, named, isTitle, has: (words) => find(words) >= 0 || isTitle(words) || sideOf(words) >= 0 || /^(?:both|the middle)$/i.test(words) });
    if (renaming && !talk && !isInstruction(text) && !/\?/.test(text) && !/^\W*(?:who|what|where|when|why|how|can|could|do|does|did|is|are|any|i|you|we)\b/i.test(text) && !isManaging(text)) {
      const { id, time } = renaming, to = text.trim().replace(/^(?:(?:okay|ok|um+|uh+|so|now|let['’]?s\s+(?:do|say|make\s+it)|it['’]?s|it\s+is|about|make\s+it|to)[\s,]+)+/i, '').replace(/[\s.,!?]+$/, '');
      renaming = null;
      if (to && id === (board?.id ?? null) && Date.now() - time < 15000 && to.split(/\s+/).length <= 8) return actions.retitle({ to });
    }
    if (talk?.do === 'continue' && talk.said && isInstruction(talk.said)) return null; // "Let's continue. Go to page five."
    // "Let me explain with a timeline", in the middle of it: the same drawing, in another way.
    if (busy === 'explain' && board && talk?.do === 'explain' && talk.kind && !talk.topic && !talk.said) return actions.turn(talk);
    const goesOn = busy === 'explain' && talk?.do === 'explain' && !((board?.said?.length || board?.items.length || ((talk.topic || talk.kind) && (board || waiting?.topic))) && isNewExplanation(text, talk));
    if (talk && !goesOn) {
      if (spoken && talk.do === 'explain' && /^imagine\b/i.test(talk.said) && !talk.topic && isReading(text)) return null; // the first words of the passage
      if (talk.do === 'explain' && talk.said && isInstruction(talk.said)) return null; // "Let me explain. Highlight the first sentence."
      if (!spoken && talk.do === 'explain' && !talk.topic && !talk.said) talk.said = '';
      return actions[talk.do](talk);
    }
    // "First, in a game, you are the hero..." read from the book belongs on the map that is being made.
    const ofPage = busy === 'brainstorm' && spoken && isReading(text) && sentenceIdeas(text, { read: true });
    if (ofPage) { lastWord = Date.now(); return add(ofPage); }
    if (!busy || isInstruction(text)) return null;
    const kind = busy === 'explain' && !board && readKind(text, { explaining: true });
    if (kind) { begin({ kind, topic: waiting?.topic ?? '' }); return { done: true, message: `${NAMES[kind]}. Explain it, and say “that's it” when you finish.` }; }
    if (busy === 'explain') return hear(text);
    const ideas = readIdea(text) ?? sentenceIdeas(text);
    lastWord = Date.now();
    return ideas && add(ideas);
  }

  // ---------- Drawing ----------

  const SVG = 'http://www.w3.org/2000/svg';
  const born = new Map(); // when each box appears: a new idea grows out of its branch
  let last = null; // how the board was drawn before, so that everything glides to its new place

  let icons = null; // the drawings, read when the first board opens
  /** A small drawing, or the letter for it until the drawings are there. */
  function drawing(picture) {
    const span = Object.assign(document.createElement('span'), { className: 'symbol' });
    if (icons?.[picture]) span.append(Object.assign(document.createElement('img'), { alt: '', src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${icons[picture]}</svg>`)}` }));
    else span.textContent = picture;
    return span;
  }
  const depthOf = (index) => { let depth = 1; for (let at = index; depth < 30 && board.items[at]?.under != null; at = board.items[at].under) depth += 1; return depth; };

  /** The words of a box, with the amounts in them larger: "Wait for *3 minutes*". */
  function withAmounts(text) {
    const span = document.createElement('span');
    let from = 0;
    for (const { start: at, end } of amountsIn(text)) { span.append(text.slice(from, at), Object.assign(document.createElement('b'), { textContent: text.slice(at, end) })); from = end; }
    span.append(text.slice(from));
    return span;
  }

  /**
   * A colour always tells something: which branch, which side, or cause and effect (blue for a reason, as on the page).
   * Steps and dates belong together, so they share one. Their numbers tell the order.
   */
  function colorOf(item, index) {
    if (board.kind === 'map') return branchOf(index) % 6;
    if (board.kind === 'compare') return SIDES[item.side ?? 0];
    return partOf(index) === 'Effect' ? 2 : 0;
  }
  const SIDES = [0, 2, 3]; // the colours of one side, the other, and what both share
  /** In causes and effects, what a box is. In the middle of a chain it is both, and says nothing. */
  function partOf(index) {
    if (board.kind !== 'cause') return null;
    const leads = board.items.some(({ after }) => after === index), comes = board.items[index].after != null;
    return leads === comes ? null : leads ? 'Cause' : 'Effect';
  }

  function box(item, index, symbol) {
    const element = document.createElement('button');
    element.className = 'box';
    element.dataset.index = index;
    if (board.kind === 'map') element.dataset.depth = Math.min(3, depthOf(index));
    element.dataset.color = colorOf(item, index);
    const part = partOf(index);
    if (part) element.dataset.part = part;
    if (item.hidden) { element.classList.add('covered'); element.textContent = '?'; element.setAttribute('aria-label', 'Hidden. Press to show it.'); }
    else {
      const picture = item.photo ? Object.assign(document.createElement('img'), { className: 'photo', src: item.photo, alt: '' }) : null;
      element.classList.toggle('with-photo', Boolean(picture));
      if (board.kind === 'steps' || board.kind === 'cycle') element.append(Object.assign(document.createElement('strong'), { className: 'number', textContent: `${index + 1}` }));
      if (picture) element.append(picture); else if (symbol) element.append(drawing(symbol));
      const words = document.createElement('span');
      words.className = 'words';
      if (item.when) words.append(Object.assign(document.createElement('strong'), { textContent: item.when }));
      words.append(withAmounts(item.text));
      if (item.more) words.append(Object.assign(document.createElement('small'), { textContent: item.more }));
      element.append(words);
      element.title = 'Press to change or remove';
    }
    return element;
  }
  const branchOf = (index) => { let at = index; for (let i = 0; i < 30 && board.items[at]?.under != null; i += 1) at = board.items[at].under; return board.items.slice(0, at).filter((item) => item.under == null).length; };

  function draw() {
    if (!board) return;
    if (!icons) { icons = {}; import('./drawings.mjs').then(({ DRAWINGS }) => { icons = DRAWINGS; draw(); }).catch(console.error); }
    const { kind, items } = board;
    $('board-kind').value = kind;
    $('board-full').textContent = board.full ? 'Beside the page' : 'Bigger';
    $('board').classList.toggle('full', board.full);
    $('board-next').hidden = !items.some((item) => item.hidden);
    $('board-hide').hidden = !items.some((item) => !item.hidden);
    const sheet = $('board-sheet'), space = $('board-space');
    const title = Object.assign(document.createElement('button'), { className: 'topic', title: 'Press to change the title' });
    const symbol = board.photo || kind === 'compare' ? null : pictureFor(board.title);
    title.classList.toggle('with-photo', Boolean(board.photo));
    if (board.photo) title.append(Object.assign(document.createElement('img'), { className: 'photo', src: board.photo, alt: '' }));
    else if (symbol) title.append(drawing(symbol));
    title.append(Object.assign(document.createElement('span'), { textContent: board.title || (kind === 'map' ? 'Topic?' : NAMES[kind]) }));
    const heads = kind === 'compare' ? board.sides.map((side, i) => { const head = Object.assign(document.createElement('button'), { className: 'topic side', title: 'Press to change' }); head.dataset.side = i; head.dataset.color = SIDES[i]; const small = pictureFor(side); if (small) head.append(drawing(small)); head.append(Object.assign(document.createElement('span'), { className: 'words', textContent: side || '?' })); return head; }) : [];
    const pictures = picturesFor(items.map((item) => (item.photo ? null : item.text)), [board.photo ? '' : board.title, ...(kind === 'compare' ? board.sides : [])]);
    const boxes = items.map((item, i) => box(item, i, pictures[i]));
    const lines = document.createElementNS(SVG, 'svg');
    sheet.style.transform = 'none';
    sheet.classList.remove('narrow', 'short', 'beside');
    sheet.dataset.kind = kind;
    sheet.replaceChildren(lines, title, ...heads, ...boxes);
    /** A box is as wide as its longest line, and the boxes of steps or a comparison are all equally wide. */
    const tidy = () => {
      const all = [title, ...heads, ...boxes];
      for (const element of all) element.style.width = '';
      const widths = all.map((element) => {
        const words = element.querySelector('.words, :scope > span:last-child');
        if (!words || element.offsetHeight < 60) return 0;
        const range = document.createRange();
        const lines = words.children.length ? [...words.children] : [words];
        const zoom = element.getBoundingClientRect().width / element.offsetWidth || 1; // the sheet may still be zoomed from before
        const width = Math.max(...lines.map((line) => { range.selectNodeContents(line); return range.getBoundingClientRect().width; })) / zoom;
        return words.offsetWidth - width > 6 && !element.classList.contains('with-photo') ? Math.ceil(element.offsetWidth - words.offsetWidth + width + 1) : 0;
      });
      all.forEach((element, i) => { if (widths[i]) element.style.width = `${widths[i]}px`; });
      if (kind !== 'steps' && kind !== 'compare') return;
      const widest = Math.max(0, ...boxes.map((element) => element.offsetWidth));
      for (const element of boxes) element.style.width = `${widest}px`;
    };
    tidy();
    const size = (element) => ({ w: element.offsetWidth, h: element.offsetHeight });
    const room = { w: space.clientWidth - 48, h: space.clientHeight - 48 };
    // A board without boxes has only its title.
    const arrange = () => layOut(board, { title: size(title), items: boxes.map(size), sides: heads.map(size) }, room.w / room.h);
    const largest = ({ width, height }) => Math.min(room.w / width, room.h / height);
    let made = items.length || heads.length ? arrange() : { places: [], title: { x: title.offsetWidth / 2, y: title.offsetHeight / 2 }, lines: [], ...size(title), width: title.offsetWidth, height: title.offsetHeight };
    if (made.places.length && largest(made) < 1.6) {
      // Little room: narrower boxes with more lines, or pictures beside the words, may let the words be larger.
      const beside = CARDS.includes(kind) && sheet.querySelector('.box > .symbol') ? [['beside', 1.15], ['beside narrow', 1.2]] : [];
      let best = { made, size: largest(made), how: '' };
      for (const [how, worth] of [...(largest(made) < 1.2 ? [['narrow', 1.05]] : []), ...beside]) {
        sheet.classList.remove('narrow', 'beside');
        sheet.classList.add(...how.split(' '));
        tidy();
        const other = arrange(), size = largest(other) / worth;
        if (size > best.size) best = { made: other, size, how };
      }
      sheet.classList.remove('narrow', 'beside');
      if (best.how) sheet.classList.add(...best.how.split(' '));
      tidy();
      ({ made } = best);
    }
    // Seen from the back of the room, few words that can be read are worth more than all of them: small print goes first.
    if (made.places.length && !only && largest(made) * 16 < 13 && sheet.querySelector('.box small')) { sheet.classList.add('short'); tidy(); made = arrange(); }
    const panels = (made.panels ?? []).map(({ x, y, w, h, side }) => {
      const panel = Object.assign(document.createElement('div'), { className: 'ground', textContent: side === 2 ? 'Both' : '' });
      Object.assign(panel.dataset, { side, color: SIDES[side] });
      Object.assign(panel.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
      return panel;
    });
    lines.before(...panels);
    const put = (element, { x, y }) => { element.style.left = `${x - element.offsetWidth / 2}px`; element.style.top = `${y - element.offsetHeight / 2}px`; };
    put(title, made.title);
    heads.forEach((head, i) => put(head, made.sides[i]));
    boxes.forEach((element, i) => put(element, made.places[i]));
    lines.setAttribute('width', made.width);
    lines.setAttribute('height', made.height);
    lines.innerHTML = '<defs><marker id="board-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z"/></marker></defs>';
    for (const { path, arrow, item, solid } of made.lines) { const line = document.createElementNS(SVG, 'path'); line.setAttribute('d', path); line.setAttribute('class', solid ? 'line solid' : 'line'); if (item !== undefined) line.dataset.color = boxes[item].dataset.color; if (arrow) line.setAttribute('marker-end', 'url(#board-arrow)'); lines.append(line); }
    // What is brought forward, if it is still there and nothing was added somewhere else
    const chosen = only ? branch(only) : new Set();
    if (only && (!chosen.size || items.some((item, i) => last?.id === board.id && !last.places.has(item.id) && !chosen.has(i)))) { only = null; chosen.clear(); }
    $('board-whole').hidden = !only;
    const away = (element, yes) => element.classList.toggle('away', Boolean(only) && yes);
    away(title, true);
    heads.forEach((head, i) => away(head, only?.side !== i));
    for (const panel of panels) away(panel, Number(panel.dataset.side) !== only?.side);
    boxes.forEach((element, i) => away(element, !chosen.has(i)));
    [...lines.querySelectorAll('path.line')].forEach((line, i) => { const { item } = made.lines[i]; away(line, item === undefined || !chosen.has(item) || items[item].id === only?.id); });
    const part = { left: 0, top: 0, right: made.width, bottom: made.height };
    if (only) {
      const shown = [...boxes.filter((_, i) => chosen.has(i)), ...heads.filter((_, i) => only.side === i)].map((element) => ({ x: parseFloat(element.style.left), y: parseFloat(element.style.top), w: element.offsetWidth, h: element.offsetHeight }));
      Object.assign(part, { left: Math.min(...shown.map(({ x }) => x)), top: Math.min(...shown.map(({ y }) => y)), right: Math.max(...shown.map(({ x, w }) => x + w)), bottom: Math.max(...shown.map(({ y, h }) => y + h)) });
    }
    // Small boards are not blown up more than twice, and large ones scroll before they get too small to read.
    const scale = Math.max(0.45, Math.min(only ? 2.4 : 1.9, room.w / (part.right - part.left), room.h / (part.bottom - part.top)));
    sheet.style.width = `${made.width}px`;
    sheet.style.height = `${made.height}px`;
    sheet.style.transform = `scale(${scale})`;
    const start = (full, from, to) => (only ? full / 2 - ((from + to) / 2) * scale : Math.max(24, (full - to * scale) / 2));
    const [left, top] = [start(space.clientWidth, part.left, part.right), start(space.clientHeight, part.top, part.bottom)];
    // Nothing to scroll: no scroll bars either while the drawing glides to its place.
    const fits = made.width * scale <= room.w + 1 && made.height * scale <= room.h + 1;
    space.classList.toggle('still', Boolean(only) || fits);
    if (only || fits) space.scrollTo(0, 0);
    sheet.style.left = `${left}px`;
    sheet.style.top = `${top}px`;
    animate({ sheet, title, heads, boxes, panels, made, lines: [...lines.querySelectorAll('path.line')], now: { left, top, scale }, room });
    const recent = $('board-list');
    recent.replaceChildren(...mine().map((one, i) => Object.assign(document.createElement('option'), { value: one.id, textContent: one.title || `${NAMES[one.kind]} ${i + 1}`, selected: one.id === board.id })));
    recent.hidden = mine().length < 2;
    showState();
  }

  /** The boxes that belong to what was brought forward: an idea with everything under it, or one side of a comparison. */
  function branch({ id, side }) {
    if (id === undefined) return new Set([...board.items.keys()].filter((i) => (board.items[i].side ?? 0) === side));
    const found = new Set([board.items.findIndex((item) => item.id === id)].filter((i) => i >= 0));
    for (let size = 0; size !== found.size;) { size = found.size; board.items.forEach((item, i) => { if (item.under != null && found.has(item.under)) found.add(i); }); }
    return found;
  }

  const GLIDE = 450, LINE = 380, POP = 320; // milliseconds
  /** Lets new branches grow, and everything else glide from where it was. Only the picture moves: the places are set already. */
  const ground = ({ style: { left, top, width, height } }) => ({ left, top, width, height });
  function animate({ sheet, title, heads, boxes, panels, made, lines, now, room }) {
    const { items, id, kind } = board, time = performance.now();
    const same = last?.id === id && last.kind === kind;
    const news = items.filter((item) => !(same && last.places.has(item.id)));
    if (!same) born.clear();
    news.forEach((item, i) => born.set(item.id, time + i * Math.min(300, 1800 / news.length)));
    const settle = { duration: GLIDE, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' };
    const moved = same && last.room.w === room.w && last.room.h === room.h;
    const place = (element) => ({ x: parseFloat(element.style.left) + element.offsetWidth / 2, y: parseFloat(element.style.top) + element.offsetHeight / 2 });
    const glide = (element, was) => { const at = place(element); if (moved && was && Math.hypot(was.x - at.x, was.y - at.y) > 0.5) element.animate([{ transform: `translate(${was.x - at.x}px, ${was.y - at.y}px)` }, { transform: 'none' }], settle); };
    if (moved && ['left', 'top', 'scale'].some((key) => Math.abs(last.now[key] - now[key]) > 0.001)) {
      const how = ({ left, top, scale }) => ({ left: `${left}px`, top: `${top}px`, transform: `scale(${scale})` });
      sheet.animate([how(last.now), how(now)], settle);
    }
    panels.forEach((panel) => { const was = moved && last.panels.get(panel.dataset.side); if (was) panel.animate([was, ground(panel)], settle); });
    glide(title, last?.title);
    heads.forEach((head, i) => glide(head, last?.heads[i]));
    const late = (item) => (born.get(item?.id) ?? 0) - time; // when it begins, seen from now
    boxes.forEach((element, i) => {
      const begins = late(items[i]) + (kind === 'map' || kind === 'cause' || kind === 'steps' ? LINE * 0.7 : 0);
      if (begins + POP > 0) element.animate([{ opacity: 0, transform: 'scale(0.7)' }, { opacity: 1, transform: 'scale(1.04)', offset: 0.7 }, { opacity: 1, transform: 'none' }], { delay: begins, duration: POP, easing: 'ease-out', fill: 'backwards' });
      else if (same && last.hidden.has(items[i].id) && !items[i].hidden) element.animate([{ opacity: 0.2, transform: 'rotateX(80deg)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' });
      else glide(element, last?.places.get(items[i].id));
    });
    const paths = new Map();
    lines.forEach((line, i) => {
      const { path, to, solid, arrow } = made.lines[i], owner = to ?? (kind === 'steps' ? i + 1 : null), key = owner !== null ? items[owner]?.id : `line ${i}`;
      paths.set(key, path);
      const begins = owner !== null ? late(items[owner]) : same ? -Infinity : 0;
      if (begins + LINE > 0) {
        const how = { delay: begins, duration: LINE, easing: 'ease-in-out', fill: 'backwards' };
        if (solid) line.animate({ clipPath: [made.places[owner].x > made.title.x ? 'inset(0 100% 0 0)' : 'inset(0 0 0 100%)', 'inset(0 0 0 0)'] }, how);
        else if (arrow) line.animate({ opacity: [0, 1] }, how);
        else { line.setAttribute('pathLength', 1); line.animate([{ strokeDasharray: '1 1.2', strokeDashoffset: 1.1 }, { strokeDasharray: '1 1.2', strokeDashoffset: 0 }], how); }
        return;
      }
      const was = moved && last.paths.get(key), shape = (d) => d.replace(/-?[\d.]+/g, '#');
      if (was && was !== path && shape(was) === shape(path)) line.animate({ d: [`path("${was}")`, `path("${path}")`] }, settle);
    });
    last = { id, kind, room, now, panels: new Map(panels.map((panel) => [panel.dataset.side, ground(panel)])), title: place(title), heads: heads.map(place), places: new Map(items.map((item, i) => [item.id, place(boxes[i])])), hidden: new Set(items.filter((item) => item.hidden).map((item) => item.id)), paths };
  }

  // ---------- By hand ----------

  function editor(element, text, done, canRemove, addTo) {
    const form = document.createElement('form');
    form.className = 'box-editor';
    const input = Object.assign(document.createElement('input'), { value: text, maxLength: 120, autocomplete: 'off' });
    input.setAttribute('aria-label', 'Words in this box');
    form.append(input, Object.assign(document.createElement('button'), { className: 'primary', textContent: 'Save' }));
    if (canRemove) { const button = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Remove' }); button.onclick = () => { form.remove(); canRemove(); }; form.append(button); }
    if (addTo) { const button = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Add to this' }); button.onclick = () => { form.remove(); addTo(); }; form.append(button); }
    const at = element.getBoundingClientRect(), space = $('board-space').getBoundingClientRect();
    $('board-space').append(form);
    form.style.left = `${Math.max(8, Math.min(at.left - space.left, space.width - form.offsetWidth - 8)) + $('board-space').scrollLeft}px`;
    form.style.top = `${at.top - space.top + $('board-space').scrollTop}px`;
    input.select();
    form.onsubmit = (event) => { event.preventDefault(); const value = input.value.trim(); form.remove(); if (value && value !== text) done(value); };
    form.onkeydown = (event) => { if (event.key === 'Escape') { event.stopPropagation(); form.remove(); } };
    form.onfocusout = (event) => { if (event.relatedTarget && !form.contains(event.relatedTarget)) form.remove(); };
  }

  $('board-sheet').onclick = (event) => {
    const element = event.target.closest('button');
    if (!element) return;
    const { index, side } = element.dataset;
    if (index !== undefined) {
      const item = board.items[index];
      if (item.hidden) { change('showing', (now) => { delete now.items[index].hidden; }); return; }
      const { id } = item, at = () => board?.items.findIndex((one) => one.id === id) ?? -1; // the boxes may have moved meanwhile
      editor(element, item.text, (value) => { if (at() >= 0) changeByHand('changing a box', (now) => rewrite(now.items[at()], value)); }, () => { if (at() >= 0) say(remove(at()).message); }, board.kind === 'map' && (() => { if (at() >= 0) { say(actions.into({ what: board.items[at()].text }).message); $('board-idea').focus(); } }));
    } else if (side !== undefined) editor(element, board.sides[side], (value) => changeByHand('changing a heading', (now) => { now.sides[side] = value; }));
    else editor(element, board.title, (value) => changeByHand('changing the title', (now) => { now.title = value; now.titled = true; }));
  };
  $('board-add').onsubmit = (event) => { event.preventDefault(); const value = $('board-idea').value.trim(); if (value) say(add([value]).message); $('board-idea').value = ''; };
  $('board-kind').replaceChildren(...Object.entries(NAMES).map(([value, textContent]) => Object.assign(document.createElement('option'), { value, textContent })));
  const act = (name, options = {}) => async () => { const result = await actions[name](options); if (result.message) say(result.message); };
  $('board-kind').onchange = (event) => act('turn', { kind: event.target.value })();
  $('board-list').onchange = (event) => open(boards.find((one) => one.id === event.target.value));
  $('board-hide').onclick = act('hide');
  $('board-next').onclick = act('next');
  $('board-whole').onclick = act('whole');
  $('board-close').onclick = act('close');
  $('board-delete').onclick = act('delete');
  $('board-continue').onclick = act('continue');
  $('board-stop').onclick = act('stop');
  $('board-go').onclick = () => act(busy ? 'stop' : 'continue')();
  $('board-main').onclick = act('into', { what: null });
  $('board-full').onclick = () => act('size', { full: !board.full })();
  $('show-board').onclick = () => { if (board) return open(null); const last = mine().at(-1); if (last) open(last); else act('start', { kind: 'map', topic: '' })(); };
  new ResizeObserver(() => draw()).observe($('board-space'));

  return {
    take,
    get busy() { return busy; },
    /** Whether something on it waits to be shown. */
    get hides() { return Boolean(board) && board.items.some((item) => item.hidden); },
    /** Whether these words name a drawing to go on with. */
    goesOn: (text) => !busy && Boolean(readContinue(text)),
    /** Whether these words are for the board. */
    wants(text) {
      const talk = readBoardTalk(text, { open: Boolean(board), photos: hasPhoto(), only: Boolean(only), map: board?.kind === 'map' && busy !== 'explain', finished: justFinished(), busy: Boolean(busy), spoken: true, named, has: (words) => find(words) >= 0 || isTitle(words) || sideOf(words) >= 0 });
      return Boolean(talk) && (talk.do !== 'stop' || isStop(text)) && (talk.do !== 'continue' || Boolean(readContinue(text)) || /\bcontinue\b/i.test(text)); // "Got it" and "I'm not finished" are students' words too
    },
    get isOpen() { return Boolean(board); },
    /** "Undo" right after "show only habitat" is about that. */
    stepBack() { if (!only || only.after !== history.next) return false; actions.whole(); return true; },
    /** Another PDF was opened, or none. */
    leave() { waiting = null; setBusy(null); if (board) { board = null; $('board').hidden = true; $('show-board').setAttribute('aria-pressed', false); } },
  };
}

export { shorten, titleFrom };
