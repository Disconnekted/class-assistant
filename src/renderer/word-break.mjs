// "Break up photosynthesis": a long word in its syllables, which light up one after another, and what its parts mean.
// Nothing is said aloud: the teacher says it, and the class repeats.

import { only } from './activity-talk.mjs';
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
const AGAIN = only('(?:say|read|show|play|do)\\s+(?:it|that|the\\s+(?:word|parts|syllables))(?:\\s+(?:again|once\\s+more|one\\s+more\\s+time|slowly|slower|more\\s+slowly)){0,2}|once\\s+more|one\\s+more\\s+time|again|slower|more\\s+slowly');
const SLOWER = /\bslow/i;

/**
 * @param {{desktop: object, find(word: string): Promise<string | null>, last(): string | null, justNow(): boolean, meaning(word: string): Promise<string>,
 *   show(content: HTMLElement[], word: string): void, isShown(): boolean}} app
 *   `find`: the word on the page that sounds like this one. `show` puts it on the card.
 */
export function createWordBreaker({ desktop, find, last, justNow, meaning, show, isShown }) {
  let run = 0, now = null;
  const wait = (time) => new Promise((resolve) => setTimeout(resolve, time));

  /** Each part lights up, slowly enough to say it, and then they come together. */
  async function play(slow = false) {
    const my = ++run, { row } = now, on = () => my === run && isShown() && row.isConnected;
    row.classList.remove('whole');
    for (const tile of row.children) tile.classList.remove('now');
    await wait(500);
    for (const tile of row.children) {
      if (!on()) return;
      tile.classList.add('now');
      await wait(slow ? 1500 : 800);
      tile.classList.remove('now');
    }
    if (on()) row.classList.add('whole');
  }
  function stop() { run += 1; now = null; }

  async function open(said) {
    const my = ++run;
    let word = said ?? last();
    if (!word) return { done: false, message: 'Tell me which word.' };
    word = word.toLowerCase().replace(/[’]/g, "'").replace(/'s$/, '');
    let found = await desktop.words.syllables(word);
    if (!found) { const near = await find(word); if (near) { word = near.toLowerCase(); found = await desktop.words.syllables(word); } }
    const parts = found?.parts ?? guessSyllables(word); // a word that is on no list
    const pieces = await meaningParts(word, (list) => desktop.words.lookAll(list.map((one) => [one]))).catch(() => null);
    if (my !== run) return { done: true, message: '' };
    const row = make('div', { className: 'word-syllables' }, ...parts.map((part, i) => make('span', { textContent: part, className: i === found?.strong && parts.length > 1 ? 'strong' : '' })));
    const table = pieces && make('div', { className: 'word-pieces' }, ...pieces.map(({ text, means }) => make('div', { className: means ? '' : 'middle' }, make('b', { textContent: text }), make('span', { textContent: means }))));
    const tells = make('p', { className: 'word-means' });
    show([row, table, tells].filter(Boolean), word);
    now = { row };
    meaning(word).then((text) => { tells.textContent = text; }).catch(() => {});
    play();
    return { done: true, message: found ? `“${word}” has ${parts.length} syllable${parts.length === 1 ? '' : 's'}. Say “show it again” to see them light up once more.` : `“${word}” is not on my list, so this is a guess.` };
  }
  const again = (text = '') => { play(SLOWER.test(text)); return { done: true, message: 'Once more.' }; };
  const wished = (text) => { const one = readBreak(text); return one && (!one.loose || (now && isShown()) || justNow()) ? one : null; };

  return {
    open, stop, again,
    wants: (text) => Boolean(wished(text) || (now && isShown() && AGAIN.test(text))),
    /** Tries some words as something for this. Null if they are not. */
    async take(text) {
      if (now && isShown() && AGAIN.test(text)) return again(text);
      const wish = wished(text);
      return wish && (wish.word || last()) ? open(wish.word) : null;
    },
  };
}
