// "Hide the marks" shows the clean page, so that students try to remember. "Show the marks" brings them back. Nothing is deleted.

const START = '^\\W*(?:(?:okay|ok|so|and|now|then|well|alright|right|good|great|please|(?:can|could)\\s+(?:you|we)|let[\'’]?s|let\\s+(?:me|us)|i[\'’]?(?:ll|m\\s+going\\s+to))[\\s,.]+)*';
const only = (body) => new RegExp(`${START}(?:${body})(?:[\\s,]+(?:please|now|again|back|on\\s+(?:the|this)\\s+page|for\\s+(?:a\\s+)?(?:now|moment|second|minute|bit)|everyone))*[\\s.!?]*$`, 'i');
const KINDS = {
  all: "marks?|markings?|annotations?|colou?rs|highlights\\s+and\\s+(?:notes|underlines)", highlight: 'highlights?|highlighting', underline: 'underlin(?:es?|ing)',
  note: '(?:written\\s+)?notes?', pen: 'circles?', answer: 'answers',
};
const WHOSE = '(?:all\\s+(?:of\\s+)?)?(?:(?:the|my|our|these|those)\\s+)(?:other\\s+)?';
const HIDE = Object.entries(KINDS).map(([kind, names]) => [kind, only(`(?:hide|cover(?:\\s+up)?|turn\\s+off)\\s+${WHOSE}(?:${names})|turn\\s+${WHOSE}(?:${names})\\s+off${kind === 'all' ? "|hide\\s+everything\\s+(?:that\\s+)?(?:i|we)(?:['’]ve)?\\s+marked" : ''}`)]);
const CLEAN = only('(?:show|see)\\s+(?:(?:me|us)\\s+)?(?:the\\s+)?(?:clean|empty|unmarked)\\s+page|(?:show\\s+)?the\\s+page\\s+without\\s+(?:the\\s+|any\\s+)?marks');
const SHOW = only(`(?:show|unhide|uncover|reveal|turn\\s+on|bring\\s+back)\\s+(?:(?:me|us)\\s+)?(?:${WHOSE}(?:${Object.values(KINDS).join('|')})|everything|them(?:\\s+all)?)|bring\\s+(?:them|${WHOSE}(?:${Object.values(KINDS).join('|')}))\\s+back|turn\\s+${WHOSE}(?:marks|highlights)\\s+(?:back\\s+)?on`);

/** @param {{hidden?: string, board?: boolean}} state `board`: a mind map or drawing is open.
 * @returns {{hide: string} | {show: true} | null} `hide` is a kind of mark, or 'all'. */
export function readHideMarks(text, { hidden = null, board = false } = {}) {
  // On a board, "show everything" and "hide the answers" are about its boxes.
  if (board && !/\b(?:mark(?:s|ings?)|annotations?|highlight(?:s|ing)|underlin(?:es|ing)|notes|circles)\b/i.test(text)) return null;
  if (CLEAN.test(text)) return { hide: 'all' };
  const found = HIDE.find(([, pattern]) => pattern.test(text));
  if (found) return { hide: found[0] };
  return hidden && SHOW.test(text) ? { show: true } : null;
}

/** Whether a mark is out of sight. */
export const isHidden = (mark, hidden) => hidden === 'all' || (hidden === 'answer' ? Boolean(mark.answer) : Boolean(hidden) && mark.type === hidden);
