// What the class sees over the page: a cover ("Hide the screen") and the teacher's words in large letters ("Turn on the captions").

const START = '^\\W*(?:(?:okay|ok|so|and|now|then|well|alright|right|good|great|please|(?:can|could)\\s+(?:you|we)|let[\'’]?s|let\\s+(?:me|us)|i[\'’]?(?:ll|m\\s+going\\s+to))[\\s,.]+)*';
const only = (body) => new RegExp(`${START}(?:${body})(?:[\\s,]+(?:please|now|again|for\\s+(?:a\\s+)?(?:now|moment|second|minute|bit)|everyone))*[\\s.!?]*$`, 'i');
const SCREEN = '(?:the|my)\\s+(?:screen|display)';
// "Cover the page" and "turn off the TV" are things for people to do.
const HIDE = only(`(?:hide|cover(?:\\s+up)?|blank(?:\\s+out)?|black(?:\\s+out)?|turn\\s+off)\\s+${SCREEN}|hide\\s+the\\s+page|turn\\s+${SCREEN}\\s+off|(?:black|blank)\\s+screen`);
const SHOW = only(`(?:show|uncover|reveal|unhide|bring\\s+back|turn\\s+on|open)\\s+(?:me\\s+|us\\s+|them\\s+)?(?:${SCREEN}|the\\s+(?:whole\\s+)?page|it|everything)|turn\\s+${SCREEN}\\s+(?:back\\s+)?on|screen\\s+on`);
const CAPTIONS = '(?:the\\s+|live\\s+|my\\s+)*(?:captions?|subtitles?)';
const ON = only(`(?:turn\\s+on|show|start|open|put\\s+on|switch\\s+on)\\s+${CAPTIONS}|(?:turn|put|switch)\\s+${CAPTIONS}\\s+(?:back\\s+)?on|${CAPTIONS}\\s+on`);
const OFF = only(`(?:turn\\s+off|hide|stop|close|remove|switch\\s+off)\\s+${CAPTIONS}|(?:turn|switch)\\s+${CAPTIONS}\\s+off|${CAPTIONS}\\s+off|no\\s+(?:more\\s+)?(?:captions|subtitles)`);

/** @returns {'hide' | 'show' | 'captions' | 'no captions' | null} */
export function readScreen(text, { hidden = false } = {}) {
  if (HIDE.test(text)) return 'hide';
  if (hidden && SHOW.test(text)) return 'show';
  return ON.test(text) ? 'captions' : OFF.test(text) ? 'no captions' : null;
}

/**
 * "Hide the screen. Give them five minutes": the part for the screen, and what is left to do.
 * @returns {{wish: string, rest: string} | null}
 */
export function splitScreen(text, state) {
  const whole = readScreen(text, state);
  if (whole) return { wish: whole, rest: '' };
  const first = text.match(/^(.+?)[\s,]+(?:and\s+then|and|then)\s+(\S.*)$/is);
  const parts = first && readScreen(first[1], state) ? [first[1], first[2]] : text.split(/(?<=[.!?])\s+/);
  const at = parts.length > 1 ? parts.findIndex((part) => readScreen(part, state)) : -1;
  return at < 0 ? null : { wish: readScreen(parts[at], state), rest: parts.filter((_, i) => i !== at).join(' ') };
}

/** How long a caption stays: time to read it slowly, in milliseconds. */
export const readingTime = (text) => Math.min(14000, 3000 + text.split(/\s+/).length * 450);

/** Adds words to a running caption. A very long one loses its oldest sentences, which have moved off the screen long ago. */
export function joinCaption(before, text) {
  const all = `${before} ${text}`.trim();
  return all.split(/\s+/).length > 160 ? all.split(/\s+/).slice(-80).join(' ') : all;
}

/**
 * @param {{$: Function, onChange: (on: boolean) => void, knowsTeacher: () => boolean, isAsking: () => boolean}} parts
 *   `onChange` hears whether captions are on. Without a learned voice there are none, because students' words must not be shown.
 */
export function createScreen({ $, onChange = () => {}, knowsTeacher = () => true, isAsking = () => false }) {
  const cover = $('cover'), captions = $('captions');
  let on = false, leaving = null, before = ''; // `before`: what was said just before the sentence that is still going on
  const words = Object.assign(captions.ownerDocument?.createElement?.('span') ?? {}, { textContent: '' });
  const clear = () => { captions.hidden = true; before = ''; words.textContent = ''; };
  const actions = {
    hide() { if (isAsking()) return 'Answer the question first.'; cover.hidden = false; return 'The screen is hidden. Say “show the screen” to end it.'; },
    show() { cover.hidden = true; return 'Showing the screen.'; },
    captions() { if (!knowsTeacher()) return 'Captions show only your words, so I need to know your voice first. Choose “Learn my voice” under “What I heard”.'; on = true; document.body.classList.add('with-captions'); onChange(on); return 'Captions are on. Your words appear on the screen, and nothing is saved.'; },
    'no captions'() { on = false; clearTimeout(leaving); clear(); document.body.classList.remove('with-captions'); onChange(on); return 'Captions are off.'; },
  };
  captions.replaceChildren?.(words);
  cover.onclick = actions.show;
  return {
    get isHidden() { return !cover.hidden; },
    get hasCaptions() { return on; },
    show: actions.show,
    toggleCaptions: () => actions[on ? 'no captions' : 'captions'](),
    wants: (text) => Boolean(splitScreen(text, { hidden: !cover.hidden })),
    /** Tries some words as something for the screen. Null if they are not. `rest` is what else was said. */
    take(text) { const found = splitScreen(text, { hidden: !cover.hidden }); return found && { message: actions[found.wish](), rest: found.rest }; },
    /** What the teacher just said. `going`: the words so far of a sentence that isn't over. The newest lines stay, older ones move up and out. */
    caption(text, going = false) {
      if (!on || !text.trim() || !knowsTeacher()) return;
      clearTimeout(leaving);
      const all = joinCaption(before, text.trim());
      if (!going) before = all;
      words.textContent = all;
      captions.hidden = false;
      leaving = setTimeout(clear, going ? 14000 : readingTime(text));
    },
  };
}
