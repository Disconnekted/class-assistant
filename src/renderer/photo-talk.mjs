// "Change the picture", "Another picture of water", "That's the wrong picture": a photo is swapped for another one.

const SOFT = "^\\W*(?:(?:okay|ok|oh|no|wait|sorry|please|and|now|so|then|hmm+|let['’]?s|(?:can|could)\\s+(?:you|we))[\\s,.!]+)*";
const PHOTO = '(?:picture|photo|image)', END = "(?:[\\s,]+(?:please|now|instead))*[\\s.!?]*$";
const OF = '(?:\\s+(?:of|for|from)\\s+(?:the\\s+|an?\\s+)?(?<what>[^.!?,]+?))?';
const PATTERNS = [
  `(?:(?:show|find|get|give|use|try|put|add)\\s+(?:(?:me|us)\\s+)?)?(?:another|a\\s+(?:different|better|new)|a\\s+real)\\s+${PHOTO}${OF}`,
  `(?:change|swap|switch|replace|fix)\\s+(?:the\\s+|that\\s+|this\\s+)?${PHOTO}${OF}`,
  `(?:change|swap|switch|replace|fix)\\s+(?:the\\s+|that\\s+|this\\s+)?(?<what>[^.!?,]+?)(?:['’]s)?\\s+${PHOTO}`,
  `(?:(?:that|this|it)(?:['’]s|\\s+is)\\s+)?(?:the\\s+|a\\s+)?(?:wrong|bad)\\s+${PHOTO}${OF}`,
  `(?:that|this|it)(?:\\s+is\\s+not|\\s+isn['’]?t|['’]s\\s+not)\\s+(?:a\\s+|the\\s+)?(?:good|right|real)\\s+${PHOTO}${OF}`,
  `(?:that|this|it)(?:\\s+is\\s+not|\\s+isn['’]?t|['’]s\\s+not)\\s+(?:a\\s+)?${PHOTO}\\s+(?:of|for)\\s+(?:the\\s+|an?\\s+)?(?<what>[^.!?,]+?)`,
  `(?:that|this|the)\\s+${PHOTO}${OF}\\s+(?:is|looks)\\s+(?:wrong|bad|not\\s+(?:right|good))`,
].map((body) => new RegExp(`${SOFT}(?:${body})${END}`, 'i'));
const WRONG = 3; // from this pattern on, the picture is called wrong: it must never come back for that word
/** What picture is to be swapped. `of` is undefined when none is named, and `bad` says that it is wrong. Null if the words are about something else. @returns {{do: 'swap', of?: string, bad?: true} | null} */
export function readSwap(text) {
  const found = PATTERNS.map((pattern) => text.match(pattern)), match = found.find(Boolean), bad = found.indexOf(match) >= WRONG || /\b(?:fix|real)\b/i.test(text), what = match?.groups.what?.trim();
  return match && !/^(?:your|my|on|in|page|one|it|that|this)\b|\b(?:your|page|book|notebook|to|into)\b/i.test(what ?? '') ? { do: 'swap', ...(what && { of: what }), ...(bad && { bad: true }) } : null;
}

/** "Change the first picture": which of so many. -1 if the words name something else. */
export const placeIn = (of, count) => { const at = ['first', 'second', 'third', 'fourth'].indexOf(of?.toLowerCase()); return /^last$/i.test(of ?? '') ? count - 1 : at < count ? at : -1; };

/** The word and the file of a photo, which are kept in its address. */
export const sourceOf = (picture) => { const [, topic, file] = picture?.match(/^data:image\/\w+;topic=([^;,]*);file=([^;,]*);/) ?? []; return topic === undefined ? null : { topic: decodeURIComponent(topic), file: decodeURIComponent(file) }; };
