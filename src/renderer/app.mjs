import { answerNotes, choiceIn, drawn, FINE, findQuestion, questionsIn } from './answers.mjs';
import { aiIsOn, aiReady, askGist, askMeaning, askPairs, askWarmUp, askChoices, askQuestions, askSentences, onAi, restAi, warmAi } from './ai.mjs';
import { createBoard } from './board.mjs';
import { createReader, readAloudWish } from './reader.mjs';
import { createOwnVoice } from './own-voice.mjs';
import { createScreen } from './screen.mjs';
import { createTimer } from './timer.mjs';
import { createActivities, draggable } from './activities.mjs';
import { mix, splitActivities } from './activity-talk.mjs';
import { checkChoices, checkQuestions } from './questions.mjs';
import { drawIcons } from './icons.mjs';
import { createWordBreaker } from './word-break.mjs';
import { asQuestion, createWarmUp } from './warmup.mjs';
import { checkPairs, guessesFrom, readNamed } from './warmup-talk.mjs';
import { isBefore, printedQuestions, printedWords, wordInPassage } from './page-warmup.mjs';
import { picturesOn } from './page-pictures.mjs';
import { pictureFor } from './picture-for.mjs';
import { plainly } from './class-talk.mjs';
import { createPhotoCard } from './photo-card.mjs';
import { readIdea, sentenceIdeas } from './board-talk.mjs';
import { createHelp, example, wantsHelp } from './help.mjs';
import { createPrep, readPrepWish } from './prep.mjs';
import { createMistakes } from './mistakes.mjs';
import { createTesting } from './testing.mjs';
import { createClasses } from './classes.mjs';
import { keyOf as colourKey, meaningOfPart, MEANINGS } from './colour-key.mjs';
import { isHidden, readHideMarks } from './hide-marks.mjs';
import { COLORS, parseInstruction, readChoice, readNote, NOTE_IS, readPiece } from './command.mjs';
import { NUMBER, ORDINALS, toNumber } from './numbers.mjs';
import { createFollower, readFollowWish, wordsIn } from './follow.mjs';
import { planStrokes } from './hand.mjs';
import { History } from './history.mjs';
import { findGrammar, namesIn, wordForms } from './language.mjs';
import { Listener } from './listening.mjs';
import { sayPosition } from './positions.mjs';
import { exportRecords, INKS, noteSize, pagesOf } from './marks.mjs';
import { findBestReading, findPlace, findText, mostOfSentence, normalize, paragraphs, wholeSentence, withPunctuation } from './match.mjs';
import { MeaningFinder } from './meaning.mjs';
import { readVocabulary } from './vocabulary.mjs';
import { boxesFor, nameOfPage, pagesNamed, readText, textRightEdge } from './pdf-text.mjs';
import { countedParagraphs, linesOf, TASK, placesAt, neighbour, sectionsOf, titleOf, unitsOf } from './places.mjs';
import { openReader, pagesWithoutText, readScan } from './scans.mjs';
import { createTaskList } from './task-list.mjs';
import { addTools, placeAbove, placeFree, placeHeading, placeNote } from './tools.mjs';
import { nameSides } from './layout.mjs';
import { findParts, isExercise, isProse, nameSections, trimToWords } from './passage-parts.mjs';
import { essayParts, nameParts, placeLast } from './essay.mjs';
import { isStop } from './board-talk.mjs';
import { loadPdf, OPS, Viewer } from './viewer.mjs';
import { define, findSynonyms, grammar, keyWords, rareWords, SMALL_WORDS } from './words.mjs';

const $ = (id) => document.getElementById(id);
drawIcons();
const { desktop } = window;
const viewer = new Viewer($('viewer'), $('pages'));
const meanings = new MeaningFinder();

let current = null;  // the open PDF: {id, name, pdf, reading: Promise, read, known: Map, unread: Set of scanned pages}
let marks = [];
let choice = null;   // the other places the last mark could go
let asks = [];       // deletions waiting for a yes: {marks, question}
let found = null;    // what Find is showing: {places, index}
let tool = 'move';
const colors = { highlight: 'yellow', underline: 'red', pen: 'blue', note: 'blue' };
const palette = () => (tool === 'highlight' ? COLORS : INKS);

const history = new History(({ next, nextRedo }) => {
  $('undo').disabled = $('class-undo').disabled = !next;
  $('redo').disabled = !nextRedo;
  $('undo').title = next ? `Undo ${next.what}` : '';
  $('redo').title = nextRedo ? `Redo ${nextRedo.what}` : '';
});

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
const shorten = (text) => {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > 90 ? `${line.slice(0, 88).trim()}…` : line;
};

// ---------- Messages ----------

let classMessage;
function say(text) {
  $('class-message').textContent = text;
  $('class-bar').classList.toggle('new', Boolean(text));
  clearTimeout(classMessage);
  classMessage = setTimeout(() => $('class-bar').classList.remove('new'), 5000);
  $('class-another').hidden = true;
  $('message').textContent = text;
  $('result').classList.remove('warn');
  $('next').hidden = $('all').hidden = true;
}
function warn(text) { say(text); $('result').classList.add('warn'); }

// ---------- My PDFs ----------

let usualHint = 'Say it, or type it here'; // in the empty box, until something is heard
async function showHome() {
  keepCover();
  if (viewer.pages[viewer.pageInView() - 1]?.canvas?.width) store(); // the page where the lesson stopped
  listener.stop();
  current = null;
  board.leave();
  viewer.close();
  meanings.forget();
  leaveClassView();
  history.closePdf();
  follower.rest();
  marks = []; hidden = null; choice = null; asks = []; paragraph = unfinished = null; closeFind();
  showAsk();
  reader.stop();
  photos.stop(); activities.close();
  warmup.leave();
  showPdfControls(false);
  await (await classes).draw();
}

function showPdfControls(open) {
  for (const element of document.querySelectorAll('[data-needs-pdf]')) element.hidden = !open;
  $('home').hidden = !open;
  $('welcome').hidden = open;
  // Undo also brings back a class or a task, when no PDF is open.
  (open ? $('talk') : $('header-end').firstElementChild).after($('undo'), $('redo'));
  $('more').hidePopover();
  if (!open) { $('heard').hidden = $('lookup').hidden = true; $('word').hidden = $('marks').hidden = $('prep').hidden = $('help').hidden = $('activities').hidden = true; $('panel').hidden = $('tasks').hidden && $('tests').hidden; $('file-name').textContent = ''; }
}

const classes = createClasses({
  openPdf: (id) => openSaved(id),
  async warmUp(id) { await openSaved(id); if (current?.id === id) $('start-warmup').click(); },
  remember: (change) => history.add(change),
});

/** Adds PDFs to the class that is open. One PDF is shown straight away; several are only added. */
async function addPdfs(files) {
  const several = files.length > 1;
  for (const { name, read } of files) await addPdf({ name, bytes: await read(), show: !several });
  if (several) current ? say(`Added ${files.length} PDFs. They are under My PDFs.`) : (await classes).draw();
}

async function addPdf({ name, bytes, show = true }) {
  let pdf;
  try { pdf = await loadPdf(bytes.slice(0)); } catch (error) { // reading a PDF uses its bytes up
    return showProblem(error?.name === 'PasswordException' ? `${name} needs a password, and I can't open those yet.` : `I couldn't open ${name}. It may be damaged, or not a PDF.`);
  }
  const added = await desktop.library.add({ name, bytes: new Uint8Array(bytes), classId: (await classes).shown });
  if (show) return openPdf(added, pdf);
  pdf.loadingTask.destroy();
}

function showProblem(text) {
  if (current) return warn(text);
  $('problem').textContent = text;
  $('problem').hidden = false;
}

async function openSaved(id) {
  let saved;
  try { saved = await desktop.library.open(id); } catch (error) {
    console.error(error);
    showProblem("I couldn't open that PDF now. Another program may be using it. Please try again in a moment.");
    return false;
  }
  await openPdf(saved);
  return true;
}

async function openPdf({ id, name, bytes, classId, marks: saved = [], page = 1 }, loaded) {
  let pdf = loaded;
  try { pdf ??= await loadPdf(bytes); } catch { return showProblem(`I couldn't open ${name}. It may be damaged.`); }
  $('problem').hidden = true;
  const doc = { id, name, classId, pdf, known: new Map(), unread: new Set() };
  current = doc;
  lastUsed = Date.now();
  resting = warm = false;
  trail = [];
  jumped = false;
  marked = waitingNote = lastQuestion = null;
  talked = [];
  board.leave();
  reader.forget();
  follower.rest();
  meanings.forget();
  history.closePdf();
  marks = saved; hidden = null; choice = null; asks = []; paragraph = unfinished = null; closeFind();
  showAsk();
  showPdfControls(true);
  $('lookup').hidden = $('word').hidden = $('marks').hidden = $('prep').hidden = $('help').hidden = $('activities').hidden = true;
  const turn = Number(localStorage.getItem('example') ?? 0);
  localStorage.setItem('example', String(turn + 1));
  $('command').value = '';
  $('command').classList.remove('heard');
  $('command').placeholder = usualHint = `Say it, or type it here: ${example(turn)}`;
  prep.leave();
  photos.stop(); activities.close();
  warmup.leave();
  learnt.clear();
  askedWord = null;
  if (listener.state === 'off') { $('heard').hidden = true; $('heard-list').replaceChildren(); }
  $('panel').hidden = $('tasks').hidden && $('tests').hidden && $('heard').hidden;
  $('file-name').textContent = name;
  document.title = `${name} - Class Assistant`;
  chooseTool('move');
  say('Reading the text…');
  doc.reading = readDocument(doc);
  doc.reading.catch(() => {});
  if (!(await viewer.show(pdf)) || current !== doc) return;
  refresh();
  if (page > 1) viewer.goTo(page, false);
  showPageNumber();
  $('command').focus();
  try {
    await doc.reading;
    if (current !== doc) return;
    showPageNumber();
    startListening();
    prepare(doc);
  } catch (error) {
    console.error(error);
    if (current === doc) warn("I can show this PDF, but I couldn't read its text.");
  }
}

/** The slower part of opening a PDF. The lesson doesn't wait for it. */
async function prepare(doc) {
  try {
    if (doc.unread.size) await readScans(doc);
    if (current !== doc) return;
    if (/^Reading /.test($('message').textContent)) doc.read.normalized.codes.length ? say('Ready. Type an instruction, or press the microphone.') : warn(SCAN);
    keepVocabulary(doc);
    if (!resting) { warmUp(); warmAi(); }
    const saved = doc.id && { read: () => desktop.meanings.read(doc.id), write: (kept) => desktop.meanings.write({ id: doc.id, ...kept }) };
    preparedAt = viewer.pageInView();
    await meanings.prepare(doc.read, () => (current === doc ? viewer.pageInView() : 1), saved);
    doc.prepared = true;
    if (current === doc) keepCover();
  } catch (error) {
    console.error(error);
    if (current === doc) warn("I can show this PDF, but I couldn't read its text.");
  }
}

/** Loads the word tools ahead of time, so that the first instruction in class isn't slower than the rest. */
let warm = false;
function warmUp() {
  if (warm) return;
  warm = true;
  Promise.all([grammar(), desktop.words.look(['word']), meanings.warm()]).catch((error) => console.error(error));
}

// ---------- Resting while nobody uses the app ----------

const QUIET = (Number(localStorage.getItem('quiet-minutes')) || 10) * 60000, AT_HOME = Math.min(60000, QUIET); // the tests wait less
let fetchingSpeech = false;
let lastUsed = Date.now(), resting = false, listenedAt = 0;
/** Somebody is using the app: a key, the mouse, or a voice. What was put away comes back before it is needed. */
function used() {
  lastUsed = Date.now();
  if (!resting || !current) return;
  resting = false;
  warmAi();
  warm = false;
  warmUp();
}
for (const event of ['pointerdown', 'pointermove', 'wheel', 'keydown']) addEventListener(event, used, { passive: true, capture: true });
function restIfQuiet() {
  const idle = Date.now() - lastUsed;
  if (listener.state === 'off' && listenedAt && Date.now() - listenedAt > (current ? QUIET / 2 : AT_HOME) && !fetchingSpeech) { listenedAt = 0; desktop.speech.rest(); }
  if (idle < (current ? QUIET : AT_HOME)) return;
  resting = true;
  restAi();
  meanings.rest();
}
setInterval(restIfQuiet, Math.min(20000, QUIET / 3));

const SCAN = "I couldn't read any words in this PDF. It may be handwritten or blurry. You can still mark it by hand.";
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function readDocument(doc) {
  const read = await readText(doc.pdf, doc.known);
  doc.read = { ...read, normalized: normalize(read.text) };
  if (!doc.looked) {
    doc.looked = true;
    for (const page of pagesWithoutText(read)) doc.unread.add(page);
    const kept = doc.unread.size ? await desktop.scans.read(doc.id) : [];
    if (kept.length) {
      for (const [page, items] of kept) { doc.known.set(page, { items }); doc.unread.delete(page); }
      return readDocument(doc);
    }
  }
  return doc.read;
}

/** Reads pages that are pictures, starting with the one being looked at. */
async function readScans(doc) {
  const total = doc.unread.size;
  const kept = [...doc.known].filter(([, { styles }]) => !styles).map(([page, { items }]) => [page, items]);
  let reader;
  try {
    reader = await openReader();
    while (doc.unread.size && current === doc) {
      const text = $('message').textContent;
      if (/^(Reading|Ready)/.test(text)) say(`Reading scanned page ${total - doc.unread.size + 1} of ${total}…`);
      const here = viewer.pageInView();
      const page = [...doc.unread].reduce((a, b) => (Math.abs(b - here) < Math.abs(a - here) ? b : a));
      const items = await readScan(reader, viewer.pages[page - 1].proxy);
      if (current !== doc) break;
      doc.known.set(page, { items });
      kept.push([page, items]);
      await readDocument(doc);
      doc.unread.delete(page);
      await desktop.scans.write({ id: doc.id, scans: kept });
    }
  } catch (error) {
    console.error(error);
    doc.unread.clear();
    if (current === doc) warn("I couldn't read the scanned pages. You can still mark them by hand.");
  } finally { reader?.terminate(); }
}

function showPageNumber() {
  if (!viewer.pages.length) return;
  $('side-by-side').disabled = viewer.pages.length < 2;
  const shown = viewer.side ?? [viewer.pageInView()];
  $('page-back').disabled = shown.includes(1);
  $('page-next').disabled = shown.includes(viewer.pages.length);
  const page = viewer.pageInView(), count = viewer.pages.length;
  const name = current?.read ? nameOfPage(current.read, page) : String(page);
  showKey();
  $('page-number').textContent = name === String(page) ? `Page ${page} of ${count}` : `Page ${name} (${page} of ${count})`;
}

/** The last instruction stays in the box, as a hint, until the next one. What is being typed is left alone. */
function showSaid(text) {
  $('command').classList.add('heard');
  $('command').placeholder = `“${text}”`;
}

/** A small picture of the page where the lesson stopped, for the start screen. It stays on this computer. */
function keepCover() {
  const page = viewer.pageInView(), canvas = viewer.pages[page - 1]?.canvas;
  if (!current?.id || !canvas?.width) return;
  const small = Object.assign(document.createElement('canvas'), { width: 400, height: Math.round(400 * canvas.height / canvas.width) }), ink = small.getContext('2d');
  ink.fillStyle = '#ffffff';
  ink.fillRect(0, 0, small.width, small.height);
  ink.drawImage(canvas, 0, 0, small.width, small.height);
  try { localStorage.setItem(`cover ${current.id}`, JSON.stringify({ page, of: viewer.pages.length, image: small.toDataURL('image/jpeg', 0.75) })); } catch { /* full: the card has a plain page instead */ }
}

// ---------- Changing marks ----------

let strokes = new Map(); // when the newest marks are drawn, as if with a pen
let hidden = null; // the kind of marks out of sight for now, or 'all'

/** Plans the drawing of the marks that are not on the pages yet. It is what the user asked for, so it doesn't follow Windows' switch for animations. */
function planNew(next) {
  const now = performance.now(), known = new Set(marks.map((mark) => mark.id)), fresh = next.filter((mark) => !known.has(mark.id));
  if (!fresh.length) return;
  const going = [...strokes].filter(([, own]) => own.some((stroke) => stroke && stroke.at + stroke.lasts > now));
  // The page with the first of them is about to be shown. Marks further away are simply there.
  const plan = planStrokes(fresh, new Set([pagesOf(fresh[0])[0], ...viewer.pagesShown()]), now);
  strokes = new Map([...going, ...plan]);
  hidden = null; // something new is there to be seen
  const doc = current;
  // Once the instruction has shown the place: a little closer, and only then the pen comes down.
  queueMicrotask(() => {
    if (doc !== current || !viewer.pages.length) return;
    const own = [...plan.values()].flat().filter(Boolean), page = pagesOf(fresh[0])[0];
    const part = extentOf(fresh, page), printed = printedOn(page);
    const wait = viewer.approach(page, { ...part, left: Math.min(part.left, printed.left), right: Math.max(part.right, printed.right) }, Math.max(0, ...own.map(({ at, lasts }) => at + lasts - now)));
    if (!wait) return;
    for (const stroke of own) stroke.at += wait;
    refresh();
  });
}

/** How wide the printed words of a page are. A page that isn't read yet counts as a whole. */
function printedOn(number) {
  const { viewport } = viewer.pages[number - 1], range = current.read?.pages[number - 1];
  const xs = range && range.end > range.start ? boxesFor(current.read, range).flatMap(({ page, corners }) => (page === number ? corners.map((corner) => viewport.convertToViewportPoint(...corner)[0]) : [])) : [];
  return xs.length ? { left: Math.min(...xs), right: Math.max(...xs) } : { left: 0, right: viewport.width };
}

