// While the teacher reads aloud from the page, a soft marker moves along the line with the voice.
// It starts by itself once a sentence of the page was heard, and rests when the reading is over.

const START = '^\\W*(?:(?:okay|ok|so|and|now|then|well|alright|right|good|please|(?:can|could)\\s+you|let[\'’]?s)[\\s,.]+)*';
const END = '(?:[\\s,]+(?:please|now|again|on\\s+the\\s+(?:page|screen)|as\\s+(?:i|we)\\s+read|while\\s+(?:i|we)\\s+read|(?:when|if)\\s+i\\s+read))*[\\s.!?]*$';
const MINE = '(?:my\\s+(?:reading|voice)|me\\s+(?:as|while|when)\\s+i\\s+read|what\\s+i\\s+read|the\\s+(?:reading|words)\\s+(?:as|while|when)\\s+i\\s+read)';
const ON = new RegExp(`${START}(?:follow|track)\\s+${MINE}${END}`, 'i');
// "Follow along with me" and "follow what I say" are for the students.
const OFF = new RegExp(`${START}(?:(?:stop|don[’']?t|do\\s+not|no\\s+more|turn\\s+off)\\s+(?:the\\s+)?(?:follow(?:ing)?|track(?:ing)?)(?:\\s+(?:${MINE}|me|the\\s+reading))?|(?:turn\\s+off|hide|remove|stop)\\s+the\\s+reading\\s+marker)${END}`, 'i');
/** @returns {'on' | 'off' | null} */
export const readFollowWish = (text) => (ON.test(text) ? 'on' : OFF.test(text) ? 'off' : null);

