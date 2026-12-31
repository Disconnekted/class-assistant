// Reads a part of the page aloud, with the teacher's own voice (own-voice.mjs) or one that is already in Windows, one sentence at a time: "Read paragraph two".
// While it talks, the microphone hears it too, so only a few words count then: "stop", "pause", "slower".

const START = '^\\W*(?:(?:okay|ok|so|and|now|then|well|alright|right|please)[\\s,.]+)*';
const ALOUD = '(?:aloud|out\\s+loud|(?:to|for|with)\\s+(?:me|us|them|everyone|everybody|(?:the|my)\\s+(?:class|students|kids))|please|now|again|slowly)';
const PART = '(?:(?:paragraphs?|sentences?|lines?|passage|title|introduction|intro|conclusion|hook|thesis|topic|text|body)\\b|(?:this|the)\\s+(?:whole\\s+)?page$|it$|this$|that$)';
const READ = new RegExp(`${START}(?<ask>(?:can|could|will)\\s+you\\s+)?(?:please\\s+)?read(?:\\s+out(?!\\s+loud))?(?<before>(?:\\s+${ALOUD})*)\\s+(?<what>\\S.*?)(?<after>(?:[\\s,]+${ALOUD})*)[\\s.!?]*$`, 'i');
// "Read paragraph two with your partner" is for the students.
const STUDENTS = /\b(?:you(?:r|rselves|rself)?|partners?|groups?|pairs?|together|silently|quietly|alone|homework|and\s+(?:answer|write|find|highlight|underline|circle|tell|think))\b/i;

/**
 * "Read paragraph two", "Can you read the first paragraph to the class?" What is said to the students is left alone.
 * @returns {string | null} the place to read, in words
 */
export function readAloudWish(text) {
  const { ask, before, what, after } = text.match(READ)?.groups ?? {};
  if (!what || !new RegExp(PART, 'i').test(what) || STUDENTS.test(what) || what.split(/\s+/).length > 9) return null;
  if (ask && !/aloud|loud|\b(?:to|for)\b/i.test(before + after)) return null; // "Can you read paragraph two?" asks a student
  // "Now read the passage" is for the students too, unless it says that the app should.
  if (/^(?:it|this|that|(?:the|this)\s+(?:whole\s+)?(?:page|passage|text))$/i.test(what) && !(before + after).trim()) return null;
  return what;
}

const CONTROL = [
  ['stop', /\b(?:stop|enough|quiet|cancel)\b/i], ['pause', /\b(?:pause|wait|hold\s+on)\b/i], ['resume', /\b(?:continue|go\s+on|keep\s+(?:going|reading)|resume|carry\s+on)\b/i],
  ['slower', /\bslow(?:er|ly|\s+down)\b/i], ['faster', /\b(?:faster|speed\s+up)\b/i], ['back', /\b(?:again|repeat)\b/i],
];
const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

const LEAD = '(?:(?:okay|ok|please|now|that s|hey|alright|right|no|oh|good|great|can you|could you|let s|just|and) )*';
const TAIL = '(?: (?:please|now|reading|talking|there|here|it|that|this|for (?:a|now)(?: \\w+)?|a (?:second|minute|moment|bit|little)|thank you|thanks|aloud))*';

/**
 * What to do with words heard while it reads. Its own words, coming back through the microphone, are nothing.
 * While it is paused the lesson goes on, so only words that are nothing but a wish to the reader count.
 */
export function readControl(text, reading, { paused = false } = {}) {
  const own = plain(reading), heard = plain(text);
  // It never says "stop" by itself, also where the passage has "bus stop".
  const alone = CONTROL.find(([, pattern]) => new RegExp(`^${LEAD}(?:(?:read|say|play|go) (?:it |that |on )?)?(?:${pattern.source})(?: (?:${pattern.source}))*${TAIL}$`, 'i').test(heard));
  if (alone) return alone[0];
  if (paused || !heard || own.includes(heard) || /\b(?:timer|clock|stop\s?watch|captions?|subtitles?|screen|drawing|highlight\w*|underlin\w*|circle)\b/.test(heard)) return null;
  // Its own words and the teacher's may come in one piece: only what it isn't saying itself counts.
  const known = new Set(own.split(' '));
  if (heard.split(' ').filter((word) => !known.has(word)).length > 8) return null;
  const often = (words, pattern) => words.match(new RegExp(pattern.source, 'gi'))?.length ?? 0;
  return CONTROL.find(([, pattern]) => often(heard, pattern) > often(own, pattern))?.[0] ?? null;
}

/** Text as it should be said. */
export const speakable = (text) => text.replace(/(\p{L})-\n(\p{Ll})/gu, '$1$2').replace(/_{2,}|\.{4,}/g, ' blank ').replace(/[★•▪■□◆●✓]/g, ' ').replace(/\s+/g, ' ').trim();

/** The best English voice: a natural one if there is one. */
export function bestVoice(voices) {
  const score = ({ name, lang, localService }) => (/^en/i.test(lang) ? 1 : 0) * (localService === false ? 1 : 10) + (/natural/i.test(name) ? 5 : 0) + (/en[-_]US/i.test(lang) ? 2 : 0) + (/zira|aria|jenny|samantha/i.test(name) ? 1 : 0);
  return voices.filter(({ lang }) => /^en/i.test(lang)).sort((a, b) => score(b) - score(a))[0] ?? null;
}

const GAP = 700; // between sentences: long enough for the listener to hear "stop"
const AFTER = 2500; // its last words are still being recognised for a while