/** The part of a page that some marks cover, in the page as it is shown. */
function extentOf(list, number) {
  const { viewport } = viewer.pages[number - 1], xs = [], ys = [];
  const add = ([x, y]) => { xs.push(x); ys.push(y); };
  for (const mark of list) {
    if (mark.type === 'note') { if (mark.page === number) { const { width, height } = noteSize(mark); add([mark.x, mark.y]); add([mark.x + width, mark.y + height]); } } else for (const point of mark.boxes ? mark.boxes.filter(({ page }) => page === number).flatMap(({ corners }) => corners) : mark.page === number ? mark.points : []) add(viewport.convertToViewportPoint(...point));
  }
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

/** Hides marks, or shows them again. @returns what to tell */
function hideMarks(kind) {
  const list = kind && marks.filter((mark) => isHidden(mark, kind));
  if (kind && !list.length) return { done: false, message: 'There are no such marks to hide.' };
  hidden = kind;
  strokes = new Map();
  refresh();
  if (!kind) viewer.fadeIn();
  return { done: true, message: kind ? 'Hidden. Say “show the marks” to bring them back.' : 'Showing the marks.' };
}

/** Every change to the marks goes through here, so that it can be undone. What the user drew by hand is not drawn once more. */
function change(next, message, what = 'the last mark', byHand = false) {
  const doc = current, before = marks;
  if (!byHand) planNew(next);
  const put = (list) => { if (current === doc) { marks = list; choice = null; refresh(); store(); } };
  const made = { what, pdf: doc.id, before, after: next, undo: () => put(before), redo: () => put(made.after) };
  put(next);
  history.add(made);
  if (message) say(message);
  return made;
}

function refresh(shown = marks) {
  const going = new Set(asks.flatMap((ask) => ask.marks ?? []));
  const finding = found ? found.places.map((place, i) => ({ type: 'highlight', color: '#ff9632', found: i === found.index ? 'now' : 'yes', boxes: found.boxes[i] })) : [];
  viewer.showMarks([...shown.filter((mark) => !isHidden(mark, hidden)).map((mark) => (going.has(mark) ? { ...mark, asking: true } : mark)), ...finding], strokes);
  if (!$('marks').hidden) listMarks();
  showKey();
}

/** What the colours on the screen mean. */
function showKey() {
  const pages = current && viewer.pages.length ? viewer.pagesShown() : [];
  const entries = colourKey(marks.filter((mark) => mark.meaning && !isHidden(mark, hidden) && pagesOf(mark).some((page) => pages.includes(page))));
  const said = JSON.stringify(entries);
  if (said === $('key').dataset.shown) return;
  $('key').dataset.shown = said;
  $('key').hidden = !entries.length;
  document.body.classList.toggle('with-key', entries.length > 0);
  $('key').replaceChildren(...entries.map(({ label, color, style }) => { const one = Object.assign(document.createElement('span'), { className: style, textContent: label }); one.style.setProperty('--mark', color); return one; }));
}

function store() {
  if (current) desktop.library.save({ id: current.id, marks, page: viewer.pageInView() }).catch(() => warn("I couldn't keep that change. The disk may be full."));
}

function undo() {
  if (board.stepBack()) { say('Showing everything.'); return { what: 'showing one part' }; }
  hidden = null;
  const undone = history.undo();
  if (undone) say(`Undid ${undone.what}.`);
  return undone;
}
function redo() {
  hidden = null;
  const redone = history.redo();
  if (redone) say(`Did ${redone.what} again.`);
  return redone;
}
const newId = () => crypto.randomUUID();

/** Thrown when the PDF was closed, or more of it was read, while an instruction was being carried out: its places are out of date. */
const MOVED = new Error('The PDF changed');
const still = (read) => { if (read !== current?.read) throw MOVED; };
/** Waits for something, and makes sure that the places found before are still right. */
const holding = async (read, work) => { const result = await work; still(read); return result; };

// ---------- Carrying out an instruction ----------

/** The marks that highlight, underline or circle a place. */
function marksFor(style, place, color, meaning) {
  const { read } = current;
  const boxes = boxesFor(read, place);
  const words = { start: place.start, end: place.end, text: read.text.slice(place.start, place.end), ...(meaning && style !== 'strike' && { meaning }) };
  if (style === 'strike') return [{ id: newId(), type: 'underline', strike: true, color, ...words, boxes }];
  if (style !== 'circle') return [{ id: newId(), type: style, color, ...words, boxes }];
  return boxes.map(({ page, corners: [tl, tr, bl] }) => {
    const across = [(tr[0] - tl[0]) / 2, (tr[1] - tl[1]) / 2], down = [(bl[0] - tl[0]) / 2, (bl[1] - tl[1]) / 2];
    const middle = [tl[0] + across[0] + down[0], tl[1] + across[1] + down[1]];
    const tall = Math.hypot(...down), wide = Math.hypot(...across) || 1;
    // As a hand does it: from the top round to the left, and a little past the start.
    const points = Array.from({ length: 53 }, (_, i) => {
      const angle = -1.2 - (i / 48) * 2 * Math.PI, wider = (i - 15) * 0.012;
      const [x, y] = [Math.cos(angle) * (1 + (tall * (0.55 + wider * 0.6)) / wide), Math.sin(angle) * (1.25 + wider * 0.25)];
      return [0, 1].map((k) => Math.round((middle[k] + across[k] * x + down[k] * y) * 100) / 100);
    });
    return { id: newId(), type: 'pen', shape: 'circle', color, page, points, ...words };
  });
}
const DONE = { highlight: 'Highlighted', underline: 'Underlined', circle: 'Circled', strike: 'Crossed out' };
/** The colour that was named, or that this meaning always has, or the usual one. */
const colorFor = (style, name, meaning) => (style === 'highlight' ? COLORS : INKS)[name ?? (style === 'strike' ? null : MEANINGS[meaning]?.color) ?? colors[style] ?? 'red'];

/** The text a mark is on now. Positions move when scanned pages are read, so the words are checked. */
function rangeOf(mark) {
  const { read } = current;
  if (!mark?.text) return null;
  if (read.text.slice(mark.start, mark.end) === mark.text) return { start: mark.start, end: mark.end };
  const page = read.pages[pagesOf(mark)[0] - 1];
  return findText(read.normalized, mark.text, (hit) => hit.start >= page.start && hit.start < page.end, 0)?.ranges[0] ?? null;
}
/** The last words marked on a page that is on the screen. */
const lastMarked = () => { const shown = viewer.pagesShown(); return marks.findLast((mark) => mark.text && mark.type !== 'note' && pagesOf(mark).some((page) => shown.includes(page))); };

/** The sentences of the passage that answer a printed question, the best one first. */
async function answersTo(read, number) {
  const far = (page) => Math.abs(page - viewer.pageInView());
  const question = findQuestion(read, { number }).filter(({ page }) => far(page) <= 2).sort((a, b) => far(a.page) - far(b.page) || b.page - a.page)[0];
  if (!question) return { message: `I couldn't find question ${number} near this page.` };
  const { words, choices } = questionWords(read, question);
  if (words.split(' ').length < 3) return { message: `I can't read question ${number}.` };
  const blocks = passageFor(read, question.page);
  if (!blocks.length) return { message: `I couldn't find a passage for question ${number}.` };
  const places = await think(read, blocks, { said: askedFor(words, choices), like: words });
  return places.length ? { places } : { message: `I couldn't find the answer to question ${number}.` };
}

/** Where to look, without marking: a place, the answer to a question, or words. */
async function pointed(read, command) {
  if (command.number) { const { places, message } = await answersTo(read, command.number); return places ? { places: places.slice(0, 1), sure: true } : { message }; }
  if (!command.place && !command.readings?.length) return { asks: true, message: 'Tell me a paragraph, a sentence or some words to show.' };
  const located = command.place ? await locatePlace(read, command.place) : await locate(read, { ...command, about: null });
  return located.places && command.words ? { ...located, places: located.places.map((place) => trimToWords(read.text, place, command.words)) } : located;
}

/** What each instruction does. Each returns {done?, message, ignore?}. */
const actions = {
  async mark(command) {
    const { read, unread } = current;
    if (command.incomplete) return { message: 'Tell me which words to mark.' };
    if (!read.normalized.codes.length) return { message: unread.size ? "I'm still reading these scanned pages. Try again in a moment." : SCAN };
    const located = await holding(read, command.within ? locateWithin(read, command) : command.place ? locatePlace(read, command.place) : locate(read, command));
    if (command.attend && !(located.sure && located.exact)) return { ignore: true, message: '' };
    if (command.loose && !(located.sure || located.idea || command.about?.named)) return { ignore: command.spoken, message: located.message };
    if (!located.places) return { message: `${located.message}${unread.size ? ` I still have ${plural(unread.size, 'scanned page')} to read.` : ''}` };
    if (command.words) located.places = located.places.map((place) => trimToWords(read.text, place, command.words));
    const { places, options, sure } = located;
    const { style } = command, word = DONE[style];
    const meaning = located.idea || options.gist || command.main ? 'main' : null, color = colorFor(style, options.color ?? command.color, meaning);
    const all = places.map((place) => ({ box: boxesFor(read, place)[0], page: nameOfPage(read, pageOf(read, place)), marks: marksFor(style, place, color, meaning) }));
    const isMarked = (option) => option.marks.every((mark) => mark.boxes && marks.some((m) => m.boxes && m.type === mark.type && !m.strike === !mark.strike && m.color === mark.color && mark.boxes.every((box) => m.boxes.some((other) => covers(other, box)))));
    const chosen = options.all || (command.everywhere && sure) ? (sure ? all : all.filter((_, i) => i === 0 || places[i].score >= 0.45)) : [all[sure ? places.indexOf(nearest(read, places)) : 0]];
    const fresh = chosen.filter((option) => !isMarked(option));
    const { page, box } = chosen[0];
    viewer.reveal(box);
    if (!fresh.length) return { done: true, message: `That is already ${word.toLowerCase()} on page ${page}.` };
    const before = marks;
    const made = change([...marks, ...fresh.flatMap((option) => option.marks)], '', { highlight: 'the highlight', underline: 'the underline', circle: 'the circle', strike: 'the crossing out' }[style]);
    const text = chosen[0].marks[0].text;
    let message = `${word} on page ${page}.`;
    if (located.counted) message = `${word} ${located.counted} on page ${page}.`;
    else if (chosen.length > 1) message = `${word} ${plural(chosen.length, 'place')}.`;
    else if (located.idea) message = `${word} the main idea on page ${page}.`;
    else if (!sure || located.closest) message = `${word} the closest match on page ${page}: “${shorten(text)}”`;
    else if (all.length > 1) message = `${word} on page ${page}. Those words appear ${all.length} times.`;
    if (located.unread && command.everywhere) message += ` I only had time to check ${plural(read.pages.length - located.unread, 'page')}.`;
    if (chosen.length === 1 && all.length > 1) choice = { time: Date.now(), options: all.slice(0, sure ? undefined : 5), index: all.indexOf(chosen[0]), before, made, word, all: sure };
    return { done: true, message };
  },

  /** Shows a place without marking it: "look at paragraph two". */
  async show(command) {
    const { read } = current;
    const located = await holding(read, pointed(read, command));
    if (!located.places || !located.sure) return { ignore: command.spoken, message: located.message ?? '' };
    const place = nearest(read, located.places);
    const boxes = boxesFor(read, place);
    viewer.reveal(boxes[0]);
    pointAt(located.counted ? located.places.map((one) => boxesFor(read, one)) : [boxes]);
    return { done: true, message: `Here, on page ${nameOfPage(read, pageOf(read, place))}.` };
  },
  /** Dims everything but a place, until the page is turned: "focus on paragraph two". */
  async spotlight(command) {
    const { read } = current;
    if (command.spoken && command.focus && !command.place && !command.number) return { ignore: true, message: '' }; // "Let's focus on reading"
    const located = await holding(read, pointed(read, command));
    if (!located.places || !located.sure) return { ignore: command.spoken && !command.place && !located.asks, message: located.message ?? '' };
    const places = located.counted ? located.places : [nearest(read, located.places)];
    const boxes = places.flatMap((place) => boxesFor(read, place));
    viewer.reveal(boxes[0]);
    viewer.light(boxes);
    const asked = command.place?.question?.number ?? command.number;
    if (asked) lastQuestion = { number: asked, page: boxes[0].page, time: Date.now() };
    return { done: true, message: 'The rest of the page is dim. Say “show the whole page” to end it.' };
  },
  async unfocus() { return viewer.light(null) ? { done: true, message: 'Showing the whole page.' } : { ignore: true, message: '' }; },
  async ignore() { return { ignore: true, message: '' }; },
  async zoom({ closer }) { viewer.zoom(closer ? 1.25 : 1 / 1.25); return { done: true, message: closer ? 'Zoomed in.' : 'Zoomed out.' }; },
  async scroll({ down }) { viewer.scroller.scrollBy({ top: viewer.scroller.clientHeight * (down ? 0.7 : -0.7), behavior: 'smooth' }); return { done: true, message: down ? 'Scrolled down.' : 'Scrolled up.' }; },

  /** Marks every verb, say, or the words that mean something. */
  async markWords({ style, grammar: rule, synonymOf, every, scope, color, within, pick, everywhere }) {
    const meaning = rule?.transitions || rule?.name === 'linking words' ? 'links' : null;
    const { read } = current;
    const inside = within && await holding(read, locatePlace(read, within));
    if (inside?.message) return inside;
    const range = inside ? inside.places[0] : scopeRange(read, scope);
    if (!range) return { message: `I couldn't find that ${scope.kind ?? 'page'}.` };
    const ranges = scope.list ? scope.list.map((index) => scopeRange(read, { ...scope, index })).filter(Boolean) : everywhere ? read.pages : rule?.names && !inside && !scope.kind ? countedParagraphs(read.text, range) : [range];
    let places, name;
    if (synonymOf) {
      places = await holding(read, findSynonyms(read.text, range, synonymOf, meanings));
      name = `word that means “${synonymOf}”`;
      if (!places.length) return { message: `I couldn't find a ${name} there.` };
      if (!every) {
        const options = places.slice(0, 5).map((place) => ({ box: boxesFor(read, place)[0], page: nameOfPage(read, pageOf(read, place)), marks: marksFor(style, place, colorFor(style, color)) }));
        const before = marks;
        const made = change([...marks, ...options[0].marks], '', 'the last mark');
        viewer.reveal(options[0].box);
        if (options.length > 1) choice = { time: Date.now(), options, index: 0, before, made, word: DONE[style] };
        return { done: true, message: `${DONE[style]} “${options[0].marks[0].text}” for “${synonymOf}”.` };
      }
      places = places.filter((place) => place.sure || place.score >= 0.6).concat(places.slice(0, 1)).filter((place, i, all) => all.indexOf(place) === i);
    } else {
      places = (await holding(read, Promise.all(ranges.map((one) => (rule.names ? grammar().then((nlp) => namesIn(nlp, read.text, [one], ranges)) : rule.rare ? rareWords(read.text, one) : rule.key ? (preparedWords(read, one).length ? preparedWords(read, one) : keyWords(read.text, one, meanings)) : grammar().then((nlp) => findGrammar(nlp, read.text, one, rule))))))).flat();
      name = rule.name;
      if (!places.length) return { message: `I found no ${name} there.` };
      if (pick) {
        // "The first transition word" is one in the passage, not one in the task above it.
        const passage = scope.kind || inside ? [] : countedParagraphs(read.text, range).filter((part) => !TASK.test(read.text.slice(part.start, part.end)));
        const told = places.filter((place) => passage.some((part) => place.start >= part.start && place.end <= part.end));
        const all = told.length ? told : places, last = pick.next && rangeOf(lastMarked());
        const from = pick.next ? (last ? all.findIndex((place) => place.start >= last.end) : 0) : pick.index < 0 ? Math.max(0, all.length - pick.count) : pick.index;
        places = from < 0 ? [] : all.slice(from, from + pick.count);
        if (!places.length) return { message: pick.next ? `There are no more ${name} on this page.` : `There ${all.length === 1 ? 'is' : 'are'} only ${all.length} ${all.length === 1 ? name.replace(/s$/, '') : name} there.` };
        change([...marks, ...places.flatMap((place) => marksFor(style, place, colorFor(style, color, meaning), meaning))], '', places.length > 1 ? `the ${name}` : 'that word');
        viewer.reveal(boxesFor(read, places[0])[0]);
        return { done: true, message: `${DONE[style]} ${places.map(({ start, end }) => `“${read.text.slice(start, end).replace(/\s+/g, ' ')}”`).join(' and ')} on page ${nameOfPage(read, pageOf(read, places[0]))}.` };
      }
    }
    change([...marks, ...places.flatMap((place) => marksFor(style, place, colorFor(style, color, meaning), meaning))], '', synonymOf ? 'those words' : `the ${name}`);
    viewer.reveal(boxesFor(read, places[0])[0]);
    return { done: true, message: synonymOf ? `${DONE[style]} ${plural(places.length, 'word')} for “${synonymOf}”.` : `${DONE[style]} ${places.length} ${name} ${everywhere ? 'in the whole book' : `on page ${nameOfPage(read, pageOf(read, range))}`}.` };
  },

  /** The examples, the reasons, the characters, what Joon said. */
  async markParts({ style, parts, color, readings, about, spoken, everywhere, bare }) {
    const { read } = current, nlp = await holding(read, grammar());
    const made = [], names = [], used = new Set();
    let first = null, thought = false;
    /** The words themselves may be on the page: "highlight the problem". */
    const literally = (message) => { const exact = (readings ?? []).filter(({ partial, skipped }) => !partial && !skipped); return exact.length && locateWords(read, { readings: exact, everywhere }).exact ? actions.mark({ action: 'mark', style, readings: exact, spoken, everywhere, color }) : { message }; };
    if (bare) { const word = await literally(); if (word.done) return word; } // "highlight people", with that word on the page
    for (const [i, part] of parts.entries()) {
      const range = scopeRange(read, part.scope);
      if (!range) return { message: `I couldn't find that ${part.scope.kind ?? 'page'}.` };
      const passage = (stretch) => countedParagraphs(read.text, stretch).filter(({ start, end }) => isPassage(read.text.slice(start, end)));
      const blocks = part.scope.kind ? [range] : everywhere ? read.pages.flatMap(passage) : passage(range);
      let guessed = false, { places, names: [name, several] } = findParts(nlp, read.text, blocks, part, passage(read.pages[pageOf(read, range) - 1]));
      if (part.kind === 'quotes' && !places.length && !(part.who && about && !/^(?:what\s+)?\p{Lu}/u.test(part.who))) return literally(`I couldn't find ${part.who ? part.said : 'anything that somebody says'} on this page.`);
      if (part.kind === 'feelings' && places.length < 2 && aiIsOn()) places = [];
      if (!places.length && part.kind === 'quotes') break; // "what scientists say": looked for by its meaning
      if (!places.length && !part.pick && part.kind !== 'words') {
        if (part.kind === 'thought' && !aiIsOn() && part.thought !== 'lesson') return literally(`Only the AI model on this computer can find ${part.said.replace(/^(?!the )/, 'the ')}. Say the words to mark, or get the model under “What I heard”.`);
        const ideas = await holding(read, think(read, blocks, { said: part.like ? `${part.said}: ${part.like}` : part.said, like: part.like ?? part.said }));
        // Likeness of meaning can't tell the setting: nothing is better than a wrong sentence.
        if (part.kind === 'thought' && part.thought !== 'lesson' && !ideas[0]?.told) return literally(`I couldn't find ${part.said.replace(/^(?!the )/, 'the ')} just now. Say it once more, or say the words to mark.`);
        places = ideas.slice(0, part.one ? 1 : 3).sort((a, b) => a.start - b.start);
        guessed = thought = places.length > 0;
      }
      if (part.pick && !places.length) return { message: `I couldn't find that ${name} on this page.` };
      if (!places.length) continue;
      first ??= places[0];
      names.push(guessed ? `the closest match for “${part.said}”` : places.length === 1 && part.one ? `the ${part.said}` : several && places.length > 1 ? `${places.length} ${several}` : plural(places.length, name));
      // Two parts in one sentence never look the same.
      const meaning = meaningOfPart(part), other = i && !MEANINGS[meaning] ? (style === 'highlight' ? ['green', 'pink'] : ['blue', 'green']).find((name) => !used.has(colorFor(style, name))) : undefined;
      const dye = colorFor(style, color ?? other, meaning);
      used.add(dye);
      made.push(...places.flatMap((place) => marksFor(style, place, dye, meaning)));
    }
    if (!made.length) return parts.some(({ kind }) => kind === 'words' || kind === 'quotes') && !readings?.length ? { message: 'I found none on this page.' } : actions.mark({ action: 'mark', style, readings, about: about ?? undefined, spoken, everywhere, color });
    still(read);
    change([...marks, ...made], '', made.length > 1 ? 'those marks' : 'that mark');
    viewer.reveal(boxesFor(read, first)[0]);
    const text = names.length === 1 && made.length === 1 ? `: “${shorten(read.text.slice(first.start, first.end).replace(/\s+/g, ' '))}”` : '.';
    return { done: true, message: `${DONE[style]} ${names.join(' and ')} on page ${nameOfPage(read, pageOf(read, first))}${text}${thought && text === '.' ? ' Say “undo” if that is not right.' : ''}` };
  },

  /** "The answer to question three": the sentence of the passage that gives it. The question may be on the next page. */
  async markAnswer({ style, number, color }) {
    const { read } = current, { places, message } = await holding(read, answersTo(read, number));
    if (!places) return { message };
    const page = nameOfPage(read, pageOf(read, places[0]));
    const options = places.slice(0, 3).map((place) => ({ box: boxesFor(read, place)[0], page, marks: marksFor(style, place, colorFor(style, color)) }));
    const before = marks, made = change([...marks, ...options[0].marks], '', 'the answer');
    viewer.reveal(options[0].box);
    if (options.length > 1) choice = { time: Date.now(), options, index: 0, before, made, word: DONE[style] };
    return { done: true, message: `${DONE[style]} the closest match for question ${number} on page ${page}: “${shorten(options[0].marks[0].text.replace(/\s+/g, ' '))}”` };
  },

  /** "Underline it instead": the last marks stay where they are, and look different. */
  async restyle({ style, color, spoken }) {
    const last = marks.at(-1);
    if (!last?.text || last.type === 'note') return { ignore: spoken, message: 'There is no mark to change yet.' };
    const recent = history.next?.after === marks ? marks.filter((mark) => !history.next.before.includes(mark) && mark.text && mark.type !== 'note') : [];
    const group = (recent.length ? recent : [last]).filter(rangeOf), ranges = group.map(rangeOf), shown = viewer.pagesShown();
    if (!ranges.length) return { message: 'I lost the place of that mark.' };
    if (!group.some((mark) => pagesOf(mark).some((page) => shown.includes(page)))) return { message: 'The last mark is on another page.' };
    const named = color ?? Object.keys(COLORS).find((name) => name !== 'yellow' && [COLORS[name], INKS[name]].includes(group[0].color) && group[0].color !== colorFor(group[0].type));
    const { meaning } = group[0];
    const places = ranges.filter((range, i) => ranges.findIndex(({ start, end }) => start === range.start && end === range.end) === i);
    change([...marks.filter((mark) => !group.includes(mark)), ...places.flatMap((place) => marksFor(style, place, colorFor(style, named, meaning), meaning))], '', 'the change');
    return { done: true, message: `${DONE[style]} it instead.` };
  },

  /** Writes 1, 2, 3 in the margin beside the paragraphs, so that students find them. */
  async number({ lines: byLine }) {
    const { read } = current, page = viewer.pageInView(), shown = viewer.pages[page - 1];
    if (byLine) return numberLines(read, page, shown);
    const blocks = countedParagraphs(read.text, read.pages[page - 1]).map((block, i) => ({ ...block, count: i + 1 })).filter(({ start, end }) => !isExercise(read.text.slice(start, end))); // the same numbers as "paragraph two" has
    const by = (i) => `number:${page}:${i}`;
    if (blocks.length < 2) return { message: 'I need a page with a few paragraphs for that.' };
    if (marks.some((mark) => mark.by === by(0))) return { done: true, message: 'The paragraphs already have numbers.' };
    const edgeOf = leftEdges(read, page, shown);
    const made = blocks.map((block, i) => {
      const [box] = boxesFor(read, block), size = 13;
      const points = box.corners.map((corner) => shown.viewport.convertToViewportPoint(...corner)), left = edgeOf(block);
      const top = Math.min(...points.map(([, y]) => y)), text = String(block.count);
      return { id: newId(), type: 'note', page, x: Math.max(2, left - (marks.some((mark) => mark.by === `line:${page}:0`) ? 26 : 10) - size * 0.62 * text.length), y: top - 1, size, text, lines: [text], color: INKS[colors.note], by: by(i) };
    });
    change([...marks, ...made], '', 'the paragraph numbers');
    return { done: true, message: `Numbered ${plural(blocks.length, 'paragraph')}.` };
  },

  /** Writes the main idea beside one paragraph, or beside each of them, in the AI model's own easy words. */
  async gist({ all, list, anchor, page: named, bare }) {
    const doc = current, { read } = doc, page = named ? pagesNamed(read, named)[0] : viewer.pageInView();
    if (!aiIsOn()) return { message: 'Only the AI model on this computer can write a main idea. “Highlight the main ideas” works without it.' };
    if (!page || !read.pages[page - 1]) return { message: `I couldn't find page ${named}.` };
    const textOf = ({ start, end }) => read.text.slice(start, end).replace(/\s+/g, ' ');
    const counted = countedParagraphs(read.text, read.pages[page - 1]).map((range, i) => ({ ...range, number: i + 1 }));
    let wanted;
    const about = bare && talkedAbout?.page === page && Date.now() - talkedAbout.time < 180000 && counted[talkedAbout.index]; // "Write the main idea" of the paragraph talked about, or else of each
    if (about) wanted = [about];
    else if (all) wanted = counted.filter((range) => isPassage(textOf(range)) && textOf(range).split(' ').length >= 15);
    else if (list) { wanted = counted.filter(({ number }) => list.includes(number)); if (wanted.length < list.length) return { message: `This page has only ${plural(counted.length, 'paragraph')}.` }; } else {
      const one = await holding(read, anchorPlace(read, anchor, true));
      wanted = one ? [counted.find(({ start, end }) => one.start >= start && one.start < end) ?? one] : [];
      if (!one) return { message: `I couldn't find ${shorten(anchor)}.` };
    }
    if (!wanted.length) return { message: "I couldn't find a passage on this page." };
    const by = ({ number, start }) => `gist:${page}:${number ?? `at${start}`}`;
    wanted = wanted.filter((range) => !marks.some((mark) => mark.by === by(range)));
    if (!wanted.length) return { done: true, message: 'The main idea is already there.' };
    // Everything about the page is read first: a scan that is still being read may change the text while the AI model writes.
    const shown = viewer.pages[pageOf(read, wanted[0]) - 1], made = [], until = Date.now() + 30000;
    const jobs = wanted.map((range) => ({ range, text: textOf(range), above: range.number > 1 ? textOf(counted[range.number - 2]) : undefined, boxes: boxesFor(read, range).filter((box) => box.page === shown.number) }));
    const inkAt = await holding(read, drawn(shown)), ink = (x, y) => inkAt(x * FINE, y * FINE), edge = textRightEdge(read, shown.number, shown.viewport);
    for (const [i, { range, text, above, boxes }] of jobs.entries()) {
      if (Date.now() > until) break;
      if (jobs.length > 1) say(`Writing the main ideas… ${i + 1} of ${jobs.length}`);
      const told = await askGist(text, above);
      if (doc !== current) throw MOVED;
      if (!told) break; // the model is busy or slow, and the teacher is waiting
      const idea = jobs.length > 1 && range.number ? `${range.number}: ${told}` : told; // the number says which paragraph it belongs to
      const points = boxes.flatMap(({ corners }) => corners);
      const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)], [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const whole = { page: shown.number, corners: [[left, high], [right, high], [right, low], [left, low]] }, others = [...marks, ...made];
      const [beside, over] = [placeFree(shown, ink, others, idea, whole), placeHeading(shown, ink, others, idea, boxes[0])];
      const place = over && (!beside || over.size >= Math.min(9 * Math.max(1, shown.viewport.width / 700), beside.size)) ? over : beside ?? placeNote(shown, others, idea, whole, edge);
      made.push({ id: newId(), color: INKS[colors.note], ...place, by: by(range) });
    }
    if (!made.length) return { message: "The AI model couldn't write it just now. Try once more." };
    change([...marks, ...made], '', made.length > 1 ? 'the main ideas' : 'the main idea');
    if (named || viewer.pagesShown().includes(shown.number)) viewer.goToMark(made[0]);
    return { done: true, message: `Wrote ${made.length > 1 ? plural(made.length, 'main idea') : `the main idea: “${made[0].text}”`}${made.length < jobs.length ? `. ${jobs.length - made.length} are missing: say it again for the rest.` : made.length > 1 ? '. Double-click one to change it.' : ''}` };
  },

  /** Main ideas and supporting details, paragraph by paragraph. */
  async markIdeas({ style, ideas, scope, color }) {
    const { read } = current;
    const range = scopeRange(read, scope);
    if (!range) return { message: `I couldn't find that ${scope.kind ?? 'page'}.` };
    const parts = (scope.list ? scope.list.map((index) => scopeRange(read, { ...scope, index })).filter(Boolean) : countedParagraphs(read.text, range)).filter((part) => !/^\s*\(?\d+\s*[.)]|_{3}/.test(read.text.slice(part.start, part.end)) && unitsOf(read.text, part, 'sentence').length >= 2);
    if (!parts.length) return { message: 'I need a paragraph with a few sentences for that.' };
    const made = [], counts = { main: 0, details: 0 };
    for (const part of parts) {
      for (const idea of ideas) {
        const told = idea === 'main' && preparedIdea(read, part);
        const places = told ? [told] : idea === 'main' ? (await meanings.mainIdeas(read.text, part)).slice(0, 1) : await meanings.details(read.text, part);
        counts[idea] += places.length;
        for (const { start, end } of places) made.push(...marksFor(style, { start, end }, colorFor(style, ideas.length > 1 && idea === 'details' ? undefined : color, idea), idea));
      }
    }
    still(read);
    if (!made.length) return { message: `I found no ${ideas.includes('main') ? 'main ideas' : 'supporting details'} there.` };
    const what = ideas.map((idea) => plural(counts[idea], idea === 'main' ? 'main idea' : 'supporting detail')).join(' and ');
    change([...marks, ...made], '', `the ${ideas.length > 1 ? 'main ideas and details' : ideas[0] === 'main' ? 'main ideas' : 'supporting details'}`);
    viewer.reveal(made[0].boxes?.[0] ?? boxesFor(read, parts[0])[0]);
    return { done: true, message: `${DONE[style]} ${what} on page ${nameOfPage(read, pageOf(read, range))}.` };
  },

  async recolor({ color }) {
    const last = marks.at(-1);
    if (!last) return { message: 'There is no mark to change yet.' };
    // "Make them green" is about everything the last instruction marked.
    const recent = history.next?.after === marks ? marks.filter((mark) => !history.next.before.includes(mark) && mark.type === last.type) : [];
    const group = recent.length ? recent : [last];
    const value = (last.type === 'highlight' ? COLORS : INKS)[color];
    change(marks.map((mark) => (group.includes(mark) ? { ...mark, color: value } : mark)), '', 'the colour');
    return { done: true, message: `Made it ${color}.` };
  },

  async erase({ types, page, about, last, first, everywhere }) {
    const { read } = current;
    const kindOf = (mark) => (mark.strike ? 'strike' : mark.type);
    let going = marks.filter((mark) => !types.length || types.includes(kindOf(mark)));
    if (page) {
      const [number] = page === 'here' ? [viewer.pageInView()] : pagesNamed(read, page);
      going = going.filter((mark) => pagesOf(mark).includes(number));
    }
    const all = going, shown = viewer.pagesShown();
    if (!page && !everywhere) going = going.filter((mark) => pagesOf(mark).some((number) => shown.includes(number)));
    if (about) {
      // "the title" and "paragraph two" are places; anything else is words in the PDF or in a note.
      const { place } = parseInstruction(`highlight ${about}`).commands[0] ?? {};
      const ranges = (place && (await holding(read, locatePlace(read, place))).places) || findBestReading(read.normalized, [{ target: about }], () => [], everywhere ? undefined : shown.map((number) => read.pages[number - 1]))?.ranges || [];
      const says = about.toLowerCase();
      going = going.filter((mark) => { const range = rangeOf(mark); return (range && ranges.some((r) => r.start < range.end && range.start < r.end)) || (mark.type === 'note' && mark.text.toLowerCase().includes(says)); });
    }
    if (last) going = going.slice(-1);
    if (first) going = going.sort((a, b) => pagesOf(a)[0] - pagesOf(b)[0] || (a.start ?? 0) - (b.start ?? 0)).slice(0, 1);
    if (!going.length) return { message: !marks.length ? 'There are no marks in this PDF to delete.' : all.length ? 'There is nothing like that to delete on this page. To delete marks on every page, say “in the whole book”.' : 'There is nothing like that to delete.' };
    const one = going.length === 1 && going[0].text ? `the ${{ pen: 'circle', strike: 'crossing out of' }[kindOf(going[0])] ?? going[0].type} “${shorten(going[0].text)}”` : null;
    const kinds = new Set(going.map(kindOf));
    const what = one ?? (kinds.size === 1 ? plural(going.length, { pen: 'drawing', strike: 'crossing-out' }[[...kinds][0]] ?? [...kinds][0]) : plural(going.length, 'mark'));
    const inBook = everywhere && !one ? ' in the whole book' : '';
    const others = one || about || last || first || page || everywhere ? 0 : all.length - going.length;
    asks = [{ marks: going, question: `Delete ${what}${others ? ` on this page? The other ${others} in this book will stay.` : `${inBook}?`}`, what, time: Date.now() }];
    refresh();
    showAsk();
    viewer.goToMark(going.at(-1));
    return { done: true, message: '' };
  },

  /** Writes what a word means just above it. */
  async meaning({ word, text, sign, spoken }) {
    const { read } = current;
    const { places, sure } = locateWords(read, { readings: [{ target: word }] });
    const here = places && sure ? nearest(read, places) : null;
    if (!here || (spoken && Math.abs(pageOf(read, here) - viewer.pageInView()) > 1)) return { ignore: spoken, message: `I couldn't find “${shorten(word)}”.` };
    const message = await noteByWord(here, `${sign} ${text}`.trim(), `${word}${sign ? ` ${sign}` : ':'} ${text}`, (page) => `Wrote “${`${sign} ${shorten(text)}`.trim()}” by “${word}” on page ${page}.`);
    return { done: true, message };
  },

  async define({ word, opposite, write, spoken, within }) {
    if (!word && spoken && (Date.now() - markedAt > 120000 || !lastMarked() || !pagesOf(lastMarked()).includes(viewer.pageInView()))) return { ignore: true, message: '' };
    word ??= marks.findLast((mark) => mark.boxes && mark.text && mark.text.trim().split(/\s+/).length <= 2)?.text.trim().replace(/[.,!?;:]+$/, '');
    return word ? showWord(word, opposite, write, within) : { ignore: spoken, message: 'Tell me which word.' };
  },

  async mainIdea({ text, scope }) {
    const { read } = current;
    const range = scopeRange(read, scope);
    if (!range) return { message: "I couldn't find that paragraph." };
    await addNote(`Main idea: ${text}`, boxesFor(read, range)[0]);
    return { done: true, message: `Wrote the main idea on page ${nameOfPage(read, pageOf(read, range))}.` };
  },

  async open({ name, spoken }) {
    const wanted = keyOf(name);
    const pdfs = (await desktop.library.list()).filter((pdf) => pdf.id !== current.id);
    const scored = pdfs.map((pdf) => {
      const has = keyOf(pdf.name);
      const share = wanted.filter((key) => has.some((other) => other === key || (key.length > 3 && other.startsWith(key)))).length / (wanted.length || 1);
      return { pdf, score: share + (pdf.classId === current.classId ? 0.2 : 0) };
    }).filter(({ score }) => score >= 0.6).sort((a, b) => b.score - a.score);
    if (!scored.length || !wanted.length) return { ignore: spoken, message: `I have no PDF called “${shorten(name)}”.` };
    const { id, name: title } = scored[0].pdf;
    if (!await openSaved(id)) return { message: `I couldn't open ${title}.` };
    return { done: true, message: `Opened ${title}.` };
  },

  async another() { return choice ? (useNext(), { done: true, again: true, message: $('message').textContent }) : { ignore: true, message: '' }; },

  async answer({ number, part, text, page, said, guess, called, style = 'circle', onlyChoice, before: earlier }) {
    const { read } = current;
    if (said) text = earlier;
    if (number === null) {
      const recent = lastQuestion && Date.now() - lastQuestion.time < 180000 && viewer.pagesShown().includes(lastQuestion.page);
      const only = questionsIn(read).filter((question) => question.page === viewer.pageInView() && choiceIn(read, question, text));
      if (!recent && only.length !== 1) return { message: only.length ? `Which question? Say “Question two, circle ${text}”.` : `I see no questions with a choice ${text} on this page.` };
      number = recent ? lastQuestion.number : only[0].number;
    }
    if (!text) return { message: "I didn't catch what to write." };
    const name = `question ${number}${part ?? ''}`;
    const allowed = page ? pagesNamed(read, page) : viewer.pagesShown();
    const here = viewer.pageInView();
    const found = findQuestion(read, { number, part }).filter((question) => allowed.includes(question.page))
      .sort((a, b) => Math.abs(a.page - here) - Math.abs(b.page - here)).slice(0, 4);
    // "Number four, Mina" calls on a student; "number four, theory" is an answer if theory is a word on the page.
    if (guess && (!found.length || found[0].page !== here || (called && !findText(read.normalized, text, (hit) => pageOf(read, hit) === here, 0)))) return { ignore: true, message: '' };
    if (!found.length) return { message: `I couldn't find ${name} on ${page ? `page ${page}` : 'this page'}.` };
    lastQuestion = { number, page: found[0].page, time: Date.now() };
    if (onlyChoice && !found.some((question) => choiceIn(read, question, text))) return { message: `I couldn't find choice ${text} at ${name}.` };
    const options = [];
    for (const question of found) {
      const key = `${question.page}:${number}${part ?? ''}`;
      const shown = viewer.pages[question.page - 1];
      const [box] = boxesFor(read, question);
      const picked = choiceIn(read, question, text);
      let made;
      if (picked) made = marksFor(style, picked, colorFor(style));
      else if (onlyChoice) continue;
      else {
        const taken = marks.filter((mark) => mark.type === 'note' && mark.page === question.page && mark.answer !== key);
        const notes = await holding(read, answerNotes(read, shown, question, text, taken)) ?? [placeNote(shown, taken, text, box, textRightEdge(read, question.page, shown.viewport))];
        made = notes.map((note) => ({ ...note, color: INKS[colors.note] }));
      }
      options.push({ box, page: nameOfPage(read, question.page), picked, replaces: key, marks: made.map((mark) => ({ ...mark, id: newId(), answer: key })) });
    }
    const written = (option) => (option.picked ? `${DONE[style]} choice ${text.toUpperCase()} for ${name} on page ${option.page}.` : `Wrote “${shorten(text)}” for ${name} on page ${option.page}.`);
    const before = marks;
    const made = change(apply(marks, options[0]), '', 'the answer');
    viewer.reveal(options[0].box);
    if (options.length > 1) choice = { time: Date.now(), options, index: 0, before, made, word: 'Answered' };
    return { done: true, message: `${written(options[0])}${options.length > 1 ? ` There are ${options.length} questions with that number: say “show another”.` : ''}` };
  },

  async task(task) {
    if (task.incomplete) return { message: 'Tell me what the homework is.' };
    const message = await (await taskList).add(task, [(await classes).nameOf(current.classId), current.name].filter(Boolean).join(', '));
    return { done: true, message };
  },

  async note({ anchor, above, text, blank, said, before, symbol, replace, box = null, heading = false, side }) {
    if (said) text = before;
    if (!blank && !text) return { message: said ? "I didn't catch what to write." : 'Tell me what the note should say.' };
    const { read } = current;
    // "Make a note. Introduction." names a part of the essay, and goes above it.
    if (!anchor && !box && !side && text && text.split(/\s+/).length <= 5) {
      const { text: counted, message } = nameParts(`highlight ${text.replace(/^(?:(?:this|that|it)(?:['’]s|\s+is)\s+)?(?:called\s+)?/i, '')}`, partsHere);
      const [{ place, ...rest } = {}] = message || counted === `highlight ${text}` ? [] : parseInstruction(counted).commands;
      if (place && !rest.readings && !(place.at?.paragraph?.length > 1)) { anchor = counted.replace(/^highlight\s+/, ''); above = true; }
    }
    const paragraph = heading || anchor && /\b(?:paragraph|sentence|introduction|intro|conclusion|body|hook|thesis)\b/i.test(anchor);
    if (anchor) {
      const last = /^(?:it|this|that|there)$/i.test(anchor) && lastMarked();
      let place = last?.boxes ? null : await holding(read, anchorPlace(read, anchor, true));
      // Without a pause, "next to theory important idea" runs together: the words on the page come first.
      const words = anchor.split(/\s+/);
      for (let count = words.length - 1; blank && !place && !last?.boxes && count > 0; count -= 1) {
        place = await holding(read, anchorPlace(read, words.slice(0, count).join(' '), true));
        if (place) { text = words.slice(count).join(' '); blank = false; }
      }
      if (last?.boxes) [box] = last.boxes; else if (!place) return { message: `I couldn't find “${shorten(anchor)}” to put the ${symbol ? 'mark' : 'note'} beside.` };
      if (place) [box] = boxesFor(read, place);
      if (symbol && place) return { done: true, message: await noteByWord(place, text, text, (page) => `Put ${text} on page ${page}.`) };
    }
    const written = blank ? 'Note …' : text[0].toUpperCase() + text.slice(1);
    const { page, id } = await addNote(written, box, blank ? { waiting: true } : {}, replace, above, paragraph, side);
    if (blank) {
      const mine = { id, box, above, side, heading: Boolean(paragraph), time: Date.now(), change: history.next };
      waitingNote = mine;
      setTimeout(() => { if (waitingNote === mine && !document.querySelector('.note-editor')) dropWaiting(); }, 30000);
    }
    return { done: true, message: blank ? `Note ready on page ${nameOfPage(read, page)}. Say what to write.` : `Note added on page ${nameOfPage(read, page)}.` };
  },

  async together({ pages: wanted, add }) {
    const { read } = current;
    const here = viewer.pageInView();
    const steps = { here: 0, next: 1, after: 2, previous: -1 };
    const numbers = [];
    for (const name of wanted) {
      const number = name in steps ? here + steps[name] : pagesNamed(read, name)[0];
      if (!viewer.pages[number - 1]) { if (name in steps) continue; return { message: `I couldn't find page ${name}.` }; }
      if (!numbers.includes(number)) numbers.push(number);
    }
    // The last page has no page after it, so it is shown with the one before.
    if (!add && numbers.length === 1 && wanted.includes('next') && here > 1) numbers.unshift(here - 1);
    const shown = add ? [...(viewer.side ?? [here]).filter((number) => !numbers.includes(number)), ...numbers].slice(-MOST_PAGES) : numbers.slice(0, MOST_PAGES);
    if (shown.length < 2) return { message: 'There is only that page to show.' };
    $('panel').hidden = true;
    const doc = current, blank = new Map(await Promise.all(shown.map(async (number) => [number, await blankSides(viewer.pages[number - 1])])));
    if (doc !== current) throw MOVED;
    viewer.together(shown, blank);
    const names = shown.map((number) => nameOfPage(read, number));
    return { done: true, message: `Showing pages ${names.slice(0, -1).join(', ')} and ${names.at(-1)} side by side.${numbers.length > MOST_PAGES ? ` That is as many as fit.` : ''}` };
  },

  async apart({ page, close, spoken }) {
    const { read } = current;
    const { side } = viewer;
    if (!side && close !== undefined) return { ignore: spoken, message: 'The pages are not side by side.' };
    const find = (name) => (name === 'here' ? viewer.pageInView() : pagesNamed(read, name)[0]);
    if (close !== undefined) {
      const gone = close === 'other' ? null : find(close);
      const left = close === 'other' ? [viewer.focus] : side.filter((number) => number !== gone);
      if (left.length === side.length) return { message: `Page ${close} is not on the screen.` };
      left.length > 1 ? viewer.together(left) : viewer.apart(left[0]);
        return { done: true, message: left.length > 1 ? `Closed page ${nameOfPage(read, gone)}.` : `Showing page ${nameOfPage(read, left[0])}.` };
    }
    const number = page === undefined ? viewer.pageInView() : find(page);
    if (!viewer.pages[number - 1]) return { message: `I couldn't find page ${page}.` };
    if (!side && page === undefined) return { ignore: spoken, done: true, message: 'Showing one page at a time.' };
    side ? viewer.apart(number) : viewer.goTo(number);
    return { done: true, message: `Showing page ${nameOfPage(read, number)}.` };
  },

  async back() {
    const from = trail.findLast((number) => number !== viewer.pageInView());
    if (!from || !viewer.pages[from - 1]) return { message: 'There is no page to go back to.' };
    viewer.goTo(from);
    return { done: true, message: `Went back to page ${nameOfPage(current.read, from)}.` };
  },

  /** "Find the passage": on this page, on one looked at before, or on the nearest one. */
  async passage() {
    const { read } = current, here = viewer.pageInView();
    const count = (parts) => parts.reduce((sum, { start, end }) => sum + read.text.slice(start, end).split(/\s+/).length, 0);
    const all = countedParagraphs(read.text, read.pages[here - 1]).filter(({ start, end }) => !TASK.test(read.text.slice(start, end)));
    if (count(all) >= 40) { const boxes = boxesFor(read, all[0]); viewer.reveal(boxes[0]); pointAt([boxes]); return { done: true, message: `Here is the passage, on page ${nameOfPage(read, here)}.` }; }
    const passageOn = (number) => { const parts = countedParagraphs(read.text, read.pages[number - 1]).filter(({ start, end }) => read.text.slice(start, end).split(/\s+/).length >= 35); return parts.length >= 2 ? parts[0] : null; };
    const near = read.pages.map((_, i) => i + 1).sort((a, b) => Math.abs(a - here) - Math.abs(b - here));
    const number = [here, ...[...trail].reverse(), ...near].find((one) => read.pages[one - 1] && passageOn(one));
    if (!number) return { message: "I couldn't find a passage in this PDF." };
    const boxes = boxesFor(read, passageOn(number));
    viewer.reveal(boxes[0]);
    pointAt([boxes]);
    return { done: true, message: `Here is the passage, on page ${nameOfPage(read, number)}.` };
  },

  async page({ page, first, back, step: by }) {
    const { side } = viewer;
    // After a jump to another part of the book, "go back to the previous page" means the page before the jump.
    const from = trail.findLast((number) => number !== viewer.pageInView());
    if (back && jumped && from && Math.abs(from - viewer.pageInView()) > 1) return actions.back();
    if (by && side?.every((number, i) => !i || number === side[i - 1] + 1)) { // two pages of a book turn together
      const first = Math.max(1, Math.min(viewer.pages.length - side.length + 1, side[0] + by * side.length));
      if (first === side[0]) return { message: 'There are no more pages that way.' };
      const turned = side.map((_, i) => first + i);
      viewer.together(turned);
      viewer.setFocus(turned[0]);
      return { done: true, message: `Showing pages ${turned.map((number) => nameOfPage(current.read, number)).join(' and ')} side by side.` };
    }
    const [number] = first ? [1] : by ? [viewer.pageInView() + by] : pagesNamed(current.read, page);
    if (!viewer.pages[number - 1]) return { message: by ? 'There are no more pages that way.' : `I couldn't find page ${page}.` };
    viewer.goTo(number);
    return { done: true, message: `Went to page ${nameOfPage(current.read, number)}.` };
  },

  async lookup({ topic, incomplete, spoken, wantsPicture }) {
    // "Look that up": what was marked last.
    if (topic && /^(?:it|that|this|them|(?:that|this)\s+(?:word|one|phrase))$/i.test(topic)) {
      const text = lastMarked()?.text.replace(/\s+/g, ' ').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (!text || text.split(' ').length > 6) return { ignore: spoken && !text, message: 'Mark one word or a short phrase first, or say what to look up.' };
      topic = text;
    }
    if (incomplete) return { message: 'Tell me what to look up.' };
    return wantsPicture ? photos.open(topic) : lookUp(topic);
  },

  async undo({ times = 1, all }) {
    // "Undo" while the app is asking "Delete ...?" means no.
    if (asks.length) { answerAsk(false); return { done: true, message: 'Nothing was deleted.' }; }
    if (times === 1 && !all && board.stepBack()) return { done: true, message: 'Showing everything.' };
    if (hidden) { hidden = null; refresh(); }
    const undone = [];
    while (undone.length < (all ? Infinity : times) && (!all || history.next?.pdf === current?.id)) {
      const one = history.undo();
      if (!one) break;
      undone.push(one);
    }
    if (!undone.length) return { message: 'There is nothing to undo.' };
    return { done: true, message: undone.length === 1 ? `Undid ${undone[0].what}.` : `Undid the last ${undone.length} changes.` };
  },
  async redo() { const redone = redo(); return redone ? { done: true, message: `Did ${redone.what} again.` } : { message: 'There is nothing to redo.' }; },
};

