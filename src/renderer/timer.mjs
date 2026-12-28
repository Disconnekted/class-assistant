// The countdown on the screen: "Give them five minutes", "Add a minute", "Stop the timer".

import { NUMBER, toNumber } from './numbers.mjs';

const START = '^\\W*(?:(?:okay|ok|so|and|now|then|well|alright|right|good|great|please|everyone|everybody|class|guys|(?:can|could|will)\\s+(?:you|we)|let[\'’]?s|i[\'’]?(?:ll|m\\s+going\\s+to)|i\\s+(?:will|want\\s+you\\s+to))[\\s,.]+)*';
const HALF = '(?:\\s+and\\s+a\\s+half)';
const LENGTH = `(?:(?<half>half\\s+a\\s+minute)|(?<min>${NUMBER}|an?|another|a\\s+couple\\s+of)(?:\\s+more)?(?<plus1>${HALF})?[\\s-]+minutes?(?<plus>${HALF})?(?:(?:\\s+and)?\\s+(?<sec>${NUMBER}|thirty|forty[\\s-]five|fifteen)\\s+seconds?)?|(?<only>${NUMBER}|thirty|forty[\\s-]five|fifteen|sixty|ninety)(?:\\s+more)?[\\s-]+seconds?)`;
const END = '(?:[\\s,-]+(?:please|now|everyone|on\\s+the\\s+(?:clock|timer|screen|board)|timer|countdown|(?:to|for)\\s+(?!(?:go|the\\s+(?:break|bell))\\b)[^.?!]{2,60}))?[\\s.!?]*$';
const GIVE = new RegExp(`${START}(?:give\\s+(?:them|you(?:\\s+(?:all|guys))?|everyone|everybody|the\\s+(?:class|students|kids)|yourselves|us|each\\s+(?:group|team|pair))|you(?:[\'’]?(?:ve|ll))?\\s+(?:all\\s+|guys\\s+)?(?:have|get|got)(?:\\s+got)?|(?:set|start|put)\\s+(?:up\\s+|on\\s+)?(?:a|the|another)?\\s*(?:timer|countdown|clock|stopwatch)?(?:\\s+(?:for|to|of|at|with))?|timer(?:\\s+(?:for|of))?|count\\s+down(?:\\s+from)?)[\\s,:]+(?:(?:about|just|only|exactly|another(?!\\s+min)|a(?!\\s+(?:min|couple)))\\s+)?${LENGTH}${END}`, 'i');
const SHORT = new RegExp(`${START}(?:a\\s+)?${LENGTH}[\\s-]+(?:timer|countdown)[\\s.!?]*$`, 'i');
const MORE = new RegExp(`${START}(?:(?:add|give\\s+(?:them|you|us|everyone|everybody))\\s+(?:another\\s+(?!min))?${LENGTH}(?:\\s+more)?(?:\\s+(?:to\\s+(?:the\\s+)?(?:timer|clock|time|that|it)|please))?)[\\s.!?]*$`, 'i');
const ON_TIMER = '\\s+(?:the|that|this|our)\\s+(?:timer|countdown|clock|stopwatch|stop\\s+watch)';
const only = (body) => new RegExp(`${START}(?:${body})(?:[\\s,]+(?:please|now))?[\\s.!?]*$`, 'i');
const STOP = only(`(?:stop|cancel|end|close|remove|hide|clear|turn\\s+off|finish)${ON_TIMER}|timer\\s+off|time[\'’]?s\\s+up`);
const WATCH = only('(?:(?:start|open|set|use|begin|(?:show|give)(?:\\s+(?:me|us|them))?)\\s+(?:up\\s+)?(?:a|the|another)\\s+)?(?:stopwatch|stop\\s+watch)');
const PAUSE = only(`(?:pause|hold|freeze)${ON_TIMER}`);
const GO_ON = only(`(?:resume|continue|restart|unpause|start)${ON_TIMER}(?:\\s+again)?`);

function secondsOf({ half, min, plus, plus1, sec, only: seconds }) {
  if (half) return 30;
  const words = { thirty: 30, fifteen: 15, sixty: 60, ninety: 90, a: 1, an: 1, another: 1 };
  const number = (text) => { const key = text.toLowerCase().replace(/[\s-]+/g, ' '); return words[key] ?? (key === 'forty five' ? 45 : key === 'a couple of' ? 2 : toNumber(text)); };
  return seconds ? number(seconds) : number(min) * 60 + (plus || plus1 ? 30 : 0) + (sec ? number(sec) : 0);
}

