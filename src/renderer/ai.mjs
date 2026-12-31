// Asks the AI model on this computer, if it has been downloaded, and checks what it says. Without it, everything still works by rules.

import { checkMeaning } from './ai-check.mjs';

const { ai } = window.desktop;
const waiting = new Map(); // id to {done, job}
let state = 'off'; // 'off', 'loading' or 'on'
let slow = false; // on a slow computer a drawing is only improved once the explanation is over
const NO_CARD = 'ai-without-card';
const WEEK = 7 * 24 * 3600 * 1000;
let processor = Date.now() - Number(localStorage.getItem(NO_CARD) ?? 0) < WEEK; // when the graphics card can't run the model. It is tried again after a week.
let starting = null; // stops a start on the graphics card that takes too long
localStorage.removeItem('ai-on'); // version 0.12.0 gave up on graphics cards that only needed a slow start
let failed = false; // then it is not tried again until the app is opened again
let silent = 0; // questions in a row without an answer in time
let count = 0;
let cardWorks = false; // it ran the model since the app was opened
let asleep = false; // nobody uses the app
let notBefore = 0; // when it may be tried again
const watchers = [];

/** The model stopped or never started. Tries once more, without the graphics card. */
function giveUp() {
  clearTimeout(starting);
  const was = state;
  state = 'off';
  silent = 0;
  for (const { done } of waiting.values()) done(null);
  if (was === 'off') return;
  if (was === 'loading' && cardWorks && !processor) { // something else, a game say, is using the card now
    notBefore = Date.now() + 5 * 60000;
    setTimeout(() => { if (!asleep) load(); }, 5 * 60000 + 1000);
    return;
  }
  if (processor) { failed = true; for (const watch of watchers) watch({ type: 'gave-up' }); return; }
  processor = true;
  load();
}

ai.onMessage((message) => {
  if (message.type === 'loaded') { clearTimeout(starting); state = 'on'; if (!processor) cardWorks = true; console.info(`AI model running on the ${message.on}`); }
  // Remembered only if the card can't load the model at all. After a card that stopped answering, the next start tries it again.
  if (message.type === 'load-failed') { if (!processor && !cardWorks) localStorage.setItem(NO_CARD, String(Date.now())); ai.stop(); }
  if (message.type === 'stopped') giveUp();
  if (message.type === 'part') waiting.get(message.id)?.some?.(message.answer);
  if (message.type === 'answer') { const asked = waiting.get(message.id); if (asked && message.took && asked.job === 'explain') slow = message.took > 6000; asked?.done(message.answer); if (message.answer) silent = 0; }
  for (const watch of watchers) watch(message);
});

export const onAi = (watch) => watchers.push(watch);
export const aiIsOn = () => state === 'on';
export const aiIsSlow = () => slow;

/** Loads the model, which takes a few seconds, before it is needed. */
export function warmAi() { asleep = false; return load(); }
/** Waits for a model that is being loaded. True when it can be asked. */
export async function aiReady(patience = 20000) {
  for (const until = Date.now() + patience; state === 'loading' && Date.now() < until;) await new Promise((resolve) => setTimeout(resolve, 200));
  return state === 'on';
}
async function load() {
  if (failed || state !== 'off' || Date.now() < notBefore || !(await ai.status()).ready || state !== 'off') return;
  state = 'loading';
  ai.load({ processor });
  if (!processor) starting = setTimeout(() => ai.stop(), 120000);
}

/** Frees the graphics card and the memory while nobody uses the app. `warmAi` brings the model back. */
export function restAi() {
  asleep = true;
  if (state !== 'on' || waiting.size) return;
  state = 'off';
  silent = 0;
  ai.rest();
}

/** @returns {Promise<object|null>} null if there is no model, or no answer in time */
function ask(job, question, patience, some) {
  if (state !== 'on') return Promise.resolve(null);
  const id = ++count;
  return new Promise((resolve) => {
    const finish = (answer) => { clearTimeout(timer); waiting.delete(id); resolve(answer); };
    const timer = setTimeout(() => {
      ai.cancel(id);
      if (job === 'explain') slow = true;
      if (job === 'find') { late += 1; if (late >= 2) noFindBefore = Date.now() + 120000; finish(null); return; } // short of time, not broken
      silent += 1;
      finish(null);
      if (silent >= 2 && !processor) ai.stop(); // it hangs: start again without the graphics card
    }, patience);
    waiting.set(id, { done: finish, job, some });
    ai.ask({ id, job, ask: question });
  });
}

export const askDrawing = ({ said, topic, kind }) => ask('explain', { said, topic, kind }, 40000);
/** Questions about a passage, or null. `some` gets the ones that are finished, while the rest is being written. */
export const askQuestions = (passage, some, level) => ask('questions', { passage, level }, 45000, some);
/** Questions with a right and three wrong answers, or null. */
export const askChoices = (passage, some) => ask('choices', { passage }, 45000, some);
/** What a warm-up before a passage begins with: {about, see, asks, kind}, or null. */
export const askWarmUp = (title, passage) => ask('warmup', { title, passage }, 30000);
/** Pairs of a right and a wrong sentence about a passage, or null. */
export const askPairs = async (title, passage) => (await ask('guess', { title, passage }, 60000))?.pairs ?? null;
/** The main idea of a paragraph in a few easy words, or null. */
export async function askGist(paragraph, before) {
  const idea = (await ask('gist', { paragraph, before }, 12000))?.idea?.replace(/\s+/g, ' ').replace(/[\s.]+$/, '').trim();
  return idea && idea.split(' ').length >= 2 && !/^(?:the|this)\s+paragraph\b/i.test(idea) ? idea : null;
}
/** Which of some sentences show what the teacher named, by place in the list. None without the model, or when it is slow. */
let late = 0, noFindBefore = 0;
export async function askSentences(what, sentences) {
  if (state !== 'on' || waiting.size || Date.now() < noFindBefore) return [];
  const answer = await ask('find', { what, sentences }, 6000);
  if (answer) late = 0;
  return (answer?.sentences ?? []).map((number) => number - 1).filter((i) => sentences[i] !== undefined);
}
/** Null at once while a drawing is being made: nobody waits for a meaning behind it. */
export async function askMeaning(word, sentence) {
  if ([...waiting.values()].some(({ job }) => job !== 'meaning')) return null;
  const answer = await ask('meaning', { word, sentence }, 8000);
  return answer && checkMeaning(answer.meaning, word);
}