const plain = (word) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** The words in a stretch of text: {word, start, end}. */
export const wordsIn = (text, { start, end }) => [...text.slice(start, end).matchAll(/[\p{L}\p{N}][\p{L}\p{N}’'-]*/gu)].map((match) => ({ word: plain(match[0]), start: start + match.index, end: start + match.index + match[0].length }));

/** Whether two words are the same, or as good as: speech recognition writes "color" and "honeybees" its own way. */
function alike(a, b) {
  if (a === b) return true;
  const long = Math.max(a.length, b.length), may = long < 4 ? 0 : long < 8 ? 1 : 2;
  if (Math.abs(a.length - b.length) > may || !may) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length] <= may;
}

const LAST = 8, BACK = 6, AHEAD = 45; // words
/**
 * Which word of the page was read last.
 * @param {{word: string}[]} page the words of the page
 * @param {string[]} said the words heard so far, newest last
 * @param {number} at the word read last before, or -1 if the reading begins
 * @returns {number} the place in `page`, or -1 if these words are not there
 */
export function placeOf(page, said, at = -1) {
  const heard = said.map(plain).filter(Boolean);
  const found = lookFor(page, heard.slice(-LAST), at);
  return found >= 0 ? found : lookFor(page, heard.slice(-LAST - 1, -1), at); // the last word may be cut off, or heard wrong
}
function lookFor(page, heard, at) {
  if (heard.length < 3) return -1;
  /** How well the words before and at `end` are the ones heard. Each side may have a word that the other has not. */
  const score = (end) => {
    let i = heard.length - 1, j = end, same = 0, skipped = 0;
    while (i >= 0 && j >= 0 && skipped <= 3) {
      if (alike(heard[i], page[j].word)) { same += 1; i -= 1; j -= 1; } else if (i > 0 && alike(heard[i - 1], page[j].word)) { i -= 1; skipped += 1; } else if (j > 0 && alike(heard[i], page[j - 1].word)) { j -= 1; skipped += 1; } else { i -= 1; j -= 1; skipped += 1; }
    }
    return same - skipped * 0.6;
  };
  const best = (from, to, least) => {
    let found = -1, top = least;
    for (let end = Math.max(0, from); end <= Math.min(page.length - 1, to); end += 1) {
      if (!alike(heard.at(-1), page[end].word)) continue; // it ends on a word that was heard
      const value = score(end) - (at < 0 ? 0 : end < at ? 0.3 + (at - end) * 0.05 : (end - at) * 0.01);
      if (value > top) { top = value; found = end; }
    }
    return found;
  };
  const near = at < 0 ? -1 : best(at - BACK, at + AHEAD, Math.min(2.4, heard.length * 0.5));
  // Somewhere else on the page only if it is quite clear: the reader began another paragraph.
  return near >= 0 ? near : best(0, page.length - 1, Math.max(3.4, heard.length * 0.7));
}

const PACE = 380, LATE = 650, FURTHER = 3; // milliseconds a word, milliseconds that the words heard are behind the voice, and words that it goes on without hearing more
const OVER = 9000; // milliseconds without a word of the page

/**
 * @param {{viewer, source(): {read: object, pages: string}, wordsOf(): {word, start, end, line, page}[], boxOf(start: number, end: number): object, listen(on: boolean): void}} parts
 *   `wordsOf` gives the words of the pages on the screen and the next one, each with the start of its printed line, and `source` what they come from,
 *   which changes with the page. `listen` asks for the words so far while somebody speaks.
 */
export function createFollower({ viewer, source, wordsOf, boxOf, listen }) {
  let scrolled = 0, lastRead = null;
  for (const kind of ['wheel', 'touchmove', 'keydown', 'pointerdown']) document.getElementById('pages').addEventListener(kind, () => { scrolled = Date.now(); }, { passive: true });
  let wanted = localStorage.getItem('follow-reading') !== 'off', on = false, waiting = false;
  let words = [], from = null, at = -1, missed = 0, marker = null, over = null;
  let shown = -1, pace = PACE, heardAt = 0, step = null; // the marker goes on ahead of what was heard, because hearing takes a while

  function clear(element) { if (!element) return; element.classList.add('gone'); setTimeout(() => element.remove(), 700); }
  function rest() {
    clearTimeout(over);
    clearInterval(step);
    clear(marker);
    marker = null; at = shown = -1; heardAt = 0; missed = 0; words = []; from = null;
    if (on || waiting) { on = waiting = false; listen(false); }
  }
  const keepOn = (time = OVER) => { clearTimeout(over); over = setTimeout(rest, time); };

  /** Takes the words of what is on the screen now. The page may have been turned, or a scan read to its end. */
  function look() {
    const now = source();
    if (from && now.read === from.read && now.pages === from.pages) return;
    clearInterval(step);
    const last = from?.read === now.read ? words[at]?.start : undefined;
    words = wordsOf();
    from = now;
    at = last === undefined ? -1 : words.findIndex(({ start }) => start === last);
    shown = at;
  }

  /** Moves on at the pace of the reader, as far as the voice must be by now: never past the end of a sentence, where readers pause. */
  function lead() {
    clearInterval(step);
    const most = at + Math.round(LATE / pace) + FURTHER;
    const ends = (index) => /^[”"’')\]]*[.!?:]/.test(from.read.text.slice(words[index].end, words[index].end + 3));
    const go = () => { if (!words[shown] || shown >= most || shown + 1 >= words.length || words[shown + 1].page !== words[shown].page || ends(shown)) { clearInterval(step); return false; } shown += 1; return true; };
    let moved = false;
    for (let i = Math.round(LATE / pace); i > 0 && shown < at + Math.round(LATE / pace) && go(); i -= 1) moved = true;
    if (moved) show(shown);
    step = setInterval(() => { if (go()) show(shown); }, pace);
  }

  /** Draws the line as far as it was read. */
  function show(index) {
    const { line, end, page } = words[index];
    const whole = boxOf(line, end);
    if (!whole) return;
    const sheet = viewer.pages[page - 1], points = whole.corners.map((corner) => sheet.viewport.convertToViewportPoint(...corner));
    const [xs, ys] = [0, 1].map((k) => points.map((point) => point[k])), { width, height } = sheet.viewport;
    const part = (value, all) => `${(value / all) * 100}%`;
    const place = `${line} ${Math.round(Math.min(...whole.corners.map(([x]) => x)))}`; // a row of a table has more than one piece
    if (marker?.dataset.place !== place) {
      clear(marker);
      marker = document.createElement('div');
      marker.className = 'reading-marker';
      marker.dataset.line = line;
      marker.dataset.place = place;
      Object.assign(marker.style, { left: part(Math.min(...xs) - 3, width), top: part(Math.min(...ys) - 1, height), height: part(Math.max(...ys) - Math.min(...ys) + 2, height), width: '0%' });
      sheet.element.append(marker);
      void marker.offsetWidth; // so that it grows from the start of the line
      if (Date.now() - scrolled > 8000) viewer.reveal(whole); // not against the teacher's own scrolling
    }
    marker.style.width = part(Math.max(...xs) - Math.min(...xs) + 6, width);
  }

  return {
    get on() { return on; },
    get wanted() { return wanted; },
    /** Whether the words so far are needed. */
    get listens() { return on || waiting; },
    /** @returns what to tell */
    set(yes) {
      wanted = yes;
      localStorage.setItem('follow-reading', yes ? 'on' : 'off');
      rest();
      if (yes) { waiting = true; listen(true); keepOn(60000); }
      return yes ? 'I follow on the page while you read aloud. Say “stop following” to end it.' : 'I no longer follow your reading. Say “follow my reading” to start again.';
    },
    /** What was heard. `isReading()`: whether a finished sentence is one of the page. @returns whether it was read from the page */
    hear(text, finished, isReading = () => false) {
      if (!wanted) return false;
      const said = text.split(/\s+/);
      if (!on) {
        if (finished ? !(said.length >= 5 && isReading()) : !waiting) return false;
      }
      look();
      const found = placeOf(words, said, at);
      if (found < 0) {
        if (on && finished && (missed += 1) > 1) rest(); // two sentences that are not on the page: the reading is over
        return false;
      }
      missed = 0;
      if (!on) { on = true; if (!waiting) listen(true); waiting = false; }
      if (finished) lastRead = text;
      keepOn();
      if (found === at) { clearInterval(step); return true; } // no new word: the reader waits
      const now = Date.now(), more = found - at;
      if (at >= 0 && heardAt && more > 0 && more < 15 && now - heardAt < 4000) pace = Math.max(200, Math.min(700, pace * 0.6 + ((now - heardAt) / more) * 0.4));
      heardAt = now;
      at = found;
      // Back only if it was wrong: a marker that jumps to and fro disturbs.
      if (shown < at || shown > at + LATE / pace + FURTHER + 1) { shown = at; show(at); }
      if (finished) clearInterval(step); else lead();
      return true;
    },
    rest,
    /** True for words that were just read from the page: "Stop following me!" in a story. */
    wasRead: (text) => Boolean(lastRead?.includes(text)),
  };
}
