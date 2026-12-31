// "Break up photosynthesis": a long word in its syllables, each said aloud, what its parts mean, and then the whole word again.

import { only } from './activity-talk.mjs';
import { bestVoice } from './reader.mjs';
import { guessSyllables, meaningParts } from './word-parts.mjs';

const make = (tag, props = {}, ...children) => { const element = Object.assign(document.createElement(tag), props); element.append(...children.filter((one) => one != null)); return element; };
const WORD = "[\"“']?(?<word>\\p{L}+(?:[-’']\\p{L}+)?)[\"”']?";
const THE = '(?:(?:the|this|that)\\s+(?:long\\s+|big\\s+|hard\\s+)?word\\s+)?';
const wish = (body) => new RegExp(only(body).source, 'iu');
const PIECES = '(?:\\s+in(?:to)?\\s+(?:its\\s+|the\\s+|small(?:er)?\\s+)*(?:parts?|pieces?|syllables?|chunks?))';
const BREAKS = [
  wish(`(?:break|split)\\s+up\\s+${THE}${WORD}${PIECES}?`),
  wish(`(?:break|split)\\s+${THE}${WORD}\\s+up${PIECES}?`),
  wish(`(?:break|split|cut|divide)\\s+(?:(?:up|down)\\s+)?${THE}${WORD}(?:\\s+(?:up|down))?${PIECES}`),
  wish(`(?:break|split)\\s+(?:down\\s+)?(?:the|this|that)\\s+(?:long\\s+|big\\s+|hard\\s+)?word\\s+${WORD}(?:\\s+down)?`), // "Break down the problem" is about something else
  wish(`(?:show(?:\\s+(?:me|us|them))?|what\\s+are)\\s+the\\s+(?:syllables\\s+(?:of|in)\\s+(?:(?:the|this|that)\\s+(?:long\\s+)?word\\s+)?|parts\\s+(?:of|in)\\s+(?:the|this|that)\\s+(?:long\\s+)?word\\s+)${WORD}`),
  wish(`(?:sound\\s+out|pronounce)\\s+${THE}${WORD}`),
  wish(`how\\s+(?:do|can|should|would)\\s+(?:you|we|i|they)\\s+(?:say|pronounce)\\s+${THE}${WORD}`),
  wish(`how\\s+is\\s+${THE}${WORD}\\s+(?:said|pronounced)`),
  wish(`say\\s+${THE}${WORD}\\s+(?:slowly|in\\s+(?:parts|syllables))`),
];
const THAT_WORD = only(`(?:break|split)\\s+(?:up\\s+|down\\s+)?(?:the|this|that)\\s+(?:long\\s+|last\\s+)?word(?:\\s+(?:up|down))?${PIECES}?|(?:sound\\s+out|pronounce)\\s+(?:the|this|that)\\s+word|how\\s+(?:do|can)\\s+(?:you|we)\\s+(?:say|pronounce)\\s+(?:the|this|that)\\s+word`);
// "Break up into groups", "split the class", "how do you say it?" when nothing was asked before
const NO_WORD = /^(?:in|into|the|them|us|you|your|our|my|a|an|and|for|now|class|everyone|everybody|students?|groups?|pairs?|teams?|partners?|sentences?|paragraphs?|passages?|pages?|syllables?|parts?|words?|time|hello|hi|sorry|please|yes|no|so|something|anything|what|hello|goodbye|thanks?|break|apart|down|up)$/i;
const IT = /^(?:it|this|that)$/i;

/** @returns {{word: string | null, loose?: true} | null} `null` for a word: the one that was talked about last. `loose`: "break it up" may be about anything. */
export function readBreak(text) {
  if (THAT_WORD.test(text)) return { word: null };
  for (const pattern of BREAKS) {
    const word = text.match(pattern)?.groups.word;
    if (!word) continue;
    if (IT.test(word)) return { word: null, loose: true };
    if (/^word$/i.test(word)) return { word: null };
    return NO_WORD.test(word) ? null : { word };
  }
  return null;
}
const AGAIN = only('(?:say|read|play|do)\\s+(?:it|that|the\\s+(?:word|parts|syllables))(?:\\s+(?:again|once\\s+more|one\\s+more\\s+time|slowly|slower|more\\s+slowly)){0,2}|once\\s+more|one\\s+more\\s+time|again|slower|more\\s+slowly');
const ENOUGH = only('stop(?:\\s+(?:it|that|talking))?|(?:be\\s+)?quiet|that[\'’]?s\\s+enough|enough');
const SLOWER = /\bslow/i;

/**
 * @param {{desktop: object, find(word: string): Promise<string | null>, last(): string | null, justNow(): boolean, isWish(text: string): boolean, meaning(word: string): Promise<string>,
 *   show(content: HTMLElement[], word: string): void, isShown(): boolean, onTalk(on: boolean): void, synth?: () => SpeechSynthesis}} app
 *   `find`: the word on the page that sounds like this one. `show` puts it on the card.
 */
