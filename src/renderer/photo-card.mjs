// "Show a picture of puzzles": one large photo for the whole class.

import { readSwap, sourceOf } from './photo-talk.mjs';
import { readUnpicture } from './board-talk.mjs';

const make = (tag, props = {}, ...children) => { const element = Object.assign(document.createElement(tag), props); element.append(...children); return element; };
const nameOf = (topic) => { const name = topic.trim().replace(/^(?:the|an?|some)\s+(?=\S)/i, ''); return name[0].toUpperCase() + name.slice(1); };
const MORE = /^\W*(?:(?:okay|ok|now|and|please|can\s+(?:you|we)|let['’]?s)[\s,.]+)*(?:(?:show|see|try|find|get)\s+(?:(?:me|us)\s+)?)?(?:(?:another|a\s+different|one\s+more)(?:\s+(?:one|picture|photo|image))?|(?:the\s+)?next\s+(?:picture|photo|image))(?:[\s,]+(?:please|now))?\W*$/i;

/**
 * @param {{desktop: object, activities: object, say: Function, warn: Function, drawing(topic: string): HTMLElement | null, loadDrawings(): void,
 *   lookUp(topic: string): Promise<{done, message}>, where(): string}} app `where` tells when something else has come on the screen. `drawing` is the small drawing for when there is no photo that is sure to be right
 */
export function createPhotoCard({ desktop, activities, say, warn, drawing, loadDrawings, lookUp, where }) {
  let now = null; // {topic, file}
  const isShown = () => Boolean(now) && activities.shows === 'photo';
  function show(topic, picture) {
    const file = picture && sourceOf(picture)?.file, mine = { topic, file }, image = picture ? make('img', { src: picture, alt: nameOf(topic) }) : drawing(topic);
    activities.own('', [make('figure', { className: picture ? 'large-photo' : 'large-photo drawn' }, image, make('figcaption', { textContent: nameOf(topic) }))], { kind: 'photo', again: picture && (() => report(another(false))), againText: 'Another picture', gone() { if (now === mine) now = null; } });
    now = mine;
  }
  const report = async (work) => { const { done, message } = await work; if (message) (done ? say : warn)(message); };
  let run = 0;
  async function another(bad) {
    const { topic, file } = now, mine = now, my = ++run;
    const found = await desktop.photo(topic, file || '?', bad, true).catch(() => null);
    if (my !== run || now !== mine || !isShown()) return { done: true, message: '' };
    if (!found) return { done: false, message: 'I couldn\'t get another picture. Check the internet connection.' };
    if (found.picture) { show(topic, found.picture); return { done: true, message: `Here is another picture of ${topic}.` }; }
    if (!bad) return { done: false, message: `I have no other good picture of ${topic}.` };
    if (drawing(topic)) show(topic, null); else activities.close();
    return { done: true, message: `I have no other good picture of ${topic}, so I took it away.` };
  }
  return {
    async open(topic) {
      const my = ++run, at = where();
      loadDrawings();
      const looking = desktop.photo(topic, '', false, true).catch(() => null), finish = async (found) => {
        if (my !== run || where() !== at) return { done: true, message: '' }; // the lesson has gone on
        if (found?.picture) { show(topic, found.picture); return { done: true, message: `Here is a picture of ${topic}. Say “change the picture” for another one.` }; }
        if (drawing(topic)) { show(topic, null); return { done: true, message: found ? `I have no photo of ${topic} that is surely right, so here is a drawing.` : `I couldn't get a photo of ${topic}. Here is a drawing. Check the internet connection.` }; }
        return found ? lookUp(topic) : { done: false, message: `I couldn't get a picture of ${topic}. Check the internet connection.` };
      };
      // On slow internet the lesson goes on, and the picture comes when it comes.
      const soon = await Promise.race([looking, new Promise((resolve) => { setTimeout(resolve, 2500, 'later'); })]);
      if (soon !== 'later') return finish(soon);
      report(looking.then(finish));
      return { done: true, message: `Looking for a picture of ${topic}…` };
    },
    /** Another PDF: a picture that is still on its way stays away. */
    stop() { run += 1; },
    wants: (text) => isShown() && Boolean(readSwap(text) || readUnpicture(text) || MORE.test(text)),
    async take(text) {
      if (!isShown()) return null;
      const swap = readSwap(text);
      if (swap?.of && nameOf(swap.of).toLowerCase() !== nameOf(now.topic).toLowerCase()) return this.open(swap.of);
      if (swap || MORE.test(text)) return now.file ? another(Boolean(swap?.bad)) : this.open(now.topic); // after a drawing, perhaps there is internet again
      if (readUnpicture(text)) { activities.close(); return { done: true, message: 'Took the picture away.' }; }
      return null;
    },
  };
}