/** Where the text of a paragraph begins at the left. A paragraph of one indented line goes by the paragraphs around it. */
function leftEdges(read, page, shown) {
  const of = (block) => Math.min(...boxesFor(read, block).filter((box) => box.page === page).flatMap(({ corners }) => corners.map((corner) => shown.viewport.convertToViewportPoint(...corner)[0])));
  const all = countedParagraphs(read.text, read.pages[page - 1]).map(of), near = 45 * Math.max(1, shown.viewport.width / 700);
  return (block) => { const own = of(block); return Math.min(own, ...all.filter((left) => own - left < near)); };
}
/** Writes 1, 2, 3 beside the printed lines: the same numbers as "line three" has. */
function numberLines(read, page, shown) {
  const by = (i) => `line:${page}:${i}`;
  if (marks.some((mark) => mark.by === by(0))) return { done: true, message: 'The lines already have numbers.' };
  const edgeOf = leftEdges(read, page, shown);
  const beside = marks.some((mark) => mark.by === `number:${page}:0`) ? 24 : 6, size = 8.5 * Math.max(1, shown.viewport.width / 700);
  let count = 0;
  const made = countedParagraphs(read.text, read.pages[page - 1]).flatMap((block) => {
    const lines = linesOf(read, block).map((line) => ({ line, text: String(count += 1) }));
    if (isExercise(read.text.slice(block.start, block.end))) return [];
    const left = edgeOf(block);
    return lines.map(({ line, text }) => {
      const ys = boxesFor(read, line)[0].corners.map((corner) => shown.viewport.convertToViewportPoint(...corner)[1]);
      return { id: newId(), type: 'note', page, x: Math.max(1, left - beside - size * 0.6 * text.length), y: (Math.min(...ys) + Math.max(...ys)) / 2 - size * 0.62, size, text, lines: [text], color: INKS[colors.note] };
    });
  }).map((note, i) => ({ ...note, by: by(i) }));
  if (made.length < 2) return { message: "I couldn't find lines of a passage on this page." };
  change([...marks, ...made], '', 'the line numbers');
  return { done: true, message: `Numbered ${plural(made.length, 'line')}. Say, for example, “Underline line ${Math.min(3, made.length)}”.` };
}

let waitingNote = null; // a note whose words are still to be said: {id, box, time}

/** Puts a note where the page is empty, next to a box if there is one, in place of the note `replace`. */
async function addNote(text, box, more, replace, above, paragraph, side) {
  const { read } = current;
  const page = box?.page ?? marks.find(({ id }) => id === replace)?.page ?? viewer.pageInView();
  const shown = viewer.pages[page - 1];
  const inkAt = await holding(read, drawn(shown));
  const others = marks.filter(({ id }) => id !== replace);
  const free = (above && box && paragraph && placeHeading(shown, (x, y) => inkAt(x * FINE, y * FINE), others, text, box)) || (above && box && placeOver(shown, inkAt, box, text, others)) || placeFree(shown, (x, y) => inkAt(x * FINE, y * FINE), others, text, box, side ? { top: 0, middle: shown.viewport.height / 2, bottom: shown.viewport.height }[side] : viewer.middleOf(page));
  const note = { id: newId(), color: INKS[colors.note], ...(free ?? placeNote(shown, others, text, box, textRightEdge(read, page, shown.viewport))), ...more };
  if (replace && waitingNote?.id === replace && history.next === waitingNote.change) history.undo(); // one undo takes the whole note away
  change([...marks.filter(({ id }) => id !== replace), note], '', 'the note');
  viewer.goToMark(note);
  return { page, id: note.id };
}

/** Writes a few words just above a word, or in the margin when there is no room. @returns what `tell` says about the page */
const placeOver = (shown, inkAt, box, text, all) => placeAbove(shown, (x, y) => inkAt(x * FINE, y * FINE), box, text, all.filter((mark) => mark.type === 'note' && mark.page === box.page),
  all.flatMap((mark) => (mark.type === 'underline' ? mark.boxes.filter(({ page }) => page === box.page) : [])));