export function createWordBreaker({ desktop, find, last, justNow, isWish, meaning, show, isShown, onTalk, synth = () => window.speechSynthesis }) {
  let run = 0, now = null, slow = false, playing = false, ended = 0;
  const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

  async function voiceNow() {
    if (!synth()) return null;
    if (!synth().getVoices().length) await Promise.race([new Promise((resolve) => synth().addEventListener?.('voiceschanged', resolve, { once: true })), wait(1500)]);
    return bestVoice(synth().getVoices());
  }
  /** Says something, and is done when it is over. */
  const say = (text, voice, rate) => new Promise((resolve) => {
    const words = new SpeechSynthesisUtterance(text);
    Object.assign(words, { voice, lang: 'en-US', rate, onend: resolve, onerror: resolve });
    synth().speak(words);
    setTimeout(resolve, 2500 + text.length * 200 / rate); // now and then Windows never says that it has ended
  });

  /** Each part lights up while it is said, and then they come together. */
  async function play() {
    const my = ++run, { row, word, sounds, strong } = now;
    const on = () => my === run && isShown() && row.isConnected;
    synth()?.cancel();
    row.classList.remove('whole');
    const voice = await voiceNow();
    if (!on()) return;
    if (voice) { playing = true; onTalk(true); }
    try {
      await wait(500);
      for (const [i, tile] of [...row.children].entries()) {
        if (!on()) return;
        tile.classList.add('now');
        if (voice && sounds) await say(sounds[i], voice, slow ? 0.55 : 0.75); else await wait(700);
        await wait(i === strong ? 260 : 180);
        tile.classList.remove('now');
      }
      if (!on()) return;
      row.classList.add('whole');
      await wait(450);
      if (voice && on()) await say(word, voice, slow ? 0.65 : 0.85);
    } finally {
      for (const tile of row.children) tile.classList.remove('now');
      if (my === run) { slow = false; if (voice) quiet(); }
    }
  }
  const quiet = () => { if (!playing) return; playing = false; ended = Date.now(); onTalk(false); };
  function stop() { if (!now) return; run += 1; synth()?.cancel(); quiet(); now = null; }

  async function open(said) {
    const my = ++run;
    let word = said ?? last();
    if (!word) return { done: false, message: 'Tell me which word.' };
    word = word.toLowerCase().replace(/[’]/g, "'").replace(/'s$/, '');
    let found = await desktop.words.syllables(word);
    if (!found) { const near = await find(word); if (near) { word = near.toLowerCase(); found = await desktop.words.syllables(word); } }
    const [senses] = found ? [[1]] : await desktop.words.lookAll([[word]]);
    if (my !== run) return { done: true, message: '' };
    // One syllable, or a word that is on no list.
    const guess = found ? null : guessSyllables(word), parts = found?.parts ?? guess;
    const row = make('div', { className: 'word-syllables' }, ...parts.map((part, i) => make('span', { textContent: part, className: i === found?.strong && parts.length > 1 ? 'strong' : '' })));
    const pieces = await meaningParts(word, (list) => desktop.words.lookAll(list.map((one) => [one]))).catch(() => null);
    if (my !== run) return { done: true, message: '' };
    const table = pieces && make('div', { className: 'word-pieces' }, ...pieces.map(({ text, means }) => make('div', { className: means ? '' : 'middle' }, make('b', { textContent: text }), make('span', { textContent: means }))));
    const tells = make('p', { className: 'word-means' });
    synth()?.cancel();
    show([row, table, tells].filter(Boolean), word);
    now = { word, row, sounds: found?.sounds ?? (parts.length === 1 ? [word] : null), strong: found?.strong ?? -1 };
    meaning(word).then((text) => { tells.textContent = text; }).catch(() => {});
    play();
    const count = `${parts.length} syllable${parts.length === 1 ? '' : 's'}`;
    return { done: true, message: found || senses?.length && parts.length === 1 ? `“${word}” has ${count}. Say “say it again” to hear it once more.` : `“${word}” is not on my list, so this is a guess.` };
  }
  const again = (text = '') => { slow = SLOWER.test(text); play(); return { done: true, message: 'Once more.' }; };

  const wished = (text) => { const one = readBreak(text); return one && (!one.loose || (now && isShown()) || justNow()) ? one : null; };
  return {
    open, stop, again,
    /** Whether what is heard now may be its own voice. */
    get talking() { return playing || Date.now() - ended < 2500; },
    /** Its own voice, coming back through the microphone: anything but a wish while it speaks, and the word itself just after. */
    isOwn: (text) => (playing ? !AGAIN.test(text) && !ENOUGH.test(text) && !/\b(?:stop|close|next)\b/i.test(text) && !isWish(text) : Boolean(now) && text.split(/\s+/).length < 4 && text.toLowerCase().includes(now.word)),
    wants: (text) => Boolean(wished(text) || (playing && ENOUGH.test(text)) || (now && isShown() && AGAIN.test(text))),
    /** Tries some words as something for this. Null if they are not. */
    async take(text) {
      if (now && isShown() && AGAIN.test(text)) return again(text);
      if (playing && ENOUGH.test(text)) { run += 1; synth()?.cancel(); for (const tile of now.row.children) tile.classList.remove('now'); now.row.classList.add('whole'); slow = false; quiet(); return { done: true, message: 'Stopped.' }; }
      const wish = wished(text);
      return wish && (wish.word || last()) ? open(wish.word) : null;
    },
  };
}