/** @param {{$: Function, show(sentence), own?: object, onTalk?(on: boolean): void}} parts `show` points out the sentence being read, null at the end. `own` is the teacher's voice. */
export function createReader({ $, show, own, onTalk = () => {}, synth = () => window.speechSynthesis }) {
  let sentences = [], at = 0, state = 'off', timer = null, ended = 0, run = 0, plainVoice = false; // `plainVoice`: the own voice failed or was too slow in this passage
  const player = new Audio();
  let playing = null; // the address of the sound
  function quiet() { player.onended = player.onerror = null; player.pause(); if (playing) URL.revokeObjectURL(playing); playing = null; synth().cancel(); }
  const paceOf = () => Math.min(1.5, Math.max(0.6, speed / 0.9)); // the usual speed is the teacher's own
  let speed = Number(localStorage.getItem('reading-speed')) || 0.9;

  async function voice() {
    const now = synth().getVoices();
    if (now.length) return bestVoice(now);
    await new Promise((resolve) => { synth().addEventListener?.('voiceschanged', resolve, { once: true }); setTimeout(resolve, 1500); }); // Windows lists them a little late
    return bestVoice(synth().getVoices());
  }
  function draw() {
    $('reading').hidden = state === 'off';
    $('reading-pause').textContent = state === 'paused' ? 'Go on' : 'Pause';
  }
  async function next() {
    const mine = ++run;
    clearTimeout(timer);
    quiet();
    if (at >= sentences.length) return stop();
    try { show(sentences[at]); } catch (error) { console.error(error); }
    const text = speakable(sentences[at].text);
    const over = () => { if (mine !== run || state !== 'on') return; clearTimeout(timer); timer = setTimeout(() => { at += 1; next(); }, GAP); };
    if (own?.isOn && !plainVoice) {
      own.hush(text);
      const sound = own.sound(text);
      if (sentences[at + 1]) own.prepare(speakable(sentences[at + 1].text));
      const bytes = await sound;
      if (mine !== run) return undefined;
      if (bytes) {
        player.src = playing = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' }));
        player.playbackRate = paceOf();
        player.onended = over;
        const failed = () => { if (mine !== run || state !== 'on') return; plainVoice = true; next(); }; // the same sentence again
        player.onerror = failed;
        player.play().catch(failed);
        timer = setTimeout(over, 5000 + (bytes.length - 44) / new DataView(bytes.buffer, bytes.byteOffset).getUint32(28, true) / 0.6 * 1000); // if the end is never told
        return undefined;
      }
      plainVoice = true;
      own.hush();
    }
    if (!await voice()) { if (mine === run) stop(); return undefined; }
    if (mine !== run) return undefined;
    const words = new SpeechSynthesisUtterance(text);
    words.voice = await voice();
    if (mine !== run) return undefined;
    words.lang = 'en-US';
    words.rate = speed;
    words.onend = over;
    words.onerror = over;
    synth().speak(words);
    // Now and then Windows never says that a sentence has ended.
    timer = setTimeout(over, 4000 + words.text.length * 160 / speed);
    return undefined;
  }
  function stop() {
    if (state === 'off') return;
    run += 1;
    clearTimeout(timer);
    quiet();
    own?.hush();
    state = 'off';
    onTalk(false);
    ended = Date.now();
    show(null);
    draw();
  }
  const paced = (by) => { speed = Math.min(1.4, Math.max(0.5, speed + by)); localStorage.setItem('reading-speed', speed.toFixed(2)); if (state !== 'on') return; if (playing) player.playbackRate = paceOf(); else next(); };
  const controls = {
    stop() { stop(); return 'Stopped reading.'; },
    pause() { if (state === 'on') { run += 1; clearTimeout(timer); quiet(); state = 'paused'; ended = Date.now(); onTalk(false); draw(); } return 'Paused. Say “go on” to hear that sentence again.'; },
    resume() { if (state === 'paused') { state = 'on'; onTalk(true); draw(); next(); } return 'Going on.'; },
    slower() { paced(-0.12); return 'Reading more slowly.'; },
    faster() { paced(0.12); return 'Reading faster.'; },
    back() { if (state === 'paused') { state = 'on'; onTalk(true); } draw(); next(); return 'Once more.'; },
  };
  $('reading-stop').onclick = controls.stop;
  $('reading-pause').onclick = () => (state === 'paused' ? controls.resume() : controls.pause());
  $('reading-slower').onclick = controls.slower;

  return {
    get on() { return state !== 'off'; },
    /** Whether what is heard now may be its own voice. */
    get talking() { return state === 'on' || Date.now() - ended < AFTER; },
    get paused() { return state === 'paused'; },
    /** The part read last: {start, end}, for "read it again". */
    get last() { return sentences[0]?.end ? { start: sentences[0].start, end: sentences.at(-1).end } : null; },
    async start(list) {
      if (!own?.isOn && !await voice()) return false;
      sentences = list; at = 0; state = 'on'; plainVoice = false;
      onTalk(true);
      draw();
      next();
      return true;
    },
    stop,
    /** Another PDF was opened. */
    forget() { stop(); sentences = []; },
    /** Whether some words are what it has just read. */
    isOwn(text) { const own = new Set(plain(sentences.slice(Math.max(0, at - 2), at + 1).map((one) => one.text).join(' ')).split(' ')), words = plain(text).split(' '); return words.filter((word) => own.has(word)).length >= words.length * 0.6; },
    /** Words heard while it reads or is paused. @returns {string | null} what it did */
    control(text) { const wish = state === 'off' ? null : readControl(text, sentences.slice(Math.max(0, at - 1), at + 2).map((one) => one.text).join(' '), { paused: state === 'paused' }); return wish && controls[wish](); },
  };
}
