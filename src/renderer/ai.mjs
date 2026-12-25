// Asks the AI model on this computer, if it has been downloaded, and checks what it says. Without it, everything still works by rules.

import { checkMeaning } from './ai-check.mjs';

const { ai } = window.desktop;
const waiting = new Map(); // id to {done, job}
let state = 'off'; // 'off', 'loading' or 'on'
let slow = false; // on a slow computer a drawing is only improved once the explanation is over
let processor = localStorage.getItem('ai-on') === 'processor'; // when the graphics card can't run the model
let failed = false; // then it is not tried again until the app is opened again
let silent = 0; // questions in a row without an answer in time
let count = 0;
const watchers = [];

/** The model stopped or never started. Tries once more, without the graphics card. */
function giveUp() {
  const was = state;
  state = 'off';
  silent = 0;
  for (const { done } of waiting.values()) done(null);
  if (was === 'off') return;
  if (processor) { failed = true; for (const watch of watchers) watch({ type: 'gave-up' }); return; }
  processor = true;
  warmAi();
}

ai.onMessage((message) => {
  if (message.type === 'loaded') { state = 'on'; if (processor) localStorage.setItem('ai-on', 'processor'); console.info(`AI model running on the ${message.on}`); }
  if (message.type === 'load-failed') { ai.stop(); }
  if (message.type === 'stopped') giveUp();
  if (message.type === 'answer') { const asked = waiting.get(message.id); if (asked && message.took && asked.job === 'explain') slow = message.took > 6000; asked?.done(message.answer); if (message.answer) silent = 0; }
  for (const watch of watchers) watch(message);
});

export const onAi = (watch) => watchers.push(watch);
export const aiIsOn = () => state === 'on';
export const aiIsSlow = () => slow;

/** Loads the model, which takes a few seconds, before it is needed. */
export async function warmAi() {
  if (failed || state !== 'off' || !(await ai.status()).ready || state !== 'off') return;
  state = 'loading';
  ai.load({ processor });
}

/** @returns {Promise<object|null>} null if there is no model, or no answer in time */
function ask(job, question, patience) {
  if (state !== 'on') return Promise.resolve(null);
  const id = ++count;
  return new Promise((resolve) => {
    const finish = (answer) => { clearTimeout(timer); waiting.delete(id); resolve(answer); };
    const timer = setTimeout(() => {
      ai.cancel(id);
      if (job === 'explain') slow = true;
      silent += 1;
      finish(null);
      if (silent >= 2 && !processor) ai.stop(); // it hangs: start again without the graphics card
    }, patience);
    waiting.set(id, { done: finish, job });
    ai.ask({ id, job, ask: question });
  });
}

export const askDrawing = ({ said, topic, kind }) => ask('explain', { said, topic, kind }, 40000);
/** Null at once while a drawing is being made: nobody waits for a meaning behind it. */
export async function askMeaning(word, sentence) {
  if ([...waiting.values()].some(({ job }) => job === 'explain')) return null;
  const answer = await ask('meaning', { word, sentence }, 8000);
  return answer && checkMeaning(answer.meaning, word);
}