/** Names the place of a word, so that nothing is written above it twice. */
const placeKey = (box) => `${box.page}:${box.corners[0].map(Math.round).join()}`;
async function noteByWord(place, short, long, tell) {
  const { read } = current;
  const [box] = boxesFor(read, place);
  const shown = viewer.pages[box.page - 1];
  const by = placeKey(box);
  if (marks.some((mark) => mark.by === by && mark.short === short)) return `“${shorten(short)}” is already there, on page ${nameOfPage(read, box.page)}.`;
  const inkAt = await holding(read, drawn(shown));
  const above = placeOver(shown, inkAt, box, short, marks);
  if (above) {
    change([...marks, { ...above, id: newId(), color: INKS[colors.note], by, short }], '', 'the meaning');
    viewer.reveal(box);
  } else await addNote(long, box, { by, short });
  return tell(nameOfPage(read, box.page));
}

/** Where a note goes: by some words, "paragraph two", "that". */
async function anchorPlace(read, anchor, mustBeSure) {
  const [{ place }] = parseInstruction(nameParts(`highlight ${anchor}`, partsHere).text).commands;
  const located = place ? await locatePlace(read, place) : locateWords(read, { readings: [{ target: anchor }] });
  return located.places && (!mustBeSure || located.sure || place) ? nearest(read, located.places) : null;
}

/** Points something out for a few seconds. */
let pointing;
function pointAt(boxes) {
  found = { places: boxes, boxes, index: 0 };
  refresh();
  clearTimeout(pointing);
  const mine = found;
  pointing = setTimeout(() => { if (found === mine) { found = null; refresh(); } }, 4000);
}

/** The parts of the essay on the page being looked at, or on the page that is named, and the paragraph talked about last. */
let talkedAbout = null; // {page, index, time}
function partsOn(page) {
  const { read } = current, range = read.pages[page - 1];
  const blocks = range ? countedParagraphs(read.text, range).filter(({ start, end }) => !TASK.test(read.text.slice(start, end))) : [];
  const all = range ? countedParagraphs(read.text, range) : [];
  // Counted like "paragraph 2" is, also when a task stands above the passage.
  const { body, conclusion } = essayParts(read.text, blocks), real = (i) => all.findIndex(({ start }) => start === blocks[i].start);
  const recent = talkedAbout && talkedAbout.page === page && Date.now() - talkedAbout.time < 180000;
  return { count: blocks.length, first: blocks.length ? real(0) : 0, parts: { body: body.map(real), conclusion: conclusion === null ? null : real(conclusion) }, here: recent ? talkedAbout.index : null };
}
const partsHere = () => partsOn(viewer.pageInView());
/** Remembers which paragraph is being talked about: "Second paragraph." "Underline the topic sentence." */
function noteParagraph(text) {
  if (!current?.read) return;
  const named = [...text.matchAll(new RegExp(`\\b(?:(?<nth>${ORDINALS.join('|')}|last)\\s+paragraph|paragraph\\s+(?<n>${NUMBER}))\\b`, 'gi'))].at(-1)?.groups;
  if (!named) return;
  const page = viewer.pageInView(), count = countedParagraphs(current.read.text, current.read.pages[page - 1]).length;
  const index = named.n ? toNumber(named.n) - 1 : /last/i.test(named.nth) ? count - 1 : ORDINALS.indexOf(named.nth.toLowerCase());
  if (index >= 0 && index < count) talkedAbout = { page, index, time: Date.now() };
}

/** "The section about better habits" as paragraphs that are counted. */
const withSections = (text, page = viewer.pageInView()) => { const { read } = current; return /\b(?:sections?|parts?|paragraphs?|headings?|under)\b/i.test(text) && read.pages[page - 1] ? nameSections(text, sectionsOf(read.text, read.pages[page - 1])) : text; };
const WHOLE_BOOK = /[\s,]*\b(?:(?:in|on|from|across|through(?:out)?)\s+(?:the|this|my)\s+(?:whole|entire)\s+(?:pdf|book|document|file)|(?:on|from)\s+(?:every|each|all(?:\s+(?:of\s+)?the)?)\s+pages?|everywhere)\b/i;
/** Puts what was said in words that are found by counting: page numbers, and "the hook" as a sentence of paragraph 1. */
const MAIN_IDEA = /\b(?:topic\s+sentences?|main\s+ideas?|thesis)\b/i;
function plainWords(input, options) {
  const { read } = current;
  if (!read) return { text: input };
  let text = viewer.side ? nameSides(input, viewer.side.map((number) => nameOfPage(read, number))) : input;
  text = text.replace(/\bon\s+the\s+(next|previous)\s+page\b/gi, (whole, way) => { const page = viewer.pageInView() + (/next/i.test(way) ? 1 : -1); return viewer.pages[page - 1] ? `on page ${nameOfPage(read, page)}` : whole; });
  const { commands } = parseInstruction(text, options);
  // The words of a note stay as they were said, and so does what a mark to delete says.
  if ((commands.length === 1 && commands[0].action === 'note') || (commands.some(({ action }) => action === 'erase') && /\bsay(?:s|ing)?\b/i.test(text))) return { text };
  let everywhere = commands.length === 1 && ['mark', 'markWords', 'erase'].includes(commands[0].action) && WHOLE_BOOK.test(text);
  if (everywhere) { const less = text.replace(WHOLE_BOOK, ''); if (parseInstruction(less, options).commands.some(({ incomplete }) => incomplete)) everywhere = false; else text = less; }
  const [, named] = text.match(new RegExp(`\\bpage\\s+(${NUMBER})`, 'i')) ?? [];
  const page = (named && pagesNamed(read, toNumber(named))[0]) || viewer.pageInView() + (commands[0]?.action === 'page' && commands.length > 1 ? commands[0].step ?? 0 : 0);
  // Only when a part of the essay is all that is asked for: "highlight the human body" and "came to the conclusion that" are words on the page.
  const placed = placeLast(withSections(text, page)), { text: counted, message } = nameParts(placed, () => partsOn(page));
  const found = counted !== text && parseInstruction(counted, options).commands;
  const asSaid = commands.map((command) => JSON.stringify(command));
  const isPlace = found?.length && found.every((command) => {
    if (asSaid.includes(JSON.stringify(command))) return true; // "Highlight the introduction and underline theory"
    if (command.action === 'erase') return !command.about || parseInstruction(`highlight ${command.about}`).commands.every(({ place }) => place);
    return command.action !== 'note' && (!command.readings || command.action === 'markParts' || (command.within && placed !== text)) && !command.incomplete && (!command.about || command.within);
  });
  return isPlace ? { text: counted, message, everywhere } : { text, everywhere };
}

const GENERAL = new Set(['the', 'your', 'our', 'pdf', 'book', 'worksheet', 'sheet', 'page', 'file', 'please', 'about', 'and', 'of', 'on', 'to', 'for', 'now', 'a']);
const keyOf = (name) => (name.toLowerCase().replace(/\.pdf$/, '').match(/[\p{L}\p{N}]+/gu) ?? []).filter((word) => !GENERAL.has(word)).map((word) => word.replace(/s$/, ''));

/** The stretch of text that "in the second paragraph" means. Without one, the page being looked at. */
function scopeRange(read, { kind, index, next, page, list }) {
  index ??= list?.[0];
  const [number] = page ? pagesNamed(read, page) : [viewer.pageInView()];
  if (!number) return null;
  const whole = read.pages[number - 1];
  if (!kind) return whole;
  const units = countedParagraphs(read.text, whole).flatMap((block) => (kind === 'paragraph' ? block : unitsOf(read.text, block, kind)));
  if (index !== undefined) return units.at(index) ?? null;
  const last = rangeOf(lastMarked());
  if (kind === 'paragraph' && units.length) {
    const at = last ? units.findIndex(({ end }) => last.start < end) : 0;
    return units[at < 0 ? units.length - 1 : at + (next && last.start >= units[at].start ? 1 : 0)] ?? null;
  }
  if (last && pageOf(read, last) === number) return neighbour(read, last, next ? 1 : 0, kind);
  return units[0] ?? null;
}

async function locatePlace(read, place) {
  const [page] = place.page ? pagesNamed(read, place.page) : [viewer.pageInView()];
  if (!page) return { message: `I couldn't find page ${place.page}.` };
  const range = read.pages[page - 1];
  const at = (found, message) => (found ? { places: [{ start: found.start, end: found.end }], options: place, sure: true } : { message });
  if (place.at) {
    const { ranges, message } = placesAt(read, range, place.at, scopeRange(read, { kind: 'paragraph' }));
    return ranges ? { places: ranges, options: { ...place, all: true }, sure: true, counted: sayPosition(place.at) } : { message };
  }
  if (place.question) {
    const allowed = place.page ? [page] : viewer.pagesShown();
    const near = findQuestion(read, place.question).filter((question) => allowed.includes(question.page)).sort((a, b) => Math.abs(a.page - page) - Math.abs(b.page - page))[0];
    return at(near && { start: near.start, end: near.start + read.text.slice(near.start, near.stop).split(/\n\n\n/)[0].trimEnd().length }, `I couldn't find question ${place.question.number} on ${place.page ? `page ${place.page}` : 'this page'}.`);
  }
  if (place.from) {
    const start = locateWords(read, { readings: [{ target: place.from }] });
    if (!start.places) return { message: `I couldn't find “${shorten(place.from)}”.` };
    const from = nearest(read, start.places);
    const end = place.to ? findText(read.normalized, place.to, (hit) => hit.start >= from.start && hit.start < from.start + 4000)?.ranges[0] : neighbour(read, from, 0, place.unit);
    return at(end && { start: from.start, end: end.end }, `I couldn't find “${shorten(place.to ?? place.unit)}” after “${shorten(place.from)}”.`);
  }
  if (place.count || place.paragraph === 'here') {
    const part = place.paragraph === null ? range : place.paragraph === 'here' ? scopeRange(read, { kind: 'paragraph' }) : countedParagraphs(read.text, range).at(place.paragraph);
    const blocks = part && countedParagraphs(read.text, part);
    const units = place.kind === 'paragraph' ? blocks : blocks?.flatMap((block) => unitsOf(read.text, block, place.kind));
    const first = units?.at(place.index), last = units?.at(place.count ? (place.index < 0 ? -1 : place.index + place.count - 1) : place.index);
    return at(first && last && { start: first.start, end: last.end }, `I couldn't find that ${place.kind}.`);
  }
  if (place.gist) {
    const part = place.paragraph !== null ? countedParagraphs(read.text, range).at(place.paragraph) : scopeRange(read, { ...place, kind: 'paragraph' });
    const told = part && preparedIdea(read, part);
    if (told) return { places: [told], options: place, sure: true };
    const likely = part ? (await meanings.mainIdeas(read.text, part)).slice(0, 3) : [];
    return likely.length ? { places: likely.map(({ start, end }) => ({ start, end })), options: place, sure: false, idea: true } : { message: "I couldn't find that paragraph." };
  }
  if (place.kind === 'title') return at(titleOf(read, range), "I couldn't find a title on this page.");
  if (place.relative !== undefined) {
    const last = rangeOf(lastMarked());
    if (!last) return { message: 'Mark something first, so I know where to go from.' };
    const next = place.kind ? neighbour(read, last, place.relative, place.kind) : last;
    return at(next && viewer.pagesShown().includes(pageOf(read, next)) ? next : null, `There is no other ${place.kind ?? 'place'} on this page.`);
  }
  return at(findPlace(read.text, range, place, countedParagraphs(read.text, range)), `I couldn't find that ${place.kind} on page ${nameOfPage(read, page)}.`);
}

/** Finds words in a place given by counting: "the word frog in paragraph 2, line 1", or the sentences there that mean the same. */
async function locateWithin(read, { readings, within, about }) {
  const { places: ranges, message } = await locatePlace(read, within);
  if (!ranges) return { message };
  for (const { target, partial } of readings ?? []) {
    if (partial) continue;
    const hit = findText(read.normalized, target, (at) => ranges.some((range) => at.start >= range.start && at.start < range.end));
    if (hit) return { places: hit.ranges.slice(0, 1), options: { ...within, all: false }, sure: true };
  }
  const target = readings?.[0]?.target ?? '';
  if (about) try {
    const found = await meanings.find(read, target, { kind: 'sentence', from: viewer.pageInView(), here: () => viewer.pageInView(), pages: ranges });
    const places = found.places.filter(({ score, start }) => score >= 0.45 && ranges.some((range) => start >= range.start && start < range.end)).slice(0, 1);
    if (places.length) return { places, options: { ...within, all: false }, sure: false };
  } catch (error) { console.error(error); }
  return { message: `I couldn't find “${shorten(target)}” in ${sayPosition(within.at)}.` };
}