/** @returns {{do: 'start' | 'add', seconds: number} | {do: 'stop' | 'pause' | 'resume' | 'watch'} | null} */
export function readTimer(text, { running = false, up = false } = {}) {
  // "Open your books. You have five minutes to read it."
  const sentences = text.split(/(?<=[.!?])\s+/);
  if (sentences.length > 1) return sentences.map((sentence) => readTimer(sentence, { running, up })).find(Boolean) ?? null;
  if (running) {
    if (!up && WATCH.test(text)) return { do: 'watch' };
    if (up && /^\W*(?:stopwatch|stop\s+watch)\W*$/i.test(text)) return { do: 'stop' };
    if (STOP.test(text)) return { do: 'stop' };
    if (PAUSE.test(text)) return { do: 'pause' };
    if (GO_ON.test(text)) return { do: 'resume' };
    const more = text.match(MORE);
    if (more && /\b(?:add|more|another)\b/i.test(text)) return { do: 'add', seconds: secondsOf(more.groups) };
  }
  if (WATCH.test(text)) return { do: 'watch' };
  const match = text.match(GIVE) ?? text.match(SHORT);
  const seconds = match && secondsOf(match.groups);
  return seconds >= 5 && seconds <= 5400 ? { do: 'start', seconds } : null;
}

const spell = (seconds) => { const m = Math.floor(seconds / 60), s = seconds % 60; return [m && `${m} minute${m === 1 ? '' : 's'}`, s && `${s} seconds`].filter(Boolean).join(' and '); };

/** @param {{$: Function}} parts */
export function createTimer({ $ }) {
  let end = 0, left = 0, ticking = null, away = null, up = false; // `up`: a stopwatch, and `end` is when it began.
  // `left` holds the milliseconds that remain while it is paused
  const box = $('timer');
  const isOn = () => !box.hidden;
  const remaining = () => (left || end - Date.now());
  const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

  function draw() {
    $('timer-more').hidden = up;
    if (up) {
      $('timer-time').textContent = clock(Math.floor((left || Date.now() - end) / 1000));
      box.classList.remove('last', 'over');
      $('timer-pause').hidden = false;
      $('timer-pause').textContent = left ? 'Go on' : 'Pause';
      return;
    }
    const seconds = Math.max(0, Math.ceil(remaining() / 1000));
    $('timer-time').textContent = seconds ? clock(seconds) : 'Time’s up';
    box.classList.toggle('last', seconds > 0 && seconds <= 10);
    box.classList.toggle('over', !seconds);
    $('timer-pause').hidden = !seconds;
    $('timer-pause').textContent = left ? 'Go on' : 'Pause';
    if (seconds) return;
    clearInterval(ticking);
    clearTimeout(away);
    ring();
    away = setTimeout(close, 60000);
  }
  function run() { clearInterval(ticking); clearTimeout(away); box.hidden = false; draw(); if (!left) ticking = setInterval(draw, 250); }
  function close() { clearInterval(ticking); clearTimeout(away); left = 0; box.hidden = true; box.removeAttribute('style'); }

  /** Three soft notes. */
  function ring() {
    const sound = new AudioContext();
    for (const [i, pitch] of [659, 784, 988].entries()) {
      const note = sound.createOscillator(), loud = sound.createGain(), at = sound.currentTime + 0.05 + i * 0.35;
      note.frequency.value = pitch;
      loud.gain.setValueAtTime(0, at);
      loud.gain.linearRampToValueAtTime(0.25, at + 0.03);
      loud.gain.exponentialRampToValueAtTime(0.001, at + 0.9);
      note.connect(loud).connect(sound.destination);
      note.start(at);
      note.stop(at + 1);
      if (i === 2) note.onended = () => sound.close();
    }
  }

  const actions = {
    watch() { up = true; left = 0; end = Date.now(); run(); return 'The stopwatch is running.'; },
    start({ seconds }) { up = false; left = 0; end = Date.now() + seconds * 1000; run(); return `Timer: ${spell(seconds)}.`; },
    add({ seconds }) { if (up) return actions.start({ seconds }); const now = Math.max(0, remaining()) + seconds * 1000; if (left) left = now; else end = Date.now() + now; run(); return `Added ${spell(seconds)}.`; },
    stop() { const time = up && $('timer-time').textContent; close(); return time ? `Stopped at ${time}.` : 'Stopped the timer.'; },
    pause() { if (!left) left = Math.max(1, up ? Date.now() - end : end - Date.now()); run(); return up ? 'Paused the stopwatch.' : 'Paused the timer.'; },
    resume() { if (up) { if (left) { end = Date.now() - left; left = 0; } run(); return 'The stopwatch goes on.'; } if (!left && end <= Date.now()) return 'The time is up. Say how many minutes to start again.'; if (left) { end = Date.now() + left; left = 0; } run(); return 'The timer goes on.'; },
  };
  $('timer-pause').onclick = () => (left ? actions.resume() : actions.pause());
  $('timer-more').onclick = () => actions.add({ seconds: 60 });
  $('timer-close').onclick = close;

  return {
    wants: (text) => Boolean(readTimer(text, { running: isOn(), up })),
    watch: () => actions.watch(),
    /** Tries some words as something for the timer. Null if they are not. */
    take(text) { const wish = readTimer(text, { running: isOn(), up }); return wish && { done: true, message: actions[wish.do](wish) }; },
  };
}