/** Words of the passage in quotation marks, unless they have their own. */
const inQuotes = (text) => (/[“”"]/.test(text) ? text : `“${text}”`);
const askedFor = (words, choices) => `the answer to the question: ${words}${choices ? ` (${choices.join(' / ')})` : ''}`;
/** False for tasks and questions. */
const isPassage = (text) => isProse(text) || (!isExercise(text) && !TASK.test(text));
/** What a printed question asks, and the choices that it offers. */
function questionWords(read, question) {
  const [whole] = read.text.slice(question.end, question.stop).split(/\n\n(?!\s*\(?[a-e]\s?[.)]\s)/i), [asked, ...rest] = whole.split(/(?:^|\s)\(?[a-e]\s?[.)]\s+(?=\S)/i);
  const plainText = (text) => text.replace(/-\n(?=\p{Ll})/gu, '').replace(/_{3,}.*|\.{5,}.*|…{2,}.*/gs, ' ').replace(/\s+/g, ' ').trim();
  const choices = rest.map(plainText).filter(Boolean);
  return { words: plainText(asked), choices: choices.length >= 2 ? choices.slice(0, 4) : undefined };
}
/** The paragraphs that the questions on a page are about: on that page, or on one just before it. */
function passageFor(read, page) {
  const passageOn = (number) => (read.pages[number - 1] ? countedParagraphs(read.text, read.pages[number - 1]).filter(({ start, end }) => { const text = read.text.slice(start, end); return isPassage(text) && text.split(/\s+/).length >= 12; }) : []);
  const size = (blocks) => blocks.reduce((sum, { start, end }) => sum + end - start, 0);
  return [page, page - 1, page - 2, page + 1].map(passageOn).find((blocks) => size(blocks) > 300) ?? passageOn(page);
}

/** Asks the AI model for the sentences that show something. It reads at most about a page: then the first, the last and the likeliest. */
async function askAmong(said, texts, likely) {
  const order = [...new Set([0, 1, ...texts.keys().toArray().slice(-4), ...likely, ...texts.keys()])];
  let room = 4600;
  const chosen = order.slice(0, 45).filter((i) => i < texts.length && (room -= texts[i].length + 5) > 0).sort((a, b) => a - b);
  return (await askSentences(said, chosen.map((i) => texts[i]))).map((i) => chosen[i]);
}

/**
 * The sentences that show something, the best one first: by the AI model if it is there, and by likeness of meaning.
 * @param {{said: string, like?: string}} wish What the teacher called it, and what such a sentence says.
 */
async function think(read, blocks, { said, like = said }) {
  const list = blocks.flatMap((block) => unitsOf(read.text, block, 'sentence')).filter(({ start, end }) => /\p{L}{2}/u.test(read.text.slice(start, end)));
  if (!list.length) return [];
  const texts = list.map(({ start, end }) => read.text.slice(start, end).replace(/\s+/g, ' '));
  const near = await meanings.closest(like, texts, texts.length).catch((error) => { console.error(error); return []; });
  const told = await askAmong(said, texts, near), close = near.slice(0, 4);
  return [...new Set([...told, ...close])].filter((i) => list[i]).map((i) => ({ ...list[i], told: told.includes(i) }));
}

/** Finds the words that were said, or if they aren't there, the sentences that mean the same. */
async function locate(read, command) {
  const { about, several } = command;
  const words = locateWords(read, command);
  if (several && !words.exact) {
    // "Highlight personality and expensive": each of them, if all of them are there.
    const each = several.map((readings) => locateWords(read, { readings, everywhere: command.everywhere })), one = each[0].options;
    if (each.every((found) => found.places && found.exact)) return { places: each.map((found) => nearest(read, found.places)), options: { ...one, color: command.color ?? one.color, all: true }, sure: true };
  }
  if (words.sure && (!about?.named || words.exact)) return words;
  if (!about || command.unsure || (command.loose && !about.named)) return words;
  let found;
  // The questions under a passage use its words, but they are not what is looked for.
  const exercises = /\bquestion/i.test(about.topic) ? [] : read.pages.filter((_, i) => command.everywhere || about.page || viewer.pagesShown().includes(i + 1)).flatMap((page) => paragraphs(read.text, page)).filter(({ start, end }) => isExercise(read.text.slice(start, end)));
  const shownPages = read.pages.filter((_, i) => !command.everywhere && !about.page && viewer.pagesShown().includes(i + 1));
  const counted = shownPages.flatMap((page) => countedParagraphs(read.text, page)), size = counted.reduce((sum, { start, end }) => sum + end - start, 0);
  const isOn = ({ start }, blocks) => blocks.some((block) => start >= block.start && start < block.end);
  const skip = (one) => isOn(one, exercises) || (size > 400 && isOn(one, shownPages) && !isOn(one, counted) && !/\b(?:title|heading|question)/i.test(about.topic)); // nor is a heading
  const pages = command.everywhere ? undefined : (about.page ? pagesNamed(read, about.page) : viewer.pagesShown()).map((page) => read.pages[page - 1]);
  try { found = await meanings.find(read, about.topic, { kind: about.kind, from: viewer.pageInView(), here: () => viewer.pageInView(), ...(pages && { pages }), skip }); } catch (error) {
    console.error(error);
    return words;
  }
  // The AI model reads better than likeness of meaning does: "what the farmer did", "why Mina cried".
  if (found.places.length && about.kind === 'sentence' && !command.everywhere && counted.length && (about.named || /^(?:the\s+\w+\s+)?(?:what|how|why|where|when|who|which)\b/i.test(about.topic))) {
    const list = counted.filter((block) => !isOn(block, exercises)).flatMap((block) => unitsOf(read.text, block, 'sentence'));
    const [best] = await askAmong(`the sentence about: ${about.topic}`, list.map(({ start, end }) => read.text.slice(start, end).replace(/\s+/g, ' ')), found.places.map((place) => list.findIndex(({ start }) => start === place.start)).filter((i) => i >= 0));
    if (list[best]) found.places = [{ ...list[best], score: 1 }, ...found.places.filter(({ start }) => start !== list[best].start)];
  }
  const places = found.places.filter(({ score }) => about.named || score >= 0.45).map(({ start, end, score }) => ({ start, end, score }));
  if (words.places && !about.named) places.unshift(...words.places.filter((place) => !places.some((p) => p.start < place.end && place.start < p.end)).slice(0, 2));
  if (places.length) return { places, options: { color: about.color, all: about.all }, sure: false, unread: found.unread };
  const partly = found.unread ? ` I only had time to check ${plural(read.pages.length - found.unread, 'page')}. Try again, or say which page.` : '';
  return { message: about.named ? `I couldn't find anything about “${shorten(about.topic)}”${about.page ? ` on page ${about.page}` : command.everywhere ? ' in this PDF' : ' on this page'}.${partly}` : words.message ?? notFound(read, command.readings, command.everywhere) };
}

/** Looks on the pages that are on the screen, unless the teacher names a page or says "in the whole book". */
function locateWords(read, { readings, unsure, everywhere }) {
  const rangesOfPage = (number) => pagesNamed(read, number).map((page) => read.pages[page - 1]);
  const found = findBestReading(read.normalized, readings, rangesOfPage, everywhere ? undefined : viewer.pagesShown().map((number) => read.pages[number - 1]));
  if (!found || (unsure && (found.letters < 12 || found.mistakes > found.letters * 0.15))) return { message: notFound(read, readings, everywhere) };
  const { reading, mistakes, letters } = found;
  const grow = reading.wholeSentence ? wholeSentence : mistakes || reading.skipped ? mostOfSentence : withPunctuation;
  return {
    places: found.ranges.map((range) => grow(read.text, range)), options: reading, closest: mistakes > 0,
    exact: !mistakes && !reading.partial && !reading.skipped, sure: mistakes <= letters * (unsure ? 0.1 : 0.12) && (!unsure || letters >= 20) || unsure,
  };
}

/** True when one box lies within another. */
function covers(outer, inner) {
  if (outer.page !== inner.page) return false;
  const edges = ({ corners }) => { const xs = corners.map(([x]) => x), ys = corners.map(([, y]) => y); return [Math.min(...xs), Math.min(...ys), -Math.max(...xs), -Math.max(...ys)]; };
  const [a, b] = [edges(outer), edges(inner)];
  return a.every((edge, i) => edge <= b[i] + 1.5);
}

function notFound(read, readings, everywhere) {
  const whole = readings.filter((reading) => !reading.partial);
  const { target, page } = whole.at(-1) ?? readings[0];
  if (page && !pagesNamed(read, page).length) return `I couldn't find page ${page}. This PDF has ${plural(read.pages.length, 'page')}.`;
  if (page || everywhere) return `I couldn't find “${shorten(target)}”${page ? ` on page ${page}` : ' in this PDF'}.`;
  const other = target.length > 3 && findText(read.normalized, target, undefined, 0)?.ranges.sort((a, b) => Math.abs(pageOf(read, a) - viewer.pageInView()) - Math.abs(pageOf(read, b) - viewer.pageInView()))[0];
  return `I couldn't find “${shorten(target)}” on this page.${other ? ` It is on page ${nameOfPage(read, pageOf(read, other))}.` : ''}`;
}

const pageOf = (read, { start }) => read.pages.findIndex((page) => start < page.end) + 1;

function nearest(read, places) {
  const here = viewer.pageInView();
  // The same words in a blue label at the top are not what the teacher means.
  const inLabel = (place) => { const words = read.text.slice(place.start, place.end); return words.length > 3 && words === words.toUpperCase() && words !== words.toLowerCase(); };
  const distance = (place) => Math.abs(pageOf(read, place) - here) + (inLabel(place) ? 0.5 : 0);
  return places.reduce((best, place) => (distance(place) < distance(best) ? place : best));
}

const YES = /^(?:(?:yes|yeah|yep|yup|sure|okay|ok)[\s,.!]*(?:please|do\s+it|go\s+ahead)?|do\s+it|go\s+ahead|confirm)[\s.!]*$/i;
const YES_DELETE = /^(?:(?:yes|yeah|yep|okay|ok|sure)[\s,.!]*)?(?:please\s+)?(?:yes[\s,]+)?delete(?:\s+(?:it|them|that|those))?[\s.!]*$/i;
const NO = /^(?:no|nope|cancel|never\s?mind)[\s,.!]*(?:thanks|thank\s+you)?[\s.!]*$/i;
const KEEP = /^(?:no[\s,.!]+)?(?:keep|leave|don['’]?t\s+delete)(?:\s+(?:it|them|that|those))?[\s.!]*$/i;

const MOST_PAGES = 4;

/** The empty space at the left and right of a page, which is not worth showing when pages share the screen. */
async function blankSides(page) {
  const inkAt = await drawn(page);
  const { width, height } = page.viewport;
  const inked = (x) => { let ink = 0; for (let y = 0; y < height && ink < 2; y += 0.5) ink += Boolean(inkAt(Math.round(x * FINE), Math.round(y * FINE))); return ink > 1; };
  let left = 0, right = 0;
  while (left < width * 0.2 && !inked(left)) left += 1;
  while (right < width * 0.2 && !inked(width - right - 1)) right += 1;
  return [left, right].map((blank) => Math.max(0, blank - 16));
}

function showLayout() {
  $('side-by-side').setAttribute('aria-pressed', Boolean(viewer.side));
  showPageNumber();
}
viewer.onLayout = showLayout;
$('side-by-side').onclick = async () => {
  const result = await (viewer.side ? actions.apart({}) : actions.together({ pages: ['here', 'next'] }));
  show({ done: result.done, messages: [result.message] });
};

const board = createBoard({
  mend,
  history, say, warn, grammar,
  ask(question) { asks = [{ ...question, time: Date.now() }]; refresh(); showAsk(); },
  pdf: () => current?.id,
  onResize: () => { if (current && viewer.pages.length) {
    // A word's meaning or a lookup makes way for the board.
    if (!$('board').hidden) { clearTimeout(leavingAside); delete document.body.dataset.aside; }
    if (!$('board').hidden) { $('word').hidden = $('lookup').hidden = $('marks').hidden = $('prep').hidden = $('help').hidden = $('activities').hidden = true; $('panel').hidden = $('tasks').hidden && $('tests').hidden && $('heard').hidden; }
    makeRoom();
  } },
  findPicture: (topic, no, bad) => desktop.photo(topic, no, bad).catch(() => null),
});

let talked = []; // the last things that were heard
/** "Tores help build responsibility" after "chores and homework": a word nobody uses, put right from words that were heard. */
async function mend(text) {
  const words = [...new Set(text.toLowerCase().match(/[a-z]{5,}/g) ?? [])];
  const around = [...new Set(talked.join(' ').toLowerCase().match(/[a-z]{4,}/g) ?? [])];
  const nlp = await grammar();
  const counts = async (list) => (await desktop.words.common(list.map((word) => wordForms(nlp, word)))).map((count) => count ?? 0);
  const known = await counts(words), raw = await desktop.words.common(words.map((word) => [word]));
  for (const word of words.filter((_, i) => known[i] < 1 && raw[i] === null)) {
    if (new RegExp(`[a-z,]\\s+${word[0].toUpperCase()}${word.slice(1)}\\b`).test(text)) continue; // a name
    const alike = around.filter((other) => other !== word && other.slice(-3) === word.slice(-3) && Math.abs(other.length - word.length) <= 1 && distance(word, other) <= 2);
    if (!alike.length || alike.length > 40) continue;
    const usual = await counts(alike);
    const best = alike.map((other, i) => ({ other, off: distance(word, other), usual: usual[i] })).filter(({ usual: often }) => often >= 1).sort((a, b) => a.off - b.off)[0];
    if (best) text = text.replace(new RegExp(`\\b${word}\\b`, 'gi'), (was) => (was[0] === was[0].toUpperCase() ? best.other[0].toUpperCase() + best.other.slice(1) : best.other));
  }
  return text;
}
/** How many letters must change to turn one word into another. */
function distance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) row = row.reduce((next, up, j) => { next.push(j ? Math.min(up + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)) : i); return next; }, []);
  return row[b.length];
}

let trail = []; // the pages looked at, the newest last
let markedAt = 0; // when words were last marked by an instruction
let jumped = false; // whether the last instruction that turned the page was not about pages
function rememberPage() { const here = viewer.pageInView(); if (current && trail.at(-1) !== here) trail = [...trail.slice(-30), here]; }

/** True for words that are on the page being looked at, or the next one: someone is reading aloud. */
function isReading(text, exactly) {
  const read = current?.read;
  if (!read?.normalized?.codes.length || text.split(/\s+/).length < 4) return false;
  const { places, sure, exact, options } = locateWords(read, { readings: [{ target: text.replace(/[\s.!?]+$/, '') }], everywhere: true });
  return Boolean(places && sure && !options.partial && !options.skipped && (exact || !exactly) && Math.abs(pageOf(read, nearest(read, places)) - viewer.pageInView()) <= 1);
}

/** While there is another place to show. The speech recogniser often writes "show another" as a name. */
const saysAnother = (text, soon) => /^\W*(?:(?:okay|ok|no|and|now|please|can\s+you)[\s,.]+)*(?:show|try|go\s+to|see)\s+(?:(?:me|us)\s+)?(?:an\s*other|the\s+other)(?:\s+(?:one|question|place))?(?:\s+please)?\W*$/i.test(text) || soon && /^\W*(?:(?:okay|ok|no|and|now|please|can\s+you)[\s,.]+)*(?:(?:show|try|go\s+to|see|do)\s+(?:(?:me|us)\s+)?)?(?:an?\s*other|the\s+(?:other|next)|next)(?:\s+(?:one|question|place))?(?:\s+please)?\W*$|^\W*(?:shannon(?:\s+(?:other|one))?|sh(?:own|ow)\s+(?:an?\s+)?other(?:\s+one)?)\W*$/i.test(text);

/** Whether some words are something to do just as they are. */
const understood = (text) => Boolean(readFollowWish(text) || wantsHelp(text) || timer.wants(text) || screen.wants(text) || activities.wants(text) || photos.wants(text) || warmup.wants(text) || breaker.wants(text) || readHideMarks(text, { hidden, board: board.isOpen }) || readPrepWish(text) || readAloudWish(text) || board.wants(text) || isInstruction(text));
/**
 * What was said to the class, in the words of an instruction: "Alright, let's go ahead and underline paragraph 2" is "underline paragraph 2".
 * Null if it is understood as it is, asks for nothing, or is read from the page. While an explanation or a note is said, its own words are never changed.
 */
function inPlainWords(text) {
  if (asks.length || isReading(text)) return null;
  const noting = waitingNote && Date.now() - waitingNote.time < PAUSE;
  return plainly(text, understood, { same: !board.busy && !noting, firm: Boolean(board.busy) });
}

/** Carries out every instruction in some words. @returns {{done: number, messages: string[], heard: number}} */
async function carryOut(input, options) {
  const doc = current;
  const plain = !options?.plain && inPlainWords(input);
  if (plain) input = plain[0]; // most often there is one
  if (plain?.length > 1) {
    const all = { done: 0, heard: 0, messages: [] };
    for (const part of plain) {
      if (doc !== current) break;
      const { done, heard, messages } = await carryOut(part, { ...options, plain: true });
      all.done += done; all.heard += heard; all.messages.push(...messages);
    }
    return all;
  }
  const parts = !asks.length && splitActivities(input); // "Give them five minutes. Then put them in pairs."
  if (parts) {
    const all = { done: 0, heard: 0, messages: [] };
    for (const part of parts) {
      if (doc !== current) break;
      const { done, heard, messages } = await carryOut(part, options);
      all.done += done; all.heard += heard; all.messages.push(...messages);
    }
    return all;
  }
  if (asks.length) {
    // A spoken "yes" soon after the question is the answer to it; later it is probably for a student.
    const reply = input.trim(), soon = !options?.spoken || Date.now() - asks[0].time < 12000;
    // "Okay" and "sure" are said all the time in class, so they delete nothing.
    const yes = YES_DELETE.test(reply) || (soon && YES.test(reply) && !(options?.spoken && /^(?:sure|okay|ok)\b/i.test(reply))), no = KEEP.test(reply) || (soon && NO.test(reply));
    if (yes || no) { answerAsk(yes); return { done: 1, heard: 1, messages: [$('message').textContent] }; }
  }
  const follow = readFollowWish(input);
  if (follow && !follower.wasRead(input)) return { done: 1, heard: 1, messages: [follower.set(follow === 'on')] };
  const reading = reader.control(input);
  if (reading) return { done: 1, heard: 1, messages: [reading] };
  if (wantsHelp(input)) {
    if (document.body.classList.contains('class-view')) return { done: 1, heard: 1, messages: ['Say, for example: “Underline the topic sentence”, “Focus on paragraph 2”, “Synonym for important” or “Start a mind map about frogs”.'] };
    help.show();
    return { done: 1, heard: 1, messages: ['Here is what you can say.'] };
  }
  const pictured = !(options?.spoken && isReading(input)) && await photos.take(input); // it lies over the warm-up
  if (pictured) { choice = null; return { done: pictured.done ? 1 : 0, heard: 1, messages: [pictured.message].filter(Boolean) }; }
  const warming = !(options?.spoken && !warmup.isOpen && isReading(input)) && await warmup.take(input);
  if (warming?.done && activities.shows === 'photo') activities.close(); // what was asked for lies below it
  if (warming) { choice = null; return { done: warming.done ? 1 : 0, heard: 1, messages: [warming.message].filter(Boolean) }; }
  const broken = !(options?.spoken && isReading(input)) && await breaker.take(input);
  if (broken) { choice = null; return { done: broken.done ? 1 : 0, heard: 1, messages: [broken.message].filter(Boolean) }; }
  const activity = !(screen.isHidden && screen.wants(input)) && (activities.isOpen || board.busy !== 'explain') && !(options?.spoken && isReading(input)) && await activities.take(input, options);
  if (activity) choice = null;
  if (activity?.done && warmup.isOpen && activities.shows === 'ask') warmup.close(); // its answers are on the page
  if (activity) return { done: activity.done ? 1 : 0, heard: 1, messages: [activity.message].filter(Boolean) };
  // "Show another": the other question with this number, or the other place. Just after the mark "next" is enough; later that is said to the class.
  if (choice && !activities.isOpen && !board.hides && saysAnother(input, Date.now() - choice.time < 20000) && !(options?.spoken && isReading(input))) { useNext(); return { done: 1, heard: 1, messages: [$('message').textContent] }; }
  const seen = !(options?.spoken && isReading(input)) && screen.take(input);
  if (seen) {
    const more = seen.rest ? await carryOut(seen.rest, options) : { done: 0, heard: 0, messages: [] };
    return { ...more, done: more.done + 1, heard: more.heard + 1, messages: [seen.message, ...more.messages] };
  }
  const hiding = !(options?.spoken && isReading(input)) && readHideMarks(input, { hidden, board: board.isOpen });
  if (hiding && !(hiding.hide === 'answer' && !marks.some((mark) => mark.answer))) { const { done, message } = hideMarks(hiding.hide ?? null); return { done: done ? 1 : 0, heard: 1, messages: [message] }; }
  if (document.body.dataset.aside && !activities.isOpen && CLOSE_ASIDE.test(input) && closeAside()) return { done: 1, heard: 1, messages: ['Closed it.'] };
  const timed = timer.take(input);
  if (timed) return { done: 1, heard: 1, messages: [timed.message] };
  if (warmup.isOpen) {
    const { commands } = parseInstruction(input, options);
    const idea = !commands.some(({ action }) => action !== 'ignore') && !board.wants(input) && !readPrepWish(input) && !readAloudWish(input) && warmup.idea(input);
    if (idea) return { done: idea.done ? 1 : 0, drawn: idea.done, heard: options?.spoken && idea.done ? 0 : 1, messages: [idea.message || 'Added the idea.'] };
    // Something to do on the page, or on the board: then the class has to see it.
    // "Look at the title" and "Read the first question" are about what the warm-up shows.
    const onPage = changesPage(commands) || board.wants(input) || (readAloudWish(input) && !/\b(?:titles?|questions?|words?|meanings?)\b/i.test(input));
    if (onPage) warmup.close();
    else if (readAloudWish(input) || commands.some(({ action, attend }) => attend || action === 'another')) return { done: 0, heard: 0, messages: [] };
  }
  if (activities.isOpen && !board.wants(input) && (readAloudWish(input) || changesPage(parseInstruction(input, options).commands))) activities.showPage(); // the class has to see it
  rememberPage();
  if (options?.spoken) talked = [...talked.slice(-30), input];
  const forBoard = await board.take(input, { spoken: options?.spoken, isReading, isInstruction: (words) => parseInstruction(words, options).commands.some(({ action }) => action !== 'ignore') });
  if (forBoard) choice = null;
  if (forBoard) return { done: forBoard.done ? 1 : 0, drawn: forBoard.heard, heard: forBoard.heard && options?.spoken ? 0 : 1, messages: forBoard.message ? [forBoard.message] : forBoard.heard ? ['Added to the drawing.'] : [] };
  const asked = parseInstruction(input, options).commands;
  if (asked.some(({ action }) => action !== 'another')) choice = null;
  if (/\b(?:body|introduction|conclusion|paragraph)/i.test(input) || asked.some(({ action }) => action !== 'task' && action !== 'lookup' && action !== 'define')) {
    try { await doc.reading; } catch { return { done: 0, heard: asked.length, messages: asked.length ? ["I couldn't read the text in this PDF."] : [] }; }
    if (asked.length) for (const until = Date.now() + 25000; doc.unread.has(viewer.pageInView()) && Date.now() < until && doc === current;) await sleep(150);
    await viewer.settled();
  }
  if (doc !== current) return { done: 0, heard: 0, messages: [] };
  const wish = !asked.some(({ action }) => action === 'task') && readPrepWish(input);
  if (wish) { const { done, message } = await prep.prepare(wish); return { done: done ? 1 : 0, heard: 1, messages: [message].filter(Boolean) }; }
  const aloud = !board.isOpen && readAloudWish(current?.read ? withSections(input) : input);
  if (aloud) { await doc.reading; await viewer.settled(); const { done, message } = await readAloud(aloud, options); return { done: done ? 1 : 0, heard: 1, messages: [message] }; }
  const { text: words, message: missing, everywhere } = plainWords(input, options);
  noteParagraph(words);
  const { commands, message } = parseInstruction(words, options);
  if (!commands.length) return { done: 0, heard: 0, messages: message ? [message] : [] };
  if (missing) return { done: 0, heard: 1, messages: [missing] };
  if (doc !== current) return { done: 0, heard: 0, messages: [] };
  const results = [];
  for (const command of commands) {
    const here = current, had = marks;
    let result;
    for (let tries = 0; !result; tries += 1) {
      try { result = await actions[command.action]({ ...command, ...(commands.length === 1 && command.place && MAIN_IDEA.test(input) && { main: true }), ...(everywhere && { everywhere }), spoken: options?.spoken, before: options?.before }); } catch (error) {
        if (error !== MOVED) throw error;
        if (here !== current) return { done: 0, heard: 0, messages: [] };
        if (tries === 3) result = { message: 'I am still reading these pages. Please say that again in a moment.' };
      }
    }
    if (!result.ignore) results.push(result);
    viewer.checkLight();
    if (result.done && viewer.lit && (command.action === 'show' || marks !== had) && ['mark', 'markWords', 'markIdeas', 'markParts', 'markAnswer', 'show'].includes(command.action)) {
      const box = command.action === 'show' ? found?.boxes[0]?.[0] : marks.at(-1)?.boxes?.[0];
      if (box && !viewer.inLight(box)) viewer.light(null); // the lesson has moved on to another place
    }
    if (result.done && command.action === 'mark') markedAt = Date.now();
    if (result.done && !['undo', 'redo', 'recolor', 'task'].includes(command.action)) jumped = command.action !== 'page' && command.action !== 'back';
    if (here !== current && command.action !== 'open') break;
    if (command !== commands.at(-1)) await viewer.settled(); // "Go to the next page and highlight theory"
  }
  return { done: results.filter((r) => r.done).length, heard: results.length, messages: results.map((r) => r.message).filter(Boolean) };
}

function show({ done, messages }) {
  const picking = choice;
  done ? say(messages.join(' ')) : warn(messages.join(' '));
  if (picking && messages.length === 1) { choice = picking; $('next').hidden = $('class-another').hidden = false; $('all').hidden = !picking.all; }
}

/** The marks once an option is carried out. An answer takes the place of an earlier one. */
const apply = (before, { marks: added, replaces }) => [...before.filter((mark) => !replaces || mark.answer !== replaces), ...added];

function useNext() {
  const { options, before, word } = choice;
  choice.time = Date.now();
  choice.index = (choice.index + 1) % options.length;
  const option = options[choice.index];
  const next = apply(before, option);
  planNew(next);
  marks = choice.made.after = next;
  refresh();
  store();
  viewer.reveal(option.box);
  $('message').textContent = $('class-message').textContent = `${word} number ${choice.index + 1} of ${options.length}, on page ${option.page}.`;
}

function useAll() {
  const { options, before, made, word } = choice;
  const next = options.reduce(apply, before);
  planNew(next);
  marks = made.after = next;
  refresh();
  store();
  choice = null;
  say(`${word} all ${options.length} places.`);
}

// ---------- Asking before deleting ----------

function showAsk() {
  if (screen.isHidden) screen.show(); // the question has to be seen
  $('ask').hidden = !asks.length;
  if (asks.length && hidden) { hidden = null; refresh(); } // nothing is deleted unseen
  if (asks.length) $('ask-text').textContent = asks[0].question;
}
function answerAsk(yes) {
  const { marks: going, what, yes: act } = asks.shift();
  if (yes && act) { act(); say(`Deleted ${what}. You can undo this.`); } else yes ? change(marks.filter((mark) => !going.includes(mark)), `Deleted ${what}. You can undo this.`, `deleting ${what}`) : (refresh(), say('Kept.'));
  showAsk();
}
$('yes').onclick = () => answerAsk(true);
$('no').onclick = () => answerAsk(false);

// ---------- Meanings and synonyms ----------

const VAGUE = /^(?:do|make|get|go|be|have|take|give|put|set|run|work|thing|stuff|lick|come|let|bit|one)$/i;
/** A noun's nearest words are only what kind of thing it is, so they are left out. */
/** Everyday synonyms first. Rare ones, such as "darning needle" for "dragonfly", are left out. */
async function everyday(all, of) {
  const words = all.filter((word) => !word.toLowerCase().includes(of.toLowerCase()));
  if (!words.length) return [];
  const counts = await desktop.words.common(words.map((word) => [word.toLowerCase()]));
  // "Work" is no help beside "work out", and "do" beside nothing.
  const vague = (word) => VAGUE.test(word) || words.some((other) => other.toLowerCase().startsWith(`${word.toLowerCase()} `));
  return words.map((word, i) => ({ word, i, common: counts[i] ?? 0 })).filter(({ word, common }) => common >= 1 && !vague(word)).sort((a, b) => (b.common >= 5) - (a.common >= 5) || a.i - b.i).map(({ word }) => word);
}
const synonymsOf = ({ part, same, near }) => [...new Set([...same, ...(part === 'adjective' ? near : [])])];

let vocabulary = []; // the lists found in opened PDFs: [{id, name, classId, words}]
const vocabularyRead = desktop.vocabulary.read().then((saved) => { vocabulary = saved; });

async function keepVocabulary(doc) {
  await vocabularyRead; // or the saved lists would be written over
  const words = readVocabulary(doc.read.text);
  if (!words.length) return;
  vocabulary = [...vocabulary.filter((list) => list.id !== doc.id), { id: doc.id, name: doc.name, classId: doc.classId, words }];
  desktop.vocabulary.write(vocabulary);
}

/** What the class's own vocabulary lists say about a word. */
async function listedMeaning(word) {
  const forms = wordForms(await grammar(), word);
  const lists = [...vocabulary].sort((a, b) => (b.classId === current?.classId) - (a.classId === current?.classId));
  for (const list of lists) {
    const entry = list.words.find((item) => forms.includes(item.word.toLowerCase()));
    if (entry) return { ...entry, list: list.name };
  }
  return null;
}

async function showWord(word, wantsOpposite, writeIt, within) {
  askedWord = word;
  askedAt = Date.now();
  const read = current?.read;
  const area = within && read ? await holding(read, locatePlace(read, within)) : null;
  if (area?.message) return area;
  /** Where the word is. Asked for again, it is the next one on the page that has nothing written above it yet. */
  const find = (chosen) => {
    const { places: all, sure } = current?.read ? locateWords(current.read, { readings: [{ target: word }] }) : {};
    const places = all && sure ? all.filter(({ start, end }) => !area || area.places.some((range) => start >= range.start && end <= range.end)) : [];
    if (!places.length) return null;
    if (chosen) return places.find(({ start }) => start === chosen.start) ?? nearest(current.read, places);
    const sign = wantsOpposite ? '≠' : '=', page = pageOf(current.read, nearest(current.read, places));
    const free = writeIt ? places.filter((one) => { const [box] = boxesFor(current.read, one); return box.page === page && !marks.some((mark) => mark.by === placeKey(box) && mark.short?.startsWith(sign)); }) : [];
    return nearest(current.read, free.length ? free : places);
  };
  const place = find();
  if (area && !place) return { message: `I couldn't find “${shorten(word)}” in ${sayPosition(within.at)}.` };
  // Not on this page? Then its sentence on another page still tells which meaning is asked for.
  const other = place || !read ? null : locateWords(read, { readings: [{ target: word }], everywhere: true });
  const used = place ?? (other?.sure && other.places ? nearest(read, other.places) : null);
  const sentence = used && neighbour(read, used, 0, 'sentence');
  const senses = await define(word, sentence ? read.text.slice(sentence.start, sentence.end).replace(/\s+/g, ' ') : '', meanings);
  const around = sentence ? read.text.slice(sentence.start, sentence.end).replace(/\s+/g, ' ') : '';
  const small = SMALL_WORDS.get(word.toLowerCase());
  const known = prep.word([word.toLowerCase(), ...wordForms(await grammar(), word)], viewer.pageInView()) ?? (small && { synonym: small }); // what the teacher prepared
  const listed = await holding(read, listedMeaning(word));
  // The AI model's meaning is short and made for students. The dictionary is the backup.
  const asked = known?.meaning ? Promise.resolve(known.meaning) : aiIsOn() && (senses.length || listed) ? askMeaning(word, around) : Promise.resolve(null);
  const simple = await holding(read, Promise.race([asked, sleep(2500).then(() => null)])); // the lesson doesn't wait longer
  // Rare synonyms, such as "darning needle" for "dragonfly", only confuse students.
  const chipsFor = await holding(read, Promise.all(senses.slice(0, 4).map((sense) => everyday(synonymsOf(sense), word))));
  if (!senses.length && !listed && !known?.meaning && !known?.synonym) return lookUp(word);
  showAside('word', !writeIt);
  $('word-title').textContent = word;
  const write = (sign, text) => async () => {
    for (let tries = 0; tries < 4; tries += 1) {
      const now = find(place);
      if (!now) return warn(`“${word}” isn't in this PDF.`);
      try { return say(await noteByWord(now, `${sign} ${text}`, `${word} ${sign} ${text}`, (page) => `Wrote “${sign} ${text}” on page ${page}.`)); } catch (error) { if (error !== MOVED) throw error; }
    }
  };
  $('word-senses').replaceChildren(...senses.slice(0, 4).map(({ part, meaning, opposite }, i) => {
    const block = document.createElement('div');
    const text = document.createElement('p');
    text.append(Object.assign(document.createElement('span'), { className: 'part', textContent: `${part} ` }), meaning);
    const chips = document.createElement('div');
    chips.className = 'chips';
    const chip = (sign, other) => { const button = document.createElement('button'); button.textContent = `${sign} ${other}`; button.title = place ? 'Write this by the word' : ''; button.onclick = write(sign, other); return button; };
    chips.append(...chipsFor[i].slice(0, 6).map((other) => chip('=', other)), ...opposite.slice(0, 2).map((other) => chip('≠', other)));
    block.append(text, chips);
    return block;
  }));
  const showSimple = (words) => {
    const block = document.createElement('div'), chips = document.createElement('div');
    chips.className = 'chips';
    chips.append(Object.assign(document.createElement('button'), { textContent: `= ${words}`, title: place ? 'Write this by the word' : '', onclick: write('=', words) }));
    block.append(Object.assign(document.createElement('p'), { textContent: 'In simple words' }), chips);
    $('word-senses').prepend(block);
  };
  const taught = simple ?? known?.meaning ?? (listed?.english || senses[0]?.meaning.split(/;|\s\(/)[0].trim());
  if (taught) { learnt.set(word.toLowerCase(), taught); activities.meet([{ word: word.toLowerCase(), meaning: taught }]); }
  if (simple) showSimple(simple);
  else { const [shown] = $('word-senses').children; asked.then((words) => { if (words && shown && shown.parentElement === $('word-senses')) showSimple(words); }); }
  const against = senses.flatMap((sense) => sense.opposite)[0];
  if (writeIt === 'meaning' && place && (senses.length || simple)) {
    const short = simple ?? senses[0].meaning.split(/;|\s\(/)[0].trim();
    return { done: true, message: await noteByWord(place, `= ${short}`, `${word} = ${short}`, (page) => `Wrote what “${word}” means on page ${page}.`) };
  }
  if (writeIt && !wantsOpposite && place && known?.synonym) return { done: true, message: await noteByWord(place, `= ${known.synonym}`, `${word} = ${known.synonym}`, (page) => `Wrote “= ${known.synonym}” by “${word}” on page ${page}.`) };
  if (writeIt && place && senses.length) {
    // "Synonym for damp" while teaching: write the best one by the word. The others stay on the buttons.
    const best = wantsOpposite ? [against].filter(Boolean) : (await holding(read, Promise.all(senses.filter(({ part, fit }) => part === senses[0].part && !(fit < senses[0].fit - 0.12)).slice(0, 4).map((sense) => everyday(synonymsOf(sense), word))))).find((list) => list.length)?.slice(0, 2) ?? [];
    if (best.length) {
      const sign = wantsOpposite ? '≠' : '=', words = best.join(', ');
      return { done: true, message: await noteByWord(place, `${sign} ${words}`, `${word} ${sign} ${words}`, (page) => `Wrote “${sign} ${words}” by “${word}” on page ${page}.`) };
    }
  }
  if (writeIt && !wantsOpposite && !place && chipsFor.flat()[0]) return { done: true, message: `“${word}” is not on this page. It means about the same as “${chipsFor.flat().slice(0, 2).join('” or “')}”.` };
  if (writeIt && !wantsOpposite && senses.length) return { done: true, message: `I don't know an everyday synonym for “${word}”. It means ${simple ?? senses[0].meaning}.` };
  if (wantsOpposite) return { done: true, message: against ? `The opposite of ${word} is ${against}.` : `I don't know an opposite of ${word}.` };
  if (listed) {
    const block = document.createElement('div');
    const text = document.createElement('p');
    text.append(Object.assign(document.createElement('span'), { className: 'part', textContent: `${listed.list} ` }), listed.english);
    const chips = document.createElement('div');
    chips.className = 'chips';
    const button = document.createElement('button');
    button.textContent = `= ${listed.korean}`;
    button.onclick = write('=', listed.korean);
    chips.append(button);
    block.append(text, chips);
    $('word-senses').prepend(block);
    return { done: true, message: `${word}: ${known?.meaning || listed.english || listed.korean}` };
  }
  const [best] = senses;
  const others = chipsFor[0]?.slice(0, 3) ?? [];
  if (simple || known?.synonym) return { done: true, message: `${word}: ${simple ?? known.synonym}.` };
  return { done: true, message: others.length ? `${word}: ${others.join(', ')}.` : `${word}: ${best.meaning}.` };
}

// ---------- The list of marks ----------

function listMarks() {
  const names = { highlight: 'Highlight', underline: 'Underline', note: 'Note', pen: 'Drawing' };
  const sorted = [...marks].sort((a, b) => pagesOf(a)[0] - pagesOf(b)[0] || (a.start ?? 1e12) - (b.start ?? 1e12));
  $('marks-list').replaceChildren(...sorted.map((mark) => {
    const button = document.createElement('button');
    button.style.setProperty('--mark', mark.color);
    button.append(mark.text ? shorten(mark.text) : names[mark.type], Object.assign(document.createElement('span'), { className: 'detail', textContent: `${mark.shape === 'circle' ? 'Circle' : names[mark.type]}, page ${current.read ? nameOfPage(current.read, pagesOf(mark)[0]) : pagesOf(mark)[0]}` }));
    button.onclick = () => viewer.goToMark(mark);
    const item = document.createElement('li');
    item.append(button);
    return item;
  }));
  if (!sorted.length) $('marks-list').textContent = 'No marks yet.';
  $('marks-copy').disabled = !sorted.length;
  $('marks-hide').disabled = !sorted.length;
  $('marks-hide').textContent = hidden ? 'Show' : 'Hide';
  $('marks-hide').setAttribute('aria-pressed', Boolean(hidden));
}
$('show-marks').onclick = () => {
  if (!$('marks').hidden) return closePanel('marks')();
  $('panel').hidden = $('marks').hidden = false;
  viewer.fit();
  listMarks();
};
$('marks-hide').onclick = () => say(hideMarks(hidden ? null : 'all').message);
draggable($('key'));
$('marks-copy').onclick = async () => {
  const lines = [...marks].filter((mark) => mark.text).sort((a, b) => pagesOf(a)[0] - pagesOf(b)[0]).map((mark) => `Page ${nameOfPage(current.read, pagesOf(mark)[0])}: ${mark.text.replace(/\s+/g, ' ')}`);
  await desktop.copy(lines.join('\n'));
  say(`Copied ${plural(lines.length, 'mark')}.`);
};

// ---------- Find ----------

function closeFind() {
  if ($('find').hidden) return;
  $('find').hidden = true;
  found = null;
  refresh();
}
function openFind() { if (current) { activities.showPage(); $('find').hidden = false; $('find-text').select(); search(); } }
function search() {
  const text = $('find-text').value.trim();
  const words = text.split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  const places = text && current.read ? [...current.read.text.matchAll(new RegExp(words, 'giu'))].slice(0, 500).map((match) => ({ start: match.index, end: match.index + match[0].length })) : [];
  const here = viewer.pageInView();
  found = places.length ? { text, places, boxes: places.map((place) => boxesFor(current.read, place)), index: Math.max(0, places.findIndex((place) => pageOf(current.read, place) >= here)) } : null;
  $('find-count').textContent = !text ? '' : places.length ? `${found.index + 1} of ${places.length}` : 'Not found';
  refresh();
  if (found) viewer.reveal(found.boxes[found.index][0]);
}
function findStep(by) {
  if (!found || found.text !== $('find-text').value.trim()) return search();
  found.index = (found.index + by + found.places.length) % found.places.length;
  $('find-count').textContent = `${found.index + 1} of ${found.places.length}`;
  refresh();
  viewer.reveal(found.boxes[found.index][0]);
}
$('find-text').oninput = search;
$('find').onsubmit = (event) => { event.preventDefault(); findStep(1); };
$('find-back').onclick = () => findStep(-1);
$('find-close').onclick = closeFind;
$('show-find').onclick = openFind;

// ---------- Class view: only the page, for the class to see ----------

async function enterClassView() {
  if (!current || document.body.classList.contains('class-view')) return;
  document.body.classList.add('class-view');
  if ($('more').matches(':popover-open')) $('more').hidePopover();
  delete document.body.dataset.aside; // looked up before class
  $('class-bar').hidden = false;
  await desktop.fullScreen(true);
  await sleep(300);
  viewer.fillWidth();
  $('class-leave').focus({ preventScroll: true });
}
function leaveClassView() {
  if (!document.body.classList.contains('class-view')) return;
  document.body.classList.remove('class-view');
  viewer.usual = null; // that size was for the whole screen
  $('class-bar').hidden = true;
  desktop.fullScreen(false);
  setTimeout(() => current && viewer.fit(), 300);
}
$('class-view').onclick = enterClassView;
$('class-leave').onclick = leaveClassView;
$('class-undo').onclick = () => undo();
$('class-another').onclick = () => useNext();
desktop.onLeftFullScreen(leaveClassView);

// ---------- Homework and tasks ----------

const taskList = createTaskList({
  remember: (added) => history.add(added),
  show() {
    if (!$('tasks').hidden) return closePanel('tasks')();
    $('panel').hidden = $('tasks').hidden = false;
    if (current) viewer.fit();
  },
});

// ---------- Looking things up ----------

/** Shows a part of the side panel at its top. In class view there is no panel, so it opens beside the page for as long as it is of use. */
let leavingAside;
function showAside(id, forClass) {
  $('panel').hidden = $(id).hidden = false;
  $('panel').scrollTop = 0;
  if (forClass) {
    document.body.dataset.aside = id;
    clearTimeout(leavingAside);
    leavingAside = setTimeout(() => { if (document.body.classList.contains('class-view')) closeAside(); }, 90000);
  }
  document.body.classList.contains('class-view') ? makeRoom() : viewer.fit();
}
function closeAside() {
  clearTimeout(leavingAside);
  const id = document.body.dataset.aside;
  if (!id) return false;
  delete document.body.dataset.aside;
  closePanel(id)();
  makeRoom();
  return true;
}
const CLOSE_ASIDE = /^\W*(?:(?:okay|ok|now|please|can\s+you|you\s+can|let[’']?s)[\s,]+)*(?:(?:close|hide)\s+(?:it|that|this|the\s+(?:word|picture|article))|(?:close|hide|remove|clear)\s+the\s+(?:side(?:\s*bar)?|panel|look\s?up|information|info|definition|meaning))(?:[\s,]+(?:please|now|again))*\W*$/i;
/** The page gives way to what stands beside it, and gets its old size back afterwards. */
const makeRoom = () => { if (current && viewer.pages.length) viewer.makeRoom(!$('board').hidden || $('card').matches('.docked:not([hidden])') || (document.body.classList.contains('class-view') && Boolean(document.body.dataset.aside))); };

async function lookUp(topic) {
  showAside('lookup', true);
  $('lookup-title').textContent = topic[0].toUpperCase() + topic.slice(1);
  $('lookup-results').textContent = 'Looking…';
  const link = (text, url) => {
    const button = document.createElement('button');
    button.className = 'link';
    button.textContent = text;
    button.onclick = () => desktop.openLink(url);
    return button;
  };
  const search = link('Search the web in my browser', `https://www.google.com/search?q=${encodeURIComponent(topic)}`);
  // On slow internet the lesson goes on, and the answer comes when it comes.
  const showing = showLookup(topic, desktop.lookup(topic), search, link);
  return Promise.race([showing, sleep(2500).then(() => ({ done: true, message: `Looking up “${shorten(topic)}”…` }))]);
}

let looking = 0;
async function showLookup(topic, asked, search, link) {
  const mine = ++looking;
  let results = null;
  try { results = await asked; } catch { /* said below */ }
  if (mine !== looking) return { done: true, message: '' }; // something else was looked up since
  if (!results) {
    $('lookup-results').replaceChildren("I couldn't reach Wikipedia. Check the internet connection. ", search);
    return { message: `I couldn't look up “${shorten(topic)}”.` };
  }
  $('lookup-results').replaceChildren(...results.slice(0, 3).map(({ title, text, url, picture }) => {
    const article = document.createElement('article');
    if (picture) { const image = document.createElement('img'); image.src = picture; image.alt = title; article.append(image); }
    const heading = document.createElement('h3');
    heading.textContent = title;
    const body = document.createElement('p');
    body.textContent = text;
    article.append(heading, body, link('Read on Wikipedia', url));
    return article;
  }), Object.assign(document.createElement('p'), { textContent: results.length ? '' : 'Wikipedia has nothing on that. ' }), search);
  return results.length ? { done: true, message: `Looked up “${shorten(topic)}”.` } : { message: `I found nothing on “${shorten(topic)}”.` };
}

// ---------- Listening ----------

let unfinished = null; // an instruction that may carry on after a pause: {text, time, item}
let turn = Promise.resolve();

let shownLevel = 0;
let taughtPage = null, teaching = null;
/** The prepared words of a page that is taught, not only passed by, come back in later lessons. */
function noteTaught() {
  const here = current && `${current.name}:${viewer.pageInView()}`;
  if (here && here === taughtPage) activities.meet(prep.taught(viewer.pageInView()));
  taughtPage = here;
}
const listener = new Listener({
  onState(state) {
    listenedAt = state === 'off' ? Date.now() : 0;
    $('listen').setAttribute('aria-pressed', state === 'on');
    $('listen').disabled = state === 'starting';
    if (state !== 'on') { $('command').classList.remove('heard'); $('command').placeholder = usualHint; }
    $('class-dot').classList.toggle('on', state === 'on');
    $('listen-label').textContent = { off: 'Listen', starting: 'Starting…', on: 'Listening' }[state];
    if (state === 'starting') { desktop.speech.teacher(chosenTeacher() ?? null); ownVoice.listening(); } // before any sound arrives
    if (state === 'off') { follower.rest(); clearInterval(teaching); teaching = null; }
    if (state === 'on') teaching ??= setInterval(noteTaught, 30000);
    if (state === 'on') { hearSoFar(); unfinished = null; showMicrophones(); say('Listening. I act when I hear an instruction.'); }
  },
  onLevel(level) {
    if (document.hidden || Math.abs(level - shownLevel) < 0.03) return; // drawing it for nothing costs power all lesson long
    shownLevel = level;
    $('level').style.setProperty('--loud', level.toFixed(2));
  },
  onSpeaking(yes) { if (yes) used(); },
  onCaption(text, sure) { if (!current || reader.talking) return; if (sure) screen.caption(text, true); // the class sees only what is surely the teacher's
    if (!$('board').classList.contains('full')) follower.hear(text, false); },
  onHeard(heard) {
    // The microphone hears the reading voice too.
    if (reader.talking) { if (reader.on && !reader.paused) { const did = reader.control(heard.text); if (did) say(did); return; } if (reader.isOwn(heard.text)) return; }
    if (heard.teacher === true && current) screen.caption(heard.text);
    if (heard.teacher && current && !$('board').classList.contains('full')) {
      try { // whatever goes wrong here, the words still count as an instruction
        if ((isInstruction(heard.text) || readAloudWish(heard.text)) && !isReading(heard.text, true)) follower.rest(); // the page is needed for its mark
        else follower.hear(heard.text, true, () => isReading(heard.text));
      } catch (error) { console.error(error); }
    }
    turn = turn.then(() => respond(heard)).catch((error) => console.error(error));
  },
  onProgress({ step: stage, part }) {
    $('speech-progress').value = stage === 'download' ? part * 0.8 : 0.8 + part * 0.2;
    $('speech-setup-text').textContent = stage === 'download' ? `Downloading… ${Math.round(part * 100)}%` : 'Unpacking. This takes a minute or two.';
  },
  onFetched() { fetchingSpeech = false; $('speech-setup').close(); listener.start($('microphone').value); },
  onFetchFailed(message) {
    fetchingSpeech = false;
    $('speech-setup-text').textContent = `That didn't work. ${message}`;
    $('speech-progress').hidden = true;
    $('speech-download').disabled = false;
  },
  onLearning(part) { $('learn-progress').value = part; },
  onLearned(voice) {
    const added = { id: newId(), name: $('learn-name').value.trim(), voice };
    learning = false;
    teachers = { chosen: added.id, list: [...teachers.list, added] };
    keepTeachers();
    $('learn-voice').close();
    say(`I know your voice now, ${added.name}, and will only act on it.`);
  },
  onCorrected({ id, usual, ease }) {
    teachers.list = teachers.list.map((t) => (t.id === id ? { ...t, usual, ease } : t));
    desktop.teachers.write(teachers);
  },
  onProblem(text) {
    if ($('learn-voice').open) $('learn-voice').close();
    warn(text);
  },
});

// ---------- Whose voice to act on ----------

let teachers = { chosen: null, list: [] };
let learning = false;
const chosenTeacher = () => teachers.list.find((t) => t.id === teachers.chosen);

function keepTeachers() {
  desktop.teachers.write(teachers);
  showTeachers();
}

function showTeachers() {
  desktop.speech.teacher(chosenTeacher() ?? null);
  $('teacher').replaceChildren(
    new Option("Anyone's voice", ''), ...teachers.list.map(({ id, name }) => new Option(`Only ${name}`, id)), new Option('Learn my voice…', 'learn'));
  $('teacher').value = teachers.chosen ?? '';
  $('forget-teacher').hidden = !chosenTeacher();
  ownVoice.teacherChanged();
}

$('teacher').onchange = () => {
  if ($('teacher').value !== 'learn') { teachers.chosen = $('teacher').value || null; return keepTeachers(); }
  showTeachers();
  $('learn-text').textContent = 'Press Start, then talk as you do in class, with other people as quiet as possible. It takes about 20 seconds of speech. Your voice is kept only on this computer.';
  $('learn-name').value = '';
  $('learn-name-row').hidden = $('learn-start').hidden = false;
  $('learn-progress').hidden = true;
  $('learn-voice').showModal();
};
$('learn-form').onsubmit = (event) => {
  event.preventDefault();
  if (!$('learn-name').value.trim()) return;
  learning = true;
  $('learn-text').textContent = 'Listening. Keep talking until the bar is full.';
  $('learn-name-row').hidden = $('learn-start').hidden = true;
  $('learn-progress').value = 0;
  $('learn-progress').hidden = false;
  desktop.speech.learn(true);
  listener.start($('microphone').value);
};
$('learn-cancel').onclick = () => $('learn-voice').close();
$('learn-voice').onclose = () => { if (learning) { learning = false; desktop.speech.learn(false); } };
$('forget-teacher').onclick = () => {
  const { name, id } = chosenTeacher();
  teachers = { chosen: null, list: teachers.list.filter((t) => t.id !== teachers.chosen) };
  keepTeachers();
  ownVoice.teacherChanged(id);
  say(`Forgot ${name}'s voice. I act on anyone's voice now.`);
};
desktop.teachers.read().then((saved) => { teachers = saved; showTeachers(); });

let lastSaid = null; // {text, time}: what anyone said before this, for "write that down"

const timer = createTimer({ $, isAlone: () => !board.busy });
const screen = createScreen({ $, onChange: (on) => { $('toggle-captions').setAttribute('aria-pressed', on); hearSoFar(); }, knowsTeacher: () => Boolean(chosenTeacher()), isAsking: () => asks.length > 0 });
$('toggle-captions').onclick = () => say(screen.toggleCaptions());
$('start-watch').onclick = () => say(timer.watch());
$('viewer').after($('card')); // beside the page, so that it covers nothing
/** The words so far of a sentence are worked out only while something needs them. */
const hearSoFar = () => desktop.speech.captions({ on: screen.hasCaptions || follower.listens, anyone: follower.listens });
const follower = createFollower({
  viewer, listen: () => hearSoFar(), source: () => ({ read: current?.read, pages: viewer.pagesShown().join() }),
  /** The words of the pages on the screen, each with where its printed line begins. */
  wordsOf() {
    const read = current?.read;
    if (!read) return [];
    const shown = viewer.pagesShown().sort((a, b) => a - b);
    return [...shown, shown.at(-1) + 1].filter((page) => read.pages[page - 1]).flatMap((page) => linesOf(read, read.pages[page - 1]).flatMap((line) => wordsIn(read.text, line).map((word) => ({ ...word, line: line.start, page }))));
  },
  boxOf: (start, end) => current?.read && boxesFor(current.read, { start, end }).at(-1),
});

const ownVoice = createOwnVoice({ $, desktop, say, knowsTeacher: () => Boolean(chosenTeacher()) });
ownVoice.refresh();
ownVoice.onTry(() => reader.start([{ text: 'This is how I sound when I read a page to your class.' }]));
let talkOver = null;
const reader = createReader({
  $, own: ownVoice,
  /** The microphone hears the reading too, and with the teacher's voice nobody could tell. Its last words come a little later. */
  onTalk(on) { clearTimeout(talkOver); if (on) desktop.speech.reading(true); else talkOver = setTimeout(() => desktop.speech.reading(false), 2500); },
  show: (sentence) => showSentence(sentence),
});

function openPrep() { $('panel').hidden = $('prep').hidden = false; viewer.fit(); }
/** The paragraphs of a page's passage: no tasks. */
const passageOf = (read, page) => countedParagraphs(read.text, read.pages[page - 1]).filter(({ start, end }) => !TASK.test(read.text.slice(start, end)));
/** An easy meaning and an everyday synonym, from the AI model if it is there. */
async function easyMeaning(word, sentence) {
  const senses = await define(word, sentence, meanings);
  const simple = aiIsOn() ? await askMeaning(word, sentence) : null;
  const [synonym] = senses.length ? await everyday(synonymsOf(senses[0]), word) : [];
  return { forms: wordForms(await grammar(), word), meaning: simple ?? senses[0]?.meaning.split(/;|\s\(/)[0].trim() ?? '', synonym: synonym ?? '' };
}
const sentenceOf = (read, place) => { const around = neighbour(read, place, 0, 'sentence'); return around ? read.text.slice(around.start, around.end).replace(/\s+/g, ' ') : ''; };
const PREPARED = 8; // key words for a page
const EASY = 40; // words this common are known to the class
const KEY_WORDS = /\b(?:key\s*words?|vocabulary|word\s+(?:list|bank|box)|new\s+words)\s*[:：]\s*(?<list>[^\n]+(?:\n(?!\n)[^\n]+)?)/i;
const prep = createPrep({
  $, desktop, say, warn, open: openPrep,
  pdf: () => current?.id, here: () => viewer.pageInView(),
  pagesNamed: (number) => pagesNamed(current.read, number), nameOfPage: (page) => nameOfPage(current?.read, page),
  showIdea(page, text) {
    const at = current.read.text.indexOf(text, current.read.pages[page - 1].start);
    if (at < 0) return;
    const boxes = boxesFor(current.read, { start: at, end: at + text.length });
    viewer.reveal(boxes[0]);
    pointAt([boxes]);
  },
  async meaningOf(word, page) {
    const { read } = current;
    const at = read.text.toLowerCase().indexOf(word.toLowerCase(), read.pages[page - 1].start);
    return easyMeaning(word, at < 0 ? '' : sentenceOf(read, { start: at, end: at + word.length }));
  },
  async suggest(page) {
    const doc = current;
    await doc.reading;
    for (const until = Date.now() + 60000; doc.unread.has(page) && Date.now() < until && doc === current;) await sleep(200); // a scan
    warmAi();
    if ((await desktop.ai.status()).ready) for (const until = Date.now() + 30000; !aiIsOn() && Date.now() < until && doc === current;) await sleep(200);
    const words = await Array.fromAsync(suggestWords(doc, page));
    if (doc !== current) return null;
    const { read } = doc, parts = passageOf(read, page);
    const ideas = [];
    for (const part of parts) {
      if (unitsOf(read.text, part, 'sentence').length < 2) continue;
      const options = (await meanings.mainIdeas(read.text, part)).map(({ start, end }) => read.text.slice(start, end));
      if (options.length) ideas.push({ text: options[0], options, ok: false });
    }
    return { words, ideas };
  },
});
/** The words of a page that are worth learning, without their meanings. */
async function chooseWords({ read }, page) {
  const parts = passageOf(read, page);
  const rare = (await Promise.all(parts.map((part) => rareWords(read.text, part)))).flat();
  const key = (await Promise.all(parts.map((part) => keyWords(read.text, part, meanings)))).flat().sort((x, y) => y.fit - x.fit);
  // The book may name its key words itself. After those come words that students may not know: no "walk" or "school".
  const nlp = await grammar(), whole = read.text.slice(read.pages[page - 1].start, read.pages[page - 1].end);
  const named = (whole.match(KEY_WORDS)?.groups.list ?? '').split(/[,;•·∙・|/]/).map((word) => word.replace(/\s+/g, ' ').trim()).filter((word) => /^\p{L}[\p{L}' -]{1,30}$/u.test(word)).slice(0, PREPARED);
  const counts = await desktop.words.common(key.map((word) => word.forms));
  const others = [...rare, ...key.filter((word, i) => (counts[i] ?? 0) <= EASY)].map(({ start, end, forms }) => ({ word: read.text.slice(start, end).toLowerCase(), forms, start, end }));
  const chosen = [];
  for (const one of [...named.map((word) => ({ word, forms: wordForms(nlp, word) })), ...others]) {
    if (chosen.length < PREPARED && !chosen.some((old) => old.forms.some((form) => one.forms.includes(form)))) chosen.push(one);
  }
  return chosen;
}
/** Words of a page that students may not know, one by one, each with an easy meaning. Stops if the PDF is closed. */
async function* suggestWords(doc, page, chosen) {
  const { read } = doc, parts = passageOf(read, page);
  chosen ??= await chooseWords(doc, page);
  for (const { word, forms, start, end } of chosen) {
    if (doc !== current) return;
    const at = start === undefined ? parts.map((part) => read.text.slice(part.start, part.end).toLowerCase().indexOf(word.toLowerCase()) + part.start).find((place, i) => place >= parts[i].start) : start;
    yield { word, ...await easyMeaning(word, at === undefined ? '' : sentenceOf(read, { start: at, end: end ?? at + word.length })), forms, ok: false };
  }
}
/** The main idea that the teacher ticked for a paragraph, or null. */
function preparedIdea(read, part) {
  for (const text of prep.ideas(pageOf(read, part))) { const at = read.text.indexOf(text, part.start); if (at >= part.start && at + text.length <= part.end) return { start: at, end: at + text.length }; }
  return null;
}
/** The key words that the teacher ticked, in a stretch of text. */
function preparedWords(read, range) {
  // First in the passage: the book may list its key words above it.
  const parts = [...passageOf(read, pageOf(read, range)).filter((part) => part.start >= range.start && part.end <= range.end), range];
  return prep.words(pageOf(read, range)).map((word) => {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'iu');
    for (const part of parts) { const hit = read.text.slice(part.start, part.end).match(pattern); if (hit) return { start: part.start + hit.index, end: part.start + hit.index + hit[0].length }; }
    return null;
  }).filter(Boolean).sort((x, y) => x.start - y.start);
}

/** The places that are meant by "paragraph two", "this page" or "it", or a message if there are none. */
async function placesSaid(what, options) {
  const { read } = current;
  const page = viewer.pageInView();
  const message = "I couldn't find that part on this page.";
  if (/^(?:(?:it|this|that)|(?:the|this|that)\s+(?:whole\s+)?(?:page|passage|text|story|article|essay|reading))$/i.test(what)) {
    const last = /^(?:it|this|that)$/i.test(what) && rangeOf(lastMarked()), here = talkedAbout?.page === page && /^(?:it|this|that)$/i.test(what);
    const again = reader.last;
    return { places: /^(?:it|that)$/i.test(what) && again && viewer.pagesShown().includes(pageOf(read, again)) ? [again] : last ? [last] : here ? countedParagraphs(read.text, read.pages[page - 1]).slice(talkedAbout.index, talkedAbout.index + 1) : passageOf(read, page), message };
  }
  const { text, message: missing } = plainWords(`highlight ${what}`, options);
  noteParagraph(what);
  const [command] = parseInstruction(text).commands;
  if (missing) return { message: missing };
  if (!command?.place) return { message };
  const located = await holding(read, locatePlace(read, command.place));
  return { places: located.places, message: located.message ?? message };
}
const sentencesIn = (read, places) => places.flatMap((place) => { const inside = unitsOf(read.text, place, 'sentence'); return inside.length ? inside : [place]; })
  .map(({ start, end }) => ({ start, end, text: read.text.slice(start, end), boxes: boxesFor(read, { start, end }) })).filter(({ text, boxes }) => /\p{L}/u.test(text) && boxes.length);

/** Reads a place aloud: "paragraph two", "this page", "it". */
async function readAloud(what, options) {
  const { places, message } = await placesSaid(what, options);
  // Whole sentences, except where only a line or a title was asked for.
  const sentences = sentencesIn(current.read, places ?? []);
  if (!sentences.length) return { done: false, message };
  viewer.light(null);
  if (!await reader.start(sentences)) return { done: false, message: 'Windows has no English voice yet. Add one in Settings > Time & language > Speech, then open Class Assistant again.' };
  return { done: true, message: 'Reading aloud. Say “stop” or press Esc to end it.' };
}

// ---------- Activities ----------

/** Waits until the page on the screen can be used: a scan takes a while to read. */
async function readHere(doc) {
  await doc.reading;
  for (const until = Date.now() + 25000; doc.unread.has(viewer.pageInView()) && Date.now() < until && doc === current;) await sleep(150);
}
const learnt = new Map(); // words whose meaning the class asked for: word to meaning
/** Shows a sentence on the page until something else is shown. */
function showSentence(sentence, covered) {
  clearTimeout(pointing);
  found = sentence?.boxes && { places: [sentence.boxes], boxes: [sentence.boxes], index: 0 };
  refresh();
  if (sentence?.boxes) viewer.reveal(sentence.boxes[0], covered);
}
/** The pairs, and what the dictionary knows about their words: "big" and "large" say the same. */
async function withWords(pairs) {
  const nlp = await grammar(), words = [...new Set((pairs ?? []).flatMap(({ right, wrong }) => `${right} ${wrong}`.toLowerCase().match(/\p{L}{3,}/gu) ?? []))];
  const found = await desktop.words.lookAll(words.map((word) => wordForms(nlp, word)));
  const all = (senses, kinds) => new Set(senses.flatMap((sense) => kinds.flatMap((kind) => sense[kind])));
  return { pairs, known: new Map(words.map((word, i) => {
    const same = all(found[i], ['same', 'near']);
    for (const [, thing] of found[i].slice(0, 2).flatMap(({ part, meaning }) => (part === 'noun' ? [meaning.toLowerCase().match(/^(?:an?|any|the)\s+(?:\w+\s+)?(\p{L}+)\s+(?:that|which|who|with|of|cultivated|having|used)\b/u) ?? []] : []))) if (thing) same.add(thing); // "a plant cultivated for its blooms"
    return [word, { same, opposite: all(found[i], ['opposite']) }];
  })) };
}
/** A small drawing of what a question is about, or null. It is chosen from the question alone, so it can't show the answer. */
let drawings = null;
function drawingFor(question) {
  if (!drawings) { drawings = {}; import('./drawings.mjs').then(({ DRAWINGS }) => { drawings = DRAWINGS; }).catch(console.error); }
  const art = question && drawings[pictureFor(question)];
  return art ? Object.assign(new Image(), { alt: '', src: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">${art}</svg>`)}` }) : null;
}
// An activity lies over the pages alone, so that what stands beside them can still be used. Without pages, as beside a full board, it takes the whole place.
new ResizeObserver(() => {
  const { offsetLeft, offsetWidth } = $('viewer'), there = offsetWidth > 80;
  $('middle').style.setProperty('--pages-left', there ? `${offsetLeft}px` : '0px');
  $('middle').style.setProperty('--pages-width', there ? `${offsetWidth}px` : '100%');
}).observe($('viewer'));
const activities = createActivities({
  $, desktop, say, warn, onDock() {
    // Each new size draws the pages again, so under a full card they stay as they are until it closes.
    if (viewer.usual && !$('card').hidden) return $('card').matches('.docked') ? viewer.fit() : undefined;
    makeRoom();
  }, picture: drawingFor, point(sentence) {
    if (!current) return;
    const card = $('card').getBoundingClientRect(), pages = $('viewer').getBoundingClientRect();
    showSentence(sentence, !$('card').matches('.docked') && card.top > pages.top + 160 ? Math.max(0, pages.bottom - card.top) : 0);
  },
  classId: () => current?.classId ?? '',
  open() { $('panel').hidden = $('activities').hidden = false; $('activities').scrollIntoView({ block: 'start' }); viewer.fit(); },
  async passage(what, options) {
    const doc = current;
    await readHere(doc);
    await viewer.settled();
    if (doc !== current) return { message: '' };
    const page = viewer.pageInView(), { read } = doc;
    // "Ask them a question": about the paragraph that is being talked about, or the whole passage.
    const recent = !what && talkedAbout?.page === page && Date.now() - talkedAbout.time < 180000;
    const { places, message } = recent ? { places: [countedParagraphs(read.text, read.pages[page - 1])[talkedAbout.index]].filter(Boolean) } : await placesSaid(what ?? 'this passage', options);
    // A few marked words are too little to ask about: then the paragraph around them.
    const whole = (places ?? []).map((place) => (unitsOf(read.text, place, 'sentence').length > 1 ? place : neighbour(read, place, 0, 'paragraph') ?? place));
    const sentences = sentencesIn(read, whole).map((one) => ({ ...one, text: one.text.replace(/-\n(?=\p{Ll})/gu, '').replace(/\s+/g, ' ').trim() }));
    const nth = whole.length === 1 ? countedParagraphs(read.text, read.pages[pageOf(read, whole[0]) - 1]).findIndex(({ start }) => start === whole[0].start) + 1 : 0;
    return { sentences, message: message ?? '', name: nth ? `paragraph ${nth}` : 'the passage', still: () => doc === current && doc.read === read && viewer.pageInView() === page };
  },
  async write(sentences, some, level) {
    warmAi();
    // An easy answer is short, and stands in one sentence just like that.
    const good = (made) => checkQuestions(made, sentences).filter(({ answer, sentence }) => level !== 1 || (answer.split(' ').length <= 8 && sentences[sentence].toLowerCase().includes(answer.toLowerCase())));
    return aiIsOn() ? good(await askQuestions(sentences.join(' '), (made) => some(good(made)), level)) : [];
  },
  async choices(sentences, some) {
    warmAi();
    return aiIsOn() ? checkChoices(await askChoices(sentences.join(' '), (made) => some(checkChoices(made, sentences))), sentences) : [];
  },
  async yesNo(sentences) {
    if (!aiIsOn() || sentences.length < 3) return [];
    const { pairs, known } = await withWords(await askPairs('', sentences.join(' ')));
    return guessesFrom(checkPairs(pairs, sentences, known)).map(asQuestion);
  },
  prepared: () => prep.learned(viewer.pageInView()),
  /** Without the AI model: a sentence of the passage with a word left out. */
  async gaps(sentences) {
    const { read } = current, range = { start: sentences[0].start, end: sentences.at(-1).end };
    const key = await keyWords(read.text, range, meanings), used = new Set();
    return mix(key).flatMap(({ start, end }) => {
      const at = sentences.findIndex((one) => one.start <= start && one.end >= end), word = read.text.slice(start, end);
      if (at < 0 || used.has(at) || /\s/.test(word) || sentences[at].text.split(' ').length > 32) return [];
      used.add(at);
      const question = sentences[at].text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'gu'), '______');
      return question.includes('______') ? [{ question, answer: word, sentence: at, gap: true, others: [...new Set(key.map((one) => read.text.slice(one.start, one.end).toLowerCase()))].filter((one) => !/\s/.test(one)) }] : [];
    });
  },
  /** The questions printed on this page. What the teacher wrote as the answer comes before what the passage says. */
  async* printed() {
    const doc = current, { read } = doc;
    await readHere(doc);
    await viewer.settled();
    const here = viewer.pageInView(), blocks = passageFor(read, here);
    if (!blocks.length) return;
    for (const question of questionsIn(read).filter(({ page }) => page === here)) {
      const { words, choices } = questionWords(read, question);
      if (words.split(' ').length < 3 || !(/\?/.test(words) || choices) || blocks.some(({ start, end }) => question.start >= start && question.start < end)) continue;
      const [place] = await think(read, blocks, { said: askedFor(words, choices), like: words });
      if (doc !== current || doc.read !== read) return;
      const written = marks.find((mark) => mark.answer === `${here}:${question.number}` && mark.text)?.text;
      if (place || written) yield { question: words, choices, answer: written ?? `${place.told ? 'Look here' : 'Maybe here'}: ${inQuotes(read.text.slice(place.start, place.end).replace(/\s+/g, ' '))}`, place: place && { ...place, boxes: boxesFor(read, place) } };
    }
  },
  /** What the choices of a quiz can be, and then the words that were prepared and asked about, one by one. Too few? Then harder words of this page as well. */
  async* words() {
    const doc = current, page = viewer.pageInView();
    await readHere(doc);
    const seen = new Set();
    const good = ({ word, meaning }) => {
      if (!word || !meaning || seen.has(word.toLowerCase()) || new RegExp(`\\b${word.replace(/[^\p{L}\p{N} ]/gu, '.')}`, 'iu').test(meaning)) return [];
      seen.add(word.toLowerCase());
      return [{ word: word.toLowerCase(), meaning: meaning[0].toUpperCase() + meaning.slice(1) }];
    };
    const known = mix([...prep.learned(page), ...[...learnt].map(([word, meaning]) => ({ word, meaning }))].flatMap(good));
    const key = (await Promise.all(passageOf(doc.read, page).map((part) => keyWords(doc.read.text, part, meanings)))).flat();
    const kept = (doc.suggested ??= new Map()).get(page), found = [];
    const chosen = known.length >= 4 ? [] : kept ?? await chooseWords(doc, page);
    yield { others: [...[...known, ...chosen].map(({ word }) => word.toLowerCase()), ...key.map(({ start, end }) => doc.read.text.slice(start, end).toLowerCase())] };
    yield* known;
    if (known.length >= 4) return;
    for await (const one of kept ?? suggestWords(doc, page, chosen)) { found.push(one); yield* good(one); }
    if (doc === current && found.length) doc.suggested.set(page, found);
  },
});
draggable($('timer'));

let lastLine = null; // what was heard last, for the list of things to test
const mistakes = createMistakes({ desktop, $, say });
async function respond({ id, text, teacher }) {
  if (!current) return;
  const before = lastSaid && Date.now() - lastSaid.time < 60000 ? lastSaid.text : null;
  if (!teacher || text.split(/\s+/).length > 2) lastSaid = { text: tidyAnswer(text), time: Date.now() };
  const item = document.createElement('li');
  const outcome = document.createElement('span');
  outcome.className = 'outcome';
  const said = document.createElement('span');
  said.textContent = text;
  item.append(said, outcome);
  $('heard-list').prepend(item);
  const line = { id: newId(), time: Date.now(), said: text, did: '', pages: viewer.pagesShown(), pdf: current.name, made: [], finished: null };
  mistakes.add(item, line);
  /** Carries it out, and remembers for the "Mistake" button what came of it. */
  const act = () => {
    lastLine = line;
    showSaid(text);
    const had = new Set(marks.map(({ id: mark }) => mark));
    return (line.finished = follow(text, item, outcome, before).catch((error) => { console.error(error); }).then(() => {
      line.did = outcome.textContent;
      line.made = marks.filter((mark) => !had.has(mark.id)).slice(0, 20).map((mark) => ({ type: mark.type, page: pagesOf(mark)[0], text: (mark.text ?? '').slice(0, 200) }));
    }));
  };
  while ($('heard-list').children.length > 200) $('heard-list').lastChild.remove();
  // Not sure whose voice: an instruction is the teacher's, and so are the words it was waiting for. Other talk is left alone.
  if (teacher === true || (teacher === 'maybe' && await isMeant(text))) return act();
  // Two words are too few to know a voice by, and "that's it" only ends the teacher's own explanation.
  if ((board.busy === 'explain' && text.split(/\s+/).length <= 4 && isStop(text)) || (text.split(/\s+/).length <= 5 && board.goesOn(text))) return act();
  item.className = 'other';
  outcome.textContent = 'Someone else. ';
  line.did = 'Nothing, because it sounded like someone else';
  const fix = document.createElement('button');
  fix.className = 'was-me';
  fix.textContent = 'That was me';
  fix.title = 'Do what this line says, and know my voice better';
  fix.onclick = () => {
    desktop.speech.correct(id);
    item.className = '';
    outcome.textContent = '';
    act();
  };
  outcome.append(fix);
  if ($('heard').hidden && await isMeant(text)) { // the list is closed, so it would look as if nothing was heard
    $('show-heard').classList.add('unsure');
    $('message').textContent = 'That sounded like someone else. If it was you, press “Heard”.';
  }
}

/** Whether some words, from a voice that may be the teacher's, are something to do. */
async function isMeant(text) {
  const soon = (said) => said && Date.now() - said.time < PAUSE;
  if (asks.length) return YES_DELETE.test(text.trim()) || KEEP.test(text.trim()); // a student's "yes" deletes nothing
  return Boolean(readPiece(text)?.cue || readFollowWish(text) || soon(unfinished) || soon(waitingNote) || (board.busy && text.split(/\s+/).length > 4) || timer.wants(text) || screen.wants(text) || wantsHelp(text) || activities.wants(text) || warmup.wants(text) || breaker.wants(text) || readAloudWish(text) || board.wants(text) || photos.wants(text) || isInstruction(text) || inPlainWords(text));
}
/** Whether instructions are about the page itself: marks on it, or a place in it. */
const changesPage = (commands) => commands.some(({ action, attend }) => !attend && !['ignore', 'task', 'lookup', 'define', 'undo', 'redo', 'another'].includes(action));
const isInstruction = (text) => parseInstruction(text, { spoken: true }).commands.some(({ action }) => action !== 'ignore');

/** "Um, I think it's the back legs?" is written down as "the back legs". */
const tidyAnswer = (text) => text.trim().replace(/^(?:(?:um+|uh+|er+|well|so|teacher|maybe|i think|i guess|is it|it['’]?s|it is|because it['’]?s|the answer is)[\s,]+)+/i, '').replace(/[?.!,\s]+$/, '');

const PAUSE = 12000;
let lastQuestion = null; // the printed question talked about last: {number, page, time}
let marked = null; // the last mark, in case it is corrected: {text, style, time, item, change}
let paragraph = null; // the last instruction that marked a whole paragraph, in case "line three" follows it: {text, time, item}

const BY = /^\W*(?:(?:put|write)\s+(?:it|that)\s+)?(?:right\s+)?(?<way>next\s+to|beside|near|above)\s+(?:the\s+word\s+)?(?<what>[^\s,.]+(?:\s+[^\s,.]+){0,3})\W*$/i;
/** Writes what was said into the note that is waiting, or moves that note: "next to theory". */
async function fillNote(text) {
  const { id, box, above, side, heading } = waitingNote;
  if (!marks.some((mark) => mark.id === id && mark.waiting)) { waitingNote = null; return null; }
  if (/^\W*(?:(?:no|oh|okay|actually|sorry)[\s,]+)*(?:never\s?mind|cancel(?:\s+(?:it|that))?|forget\s+(?:it|that)|no|stop|nothing)\W*$/i.test(text)) {
    dropWaiting();
    return { done: 1, heard: 1, messages: ['Took the empty note away.'] };
  }
  const { way, what } = text.match(BY)?.groups ?? {};
  try {
    // "Above the introduction, introduction."
    if (/^\W*(?:(?:put|write)\s+(?:it|that)\s+)?(?:right\s+)?(?:(?:above|next\s+to|beside|near|under|below)\s+(?!all\b)(?:(?:the\s+)?(?:\w+\s+)?(?:paragraph|introduction|conclusion)\b|[^,.:]{2,40}[,.:]\s*\S)|(?:at|by|on|for|over)\s+(?:the\s+)?(?:\w+\s+)?(?:paragraph|introduction|conclusion)\b)/i.test(text)) {
      const { anchor, text: says, above: over } = readNote(text.trim().replace(/^(?:put|write)\s+(?:it|that)\s+/i, ''), true);
      const moved = anchor && await actions.note({ anchor, above: over, ...(says ? { text: says } : { blank: true }), replace: id });
      if (moved?.done) { if (says) waitingNote = null; return { done: 1, heard: 1, messages: [moved.message] }; }
    }
    // "Third paragraph, second body." or "Second body paragraph, above the third paragraph."
    const spot = readNote(text.trim(), true);
    if (spot.side) { // "At the top of the page."
      const moved = await actions.note({ ...spot, replace: id });
      if (spot.text) waitingNote = null;
      return { done: 1, heard: 1, messages: [moved.message] };
    }
    if (/\b(?:paragraph|introduction|conclusion)\W*$/i.test(spot.anchor ?? '') && spot.above && !(box && spot.blank)) {
      const moved = await actions.note({ ...spot, replace: id });
      if (moved.done) { if (spot.text) waitingNote = null; return { done: 1, heard: 1, messages: [moved.message] }; }
    }
    if (what) {
      const moved = await actions.note({ anchor: what, above: /above/i.test(way), blank: true, replace: id });
      if (moved.done) return { done: 1, heard: 1, messages: [moved.message] };
    }
    const words = text.trim().replace(NOTE_IS, '').replace(/[\s.,]+$/, '').replace(/^["“](.*)["”]$/, '$1');
    if (!words) return null;
    const { message } = await actions.note({ text: words, box, above, side, heading, replace: id });
    waitingNote = null;
    return { done: 1, heard: 1, messages: [message] };
  } catch (error) { if (error === MOVED) return null; throw error; }
}
/** Takes away a note that nobody has said the words for. */
function dropWaiting() {
  const { id, change: made } = waitingNote ?? {};
  waitingNote = null;
  if (!marks.some((mark) => mark.id === id && mark.waiting)) return;
  if (history.next === made) history.undo(); else change(marks.filter((mark) => mark.id !== id), '', 'the empty note');
}

async function follow(text, item, outcome, before) {
  const plain = !/[.!?]\s+\S/.test(text) && inPlainWords(text); // "No, not that one. The second sentence." is looked at as a whole
  if (plain?.length === 1) [text] = plain; // so that a pause after "Go ahead and highlight" is understood, too
  const recent = (said) => said && Date.now() - said.time < PAUSE;
  const join = (said) => `${said.text.replace(/[.,!?\s]+$/, '')}, ${text}`;
  const continued = (said) => { said.item.classList.add('done'); said.item.querySelector('.outcome').textContent = 'Continued above'; };
  const piece = readPiece(text);
  if (piece?.question) lastQuestion = { number: piece.question, page: viewer.pageInView(), time: Date.now() };
  let whole = text;
  let result = null;
  // "Highlight." and then a sentence read from the page, even one that sounds like the start of an explanation.
  if (recent(unfinished) && /^\W*(?:(?:can\s+you|please|okay|now)\s+)*(?:highlight|underline|circle)\W*$/i.test(unfinished.text) && isReading(text)) {
    whole = join(unfinished).replace(', ', ' ');
    result = await carryOut(whole, { spoken: true });
    if (result.done) continued(unfinished); else { result = null; whole = text; }
  }
  // "Underline the first line." "First line of the paragraph." or "No, the title." corrects the mark just made.
  if (!result && recent(marked) && marked.change === history.next) {
    const fix = text.match(/^\W*(?:(?:no|sorry|oops|wait|i\s+mean(?:t)?|not\s+that(?:\s+one)?|actually)[\s,.]+)+(?<what>\S.*)$/i)?.groups.what ?? null;
    const bare = (words) => words.toLowerCase().replace(/^.*?\b(?:highlight|underline|circle)\w*[\s,.]+/, '').replace(/\b(?:the|please)\s+/g, '').replace(/[^\p{L}\p{N} ]/gu, '').trim();
    const more = piece?.place && !piece.cue && bare(text) !== bare(marked.text) && bare(text).startsWith(bare(marked.text));
    const words = fix && !/\b(?:highlight|underline|circle|delete|undo|write|make)\b/i.test(fix) ? fix : more ? text : null;
    if (words && (more || parseInstruction(`highlight ${words}`).commands.every(({ place }) => place) || /^(?:the\s+)?(?:word|phrase)\s+[^\s,.]+(?:\s+[^\s,.]+)?\W*$/i.test(words) || isReading(words, true))) {
      undo();
      whole = `${marked.style} ${words}`;
      result = await carryOut(whole, { spoken: true });
      if (result.done) continued(marked); else { redo(); result = null; whole = text; }
    }
  }
  if (!result && piece?.inner && !piece.marked && recent(paragraph)) { // "Underline paragraph two." "Line three."
    const mine = history.next === paragraph.change; // something else may have been done since
    if (mine) undo();
    result = await carryOut(join(paragraph), { spoken: true });
    if (result.done) continued(paragraph); else { if (mine) redo(); result = null; }
  } else if (!result && piece?.inner && recent(unfinished) && unfinished.place) { // "Paragraph two." "Highlight line one."
    result = await carryOut(join(unfinished), { spoken: true });
    if (result.done) continued(unfinished); else result = null;
  }
  // "Make a note." "Remember to bring your essay." is the note, not homework.
  if (!result && recent(waitingNote) && parseInstruction(text, { spoken: true }).commands.some(({ action }) => action === 'task')) result = await fillNote(text);
  result ??= await carryOut(text, { spoken: true, before });
  // "Make a note." and then what it should say, or where it goes.
  if (!result.done && !result.heard && !result.drawn && (!piece || piece.question) && recent(waitingNote) && !/^(?:(?:okay|ok|um+|uh+|so|now|right|well|yes|no)[\s.,!?…]*)+$/i.test(text)) {
    result = (await fillNote(text)) ?? result;
  }
  // Teachers pause: "Highlight the sentence..." and then the sentence. Try both parts together.
  // "Question two, circle E" is whole, although there is no E.
  if (!result.done && !result.drawn && recent(unfinished) && !readChoice(unfinished.text)?.number && (!unfinished.question || readChoice(join(unfinished)) || /^\W*(?:the\s+)?(?:(?:correct|right)\s+)?answer(?:\s+is|[’']s)\s/i.test(text))) {
    const both = unfinished.place ? join(unfinished) : join(unfinished).replace(', ', ' ');
    const joined = await carryOut(both, { spoken: true });
    if (joined.done) { whole = both; continued(unfinished); result = joined; }
  }
  const said = { text: piece?.cue ?? whole, time: Date.now(), item, place: Boolean(piece?.place), question: piece?.question, change: history.next };
  paragraph = result.done === 1 && /^(?:Highlight|Underlin)ed/.test(result.messages[0] ?? '') && /\bparagraph\b/i.test(whole) && !/\b(?:line|sentence)s?\b/i.test(whole.replace(/\bunder\s?line/gi, '')) && /\b(?:highlight|underline)/i.test(whole) ? said : null;
  const style = result.done === 1 && /^(Highlight|Underlin|Circl)ed/.exec(result.messages[0] ?? '')?.[1];
  marked = style ? { ...said, text: whole, style: { Highlight: 'Highlight', Underlin: 'Underline', Circl: 'Circle' }[style] } : null;
  unfinished = !result.done && (result.heard || piece) ? said : null;
  if (result.done) { item.classList.add('done'); show(result); }
  outcome.textContent = result.heard || result.done ? result.messages.join(' ') : result.drawn ? 'Part of the drawing' : '';
}

/** Listens as soon as a PDF is open, once listening has been set up. */
const listensAlone = () => localStorage.getItem('listen') !== 'by hand';
async function startListening() {
  if (!listensAlone() || listener.state !== 'off') return;
  if ((await desktop.speech.status()).ready && current && listener.state === 'off') listener.start($('microphone').value);
}
$('listen-alone').checked = listensAlone();
$('listen-alone').onchange = () => { localStorage.setItem('listen', $('listen-alone').checked ? 'alone' : 'by hand'); };

async function toggleListening() {
  if (listener.state === 'on') { listener.stop(); say('Stopped listening.'); return; }
  const { ready, megabytes } = await desktop.speech.status();
  if (!ready) {
    $('speech-setup-text').textContent = `Listening needs a free speech recogniser (${megabytes} MB). It downloads once, then works on this computer without the internet. It is Parakeet, made by NVIDIA. What it hears is never recorded or sent anywhere.`;
    $('speech-progress').hidden = true;
    $('speech-download').disabled = false;
    $('speech-setup').showModal();
    return;
  }
  listener.start($('microphone').value);
}

async function showMicrophones() {
  const chosen = $('microphone').value;
  $('microphone').replaceChildren(...(await Listener.microphones()).map(({ deviceId, label }) => new Option(label || 'Microphone', deviceId)));
  if (chosen) $('microphone').value = chosen;
}

// ---------- Saving a PDF with the marks in it ----------

async function saveCopy() {
  if (!current) return;
  const { pdf, name, id } = current;
  try {
    const storage = pdf.annotationStorage;
    for (const [key] of [...storage]) storage.remove(key);
    (await exportRecords(marks, viewer.pages)).forEach((record, i) => storage.setValue(`pdfjs_internal_editor_${i}`, record));
    const bytes = marks.length ? await pdf.saveDocument() : await pdf.getData();
    const saved = await desktop.exportPdf({ suggestedName: name.replace(/\.pdf$/i, '') + ' (marked).pdf', bytes });
    if (saved && current?.id === id) say(`Saved as ${saved}.`);
  } catch (error) {
    console.error(error);
    warn("I couldn't save the file. If it is open in another program, close it there and try again.");
  }
}

// ---------- Tools, buttons and keys ----------

function chooseTool(name) {
  tool = name;
  $('pages').dataset.tool = name;
  if (hidden && name !== 'move') { hidden = null; refresh(); }
  for (const button of $('tools').children) button.setAttribute('aria-checked', button.dataset.tool === name);
  $('colors').hidden = !(name in colors);
  $('colors').replaceChildren(...(name in colors ? Object.entries(palette()) : []).map(([color, value]) => {
    const button = document.createElement('button');
    button.style.background = value;
    button.title = color[0].toUpperCase() + color.slice(1);
    button.setAttribute('role', 'radio');
    button.setAttribute('aria-label', button.title);
    button.setAttribute('aria-checked', colors[name] === color);
    button.onclick = () => { colors[name] = color; chooseTool(name); };
    return button;
  }));
}

addTools({
  viewer, newId, preview: refresh, change: (next, message) => change(next, message, undefined, true), tool: () => tool, color: () => palette()[colors[tool]],
  marks: () => marks, visible: () => marks.filter((mark) => !isHidden(mark, hidden)), showMarks: () => { if (hidden) { hidden = null; refresh(); } }, read: () => current?.read,
});

async function chooseFile() {
  addPdfs((await desktop.choosePdf()).map(({ name, path }) => ({ name, read: () => desktop.readPdf(path) })));
}

$('home').onclick = showHome;
$('open').onclick = $('welcome-open').onclick = chooseFile;
$('sample').onclick = async () => addPdf({ name: 'Sample worksheet.pdf', bytes: new Uint8Array(await (await fetch('/sample/Sample worksheet.pdf')).arrayBuffer()) });
$('zoom-in').onclick = () => viewer.zoom(1.2);
$('zoom-out').onclick = () => viewer.zoom(1 / 1.2);
$('undo').onclick = () => undo();
$('redo').onclick = () => redo();
$('save').onclick = saveCopy;
$('next').onclick = useNext;
$('all').onclick = useAll;
$('listen').onclick = toggleListening;
$('microphone').onchange = () => { listener.stop(); listener.start($('microphone').value); };
for (const button of $('tools').children) button.onclick = () => chooseTool(button.dataset.tool);
const closePanel = (section) => () => { if (document.body.dataset.aside === section) { delete document.body.dataset.aside; makeRoom(); } $(section).hidden = true; $('panel').hidden = $('heard').hidden && $('lookup').hidden && $('tasks').hidden && $('tests').hidden && $('word').hidden && $('marks').hidden && $('prep').hidden && $('help').hidden && $('activities').hidden; };
$('lookup-close').onclick = closePanel('lookup');
$('heard-close').onclick = closePanel('heard');
$('show-heard').onclick = () => { $('show-heard').classList.remove('unsure'); if (!$('heard').hidden) return closePanel('heard')(); $('panel').hidden = $('heard').hidden = false; $('heard').scrollIntoView({ block: 'start' }); viewer.fit(); };
for (const button of $('more').children) button.addEventListener('click', () => $('more').hidePopover());
$('tasks-close').onclick = closePanel('tasks');
$('word-close').onclick = closePanel('word');
$('marks-close').onclick = closePanel('marks');
$('prep-close').onclick = closePanel('prep');
$('help-close').onclick = closePanel('help');
$('activities-close').onclick = closePanel('activities');
$('show-activities').onclick = () => ($('activities').hidden ? activities.panel() : closePanel('activities')());
for (const [id, wish] of Object.entries({ check: { do: 'check' }, together: { do: 'together', what: null }, review: { do: 'review', when: 'old' }, ask: { do: 'ask', what: null }, quiz: { do: 'quiz' }, pick: { do: 'pick' }, pairs: { do: 'groups', size: 2 }, threes: { do: 'groups', size: 3 } })) {
  $(`start-${id}`).onclick = async () => { const { done, message } = await activities.run(wish); if (message) (done ? say : warn)(message); };
}
let askedWord = null, askedAt = 0; // the word that was looked at last, and when
const breaker = createWordBreaker({
  desktop,
  /** What was heard may be a little off: then the word of the page that is most like it. */
  async find(word) {
    if (!current?.read) return null;
    const { read } = current, { start, end } = read.pages[viewer.pageInView() - 1];
    const all = [...new Set(read.text.slice(start, end).replace(/-\n(?=\p{Ll})/gu, '').toLowerCase().match(/\p{L}{5,}/gu) ?? [])];
    const near = all.map((other) => ({ other, far: distance(word, other) })).sort((a, b) => a.far - b.far)[0];
    return near && near.far <= Math.min(2, Math.floor(word.length / 4)) ? near.other : null;
  },
  last: () => askedWord ?? marks.findLast((mark) => mark.boxes && mark.text && /^\W*\p{L}+\W*$/u.test(mark.text))?.text.replace(/[^\p{L}'’-]/gu, '') ?? null,
  async meaning(word) {
    const ticked = prep.word([word], viewer.pageInView());
    if (ticked?.meaning) return ticked.meaning;
    const { read } = current ?? {}, at = read ? read.text.slice(read.pages[viewer.pageInView() - 1].start, read.pages[viewer.pageInView() - 1].end).toLowerCase().indexOf(word) : -1;
    const start = at < 0 ? -1 : read.pages[viewer.pageInView() - 1].start + at;
    warmAi();
    return (await easyMeaning(word, start < 0 ? '' : sentenceOf(read, { start, end: start + word.length }))).meaning;
  },
  justNow: () => Boolean(askedWord) && Date.now() - askedAt < 60000,
  show(content, word) { askedWord = word; askedAt = Date.now(); reader.stop(); activities.own('How it is built', content, { again: () => breaker.again(), gone: () => breaker.stop() }); },
  isShown: () => activities.shows === 'word',
});
$('word-break').onclick = async () => { const { done, message } = await breaker.open(askedWord); if (message) (done ? say : warn)(message); };
const photos = createPhotoCard({ desktop, activities, say, warn, drawing: drawingFor, loadDrawings: () => drawingFor(''), lookUp, where: () => [current?.id, activities.changes, board.isOpen, warmup.isOpen && warmup.step].join() });
const warmup = createWarmUp({
  $, desktop, say, warn, pdf: () => current?.id ?? '', picture: (text) => pictureFor(text),
  ideasIn: (text) => readNamed(text) ?? sentenceIdeas(text) ?? readIdea(text),
  onOpen() { activities.close(); board.leave(); reader.stop(); viewer.light(null); makeRoom(); },
  go: (page) => { if (viewer.pageInView() !== page) viewer.goTo(page); },
  check: (items) => activities.ask('Check our guesses', items), busy: () => activities.isOpen, learn: (words) => activities.meet(words.map(({ word, meaning }) => ({ word, meaning }))),
  /** The passage on this page, or on the next one: a unit often begins with a page of pictures and questions. */
  async passage() {
    const doc = current;
    if (!doc) return { message: 'Open a PDF first.' };
    await readHere(doc);
    await viewer.settled();
    if (doc !== current) return { message: '' };
    const here = viewer.pageInView(), { read } = doc;
    const sizeOf = (number) => (read.pages[number - 1] ? passageOf(read, number).reduce((sum, { start, end }) => { const words = read.text.slice(start, end); return isExercise(words) ? sum : sum + words.split(/\s+/).length; }, 0) : 0);
    const page = [...new Set([here, ...viewer.pagesShown(), here + 1])].find((number) => sizeOf(number) >= 60);
    if (!page) return { message: "I couldn't find a passage on this page or the next one." };
    const parts = passageOf(read, page).filter(({ start, end }) => !isExercise(read.text.slice(start, end)));
    const heading = titleOf(read, read.pages[page - 1]), tidy = (text) => text.replace(/-\n(?=\p{Ll})/gu, '').replace(/\s+/g, ' ').trim();
    // What the book has here to get ready comes first: its own questions, key words and pictures.
    const whole = (number) => read.text.slice(read.pages[number - 1].start, read.pages[number - 1].end);
    const near = [page - 1, page].filter((number) => number > 0 && !doc.unread.has(number) && (number === page || number === here || isBefore(whole(number))));
    const asksOn = (number) => printedQuestions(number === page ? read.text.slice(read.pages[page - 1].start, parts[0]?.start) : whole(number));
    const ready = prep.taught(page).length > 0; // the teacher chose words
    const sentences = sentencesIn(read, parts).map((one) => ({ ...one, text: tidy(one.text) })), texts = sentences.map(({ text }) => text);
    // The words of another unit are not in this passage.
    const wordsOn = (number) => { const list = printedWords(whole(number)); return list.filter(({ word }) => wordInPassage(word, texts)).length * 3 >= list.length ? list : []; };
    const askPage = near.find((number) => asksOn(number).length), wordsPage = ready ? undefined : near.find((number) => wordsOn(number).length);
    const printed = { page: askPage, wordsPage, asks: askPage ? asksOn(askPage) : [], words: wordsPage ? wordsOn(wordsPage) : [] };
    const pictures = async () => { const all = []; for (const number of near) { if (doc !== current) break; all.push(...await picturesOn(viewer.pages[number - 1].proxy, OPS)); } return all; };
    return { key: `${doc.id} ${page}`, page, title: heading ? tidy(read.text.slice(heading.start, heading.end)) : '', doc, text: parts.map(({ start, end }) => tidy(read.text.slice(start, end))).join('\n'), sentences, printed, pictures, still: () => doc === current };
  },
  async begin(title, text) { warmAi(); await new Promise((resolve) => setTimeout(resolve, 50)); return await aiReady() ? askWarmUp(title, text) : null; },
  pairs: async (title, text) => (aiIsOn() ? withWords(await askPairs(title, text)) : null),
  /** The words that were ticked in Prepare, then those that the AI model named, and then those that the class may not know. */
  async* words({ page, doc }, named) {
    if (doc !== current) return;
    const ticked = prep.taught(page);
    activities.meet(ticked);
    yield* ticked;
    if (ticked.length > 2) return;
    const nlp = await grammar(), parts = passageOf(doc.read, page), said = [];
    for (const one of named.map((name) => String(name).toLowerCase().trim()).filter((name) => /^\p{L}{4,}$/u.test(name))) {
      // Only a word that the passage has, and that the dictionary knows: the meaning of any other can't be checked.
      const at = parts.map(({ start, end }) => { const found = doc.read.text.slice(start, end).search(new RegExp(`(?<!\\p{L})${one}(?!\\p{L})`, 'u')); return found < 0 ? -1 : start + found; }).find((place) => place >= 0);
      if (at !== undefined && (await desktop.words.look(wordForms(nlp, one))).length) said.push({ word: one, forms: wordForms(nlp, one), start: at, end: at + one.length });
    }
    const heading = titleOf(doc.read, doc.read.pages[page - 1]); // the title was talked about already
    async function* all() { if (said.length) yield* suggestWords(doc, page, said); // Then the rarest ones: everybody knows "apple".
      const others = await chooseWords(doc, page), counts = await desktop.words.common(others.map((one) => one.forms));
      yield* suggestWords(doc, page, others.map((one, i) => ({ one, count: counts[i] ?? 0 })).sort((a, b) => a.count - b.count).map(({ one }) => one)); }
    const met = new Set((heading ? doc.read.text.slice(heading.start, heading.end) : '').toLowerCase().match(/\p{L}+/gu) ?? []);
    for await (const { word, meaning, forms } of all()) {
      if (met.has(word.toLowerCase())) continue;
      if (forms?.some((form) => met.has(form))) continue; // "wind" after "windy"
      met.add(word.toLowerCase());
      for (const form of forms ?? []) met.add(form);
      if (!meaning || ticked.some((one) => forms?.includes(one.word.toLowerCase()))) continue;
      activities.meet([{ word, meaning }]);
      yield { word, meaning };
    }
  },
});
const putInBox = (phrase) => { $('command').value = phrase; $('command').focus(); $('command').select(); };
const help = createHelp({
  $, onBoard: () => !$('board').hidden,
  open() { $('panel').hidden = $('help').hidden = false; $('help').scrollIntoView({ block: 'start' }); viewer.fit(); },
  use: putInBox,
});
createTesting({
  desktop, $, use: (phrase) => { if (current) putInBox(phrase); return Boolean(current); }, close: closePanel('tests'),
  open() { $('panel').hidden = $('tests').hidden = false; $('tests').scrollIntoView({ block: 'start' }); viewer.fit(); },
  lastHeard: () => (lastLine && Date.now() - lastLine.time < 120000 ? lastLine : null),
});
$('show-help').onclick = () => ($('help').hidden ? help.show() : closePanel('help')());
/** The arrows beside the page number. */
const turnPage = (step) => async () => {
  if (!current) return;
  if (!current.read) return viewer.goTo(Math.min(viewer.pages.length, Math.max(1, viewer.pageInView() + step)));
  rememberPage();
  const { done, message } = await actions.page({ step });
  jumped = false;
  show({ done, messages: [message] });
};
$('page-back').onclick = turnPage(-1);
$('page-next').onclick = turnPage(1);
$('show-prep').onclick = () => { if (!$('prep').hidden) return closePanel('prep')(); openPrep(); return prep.draw(); };
$('heard-copy').onclick = async () => {
  await desktop.copy([...$('heard-list').children].reverse().map((item) => item.firstChild.textContent).join('\n'));
  say('Copied what I heard.');
};
$('speech-later').onclick = () => $('speech-setup').close();
$('speech-download').onclick = () => {
  $('speech-download').disabled = true;
  $('speech-progress').hidden = false;
  $('speech-setup-text').textContent = 'Starting the download…';
  fetchingSpeech = true;
  desktop.speech.fetch();
};
// ---------- The AI model ----------

let aiStatus = null, fetching = false;
async function offerAi(asked) {
  aiStatus = await desktop.ai.status();
  const wanted = aiStatus.possible && !aiStatus.ready;
  $('ai-show').hidden = !wanted;
  $('ai-offer').hidden = !wanted || !(asked || fetching || localStorage.getItem('ai') !== 'later');
  if (!fetching) $('ai-offer-text').textContent = `Smarter drawings and simple word meanings: a free AI model (${aiStatus.gigabytes} GB). It downloads once, then works on this computer without the internet. It is Gemma, made by Google. Nothing you say is sent anywhere.`;
}
$('ai-show').onclick = () => offerAi(true);
$('ai-later').onclick = () => { localStorage.setItem('ai', 'later'); $('ai-offer').hidden = true; };
$('ai-get').onclick = () => {
  fetching = true;
  $('ai-get').disabled = true;
  $('ai-offer-text').textContent = 'Starting the download. You can go on using the app.';
  desktop.ai.fetch();
};
onAi((message) => {
  if (message.type === 'progress') $('ai-offer-text').textContent = message.step === 'engine' ? `Downloading the engine… ${Math.round(message.part * 100)}%` : `Downloading the model… ${Math.round(message.part * 100)}%. You can go on using the app.`;
  if (message.type === 'gave-up') warn('The AI model could not run on this computer, so drawings use the simpler rules.');
  if (message.type === 'fetched') { fetching = false; $('ai-offer').hidden = $('ai-show').hidden = true; say('Smarter drawings are ready.'); warmAi(); }
  if (message.type === 'fetch-failed' || (message.type === 'stopped' && fetching)) { fetching = false; $('ai-get').disabled = false; $('ai-offer').hidden = false; $('ai-offer-text').textContent = `That didn't work. ${message.message ?? 'The download stopped. Press Download to carry on.'}`; }
});
offerAi();

$('command-form').onsubmit = async (event) => {
  event.preventDefault();
  const text = $('command').value.trim();
  if (!text || !current) return;
  $('command').select();
  const line = { time: Date.now(), said: text, did: '', pages: viewer.pagesShown(), pdf: current.name };
  lastLine = line;
  await (line.finished = carryOut(text).then((result) => {
    show(result);
    line.did = $('message').textContent;
    if (result.done && $('command').value.trim() === text) { $('command').value = ''; showSaid(text); } // one that failed stays, to be changed
  }));
};
let pageTimer, preparedAt = 0;
viewer.scroller.onscroll = () => {
  showPageNumber();
  viewer.checkLight();
  clearTimeout(pageTimer);
  pageTimer = setTimeout(() => {
    if (!current) return;
    store(); // so that the PDF opens at the same page next time
    keepCover();
    // The pages around this one are read ahead, but not while the app rests.
    const doc = current, page = viewer.pageInView();
    if (doc.prepared && page !== preparedAt && !resting) { preparedAt = page; meanings.prepare(doc.read, () => (current === doc ? viewer.pageInView() : 1)).catch((error) => console.error(error)); }
  }, 800);
};

document.addEventListener('keydown', (event) => {
  if (event.key === 'F11') { event.preventDefault(); return document.body.classList.contains('class-view') ? leaveClassView() : enterClassView(); }
  if (event.key === 'Escape') { if ($('more').matches(':popover-open')) return; if (screen.isHidden) return screen.show(); if (reader.on) return reader.stop(); if (activities.isOpen) return activities.close(); if (warmup.isOpen) return warmup.close(); closeFind(); if (viewer.light(null)) return; return leaveClassView(); }
  if (!event.ctrlKey && !event.metaKey) return;
  const key = event.key.toLowerCase();
  const typing = event.target.matches('textarea, .wanted') || (event.target === $('command') && $('command').value);
  if (typing && (key === 'z' || key === 'y')) return;
  const action = {
    o: chooseFile, s: saveCopy, f: openFind, z: event.shiftKey ? redo : undo, y: redo,
    '=': () => viewer.zoom(1.2), '+': () => viewer.zoom(1.2), '-': () => viewer.zoom(1 / 1.2),
  }[key];
  if (action) { event.preventDefault(); if (current || 'ozy'.includes(key)) action(); }
});

document.addEventListener('dragover', (event) => { event.preventDefault(); $('viewer').classList.add('dropping'); });
document.addEventListener('dragleave', (event) => { if (!event.relatedTarget) $('viewer').classList.remove('dropping'); });
document.addEventListener('drop', async (event) => {
  event.preventDefault();
  $('viewer').classList.remove('dropping');
  addPdfs([...event.dataTransfer.files].map((file) => ({ name: file.name, read: async () => new Uint8Array(await file.arrayBuffer()) })));
});

// ---------- Updates ----------

/** Looks for a newer version. Quiet unless there is one, or the user asked. */
async function checkUpdates(asked) {
  const { current: version, found: update, problem } = await desktop.updates.check();
  $('version-text').textContent = `Version ${version}.${asked && !update ? (problem ? " I couldn't reach the updates page. Check the internet and try again." : ' This is the newest version.') : ''}`;
  $('update').hidden = !update;
  if (!update) return;
  $('update-text').textContent = `Version ${update.version} is ${update.big ? 'out. It needs the full download this time.' : `ready.${update.notes ? ` ${update.notes}` : ''}`}`;
  $('update-now').hidden = Boolean(update.big);
}
$('update-check').onclick = () => checkUpdates(true);
$('update-now').onclick = async () => {
  $('update-now').disabled = true;
  $('update-text').textContent = 'Updating. Class Assistant will close and open again.';
  const { problem } = await desktop.updates.install();
  if (problem) { $('update-text').textContent = `That didn't work. ${problem}`; $('update-now').disabled = false; }
};
checkUpdates();
desktop.ready();
