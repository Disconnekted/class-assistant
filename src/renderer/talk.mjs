// Tells ordinary classroom talk from instructions. Only for spoken words: what is typed is always meant for the app.

const START = '^\\W*(?:(?:okay|ok|so|and|now|well|then|but|right|alright|good|great|everyone|class|please)[\\s,.]+)*';
const SOON = '(?:tomorrow|later|tonight|next\\s+(?:week|time|class|lesson|month)|in\\s+a\\s+(?:minute|moment|second))';
const WHILE = '(?:at\\s+home|after\\s+(?:class|school|lunch|this|that|the\\s+break)|on\\s+(?:mon|tues|wednes|thurs|fri|satur|sun)day)';
const NOT_QUOTED = '(?<!\\b(?:words?|sentence|phrase|say|says)\\s["“]?)';
const ends = (when) => new RegExp(`${NOT_QUOTED}\\b${when}\\b[^.?!"”]{0,20}[.!?\\s]*$`, 'i');
const ENDS_SOON = ends(SOON), ENDS_WHILE = ends(WHILE);
const TOLD = new RegExp(`${START}(?:i|we|you|they|let['’]?s|let\\s+me|go|do|read|finish|study|look|check)\\b`, 'i');
const STARTS_SOON = new RegExp(`${START}(?:${SOON}|${WHILE})[\\s,]+(?:i|we|you|they)(?:['’]?ll|\\s+will|['’]?(?:re|m)|\\s+(?:are|am|can|need|have))\\b`, 'i');
// "Let's highlight what happened after school" is about the story.
const MARK_NOW = new RegExp(`${START}(?:let['’]?s|let\\s+me|(?:i|we)\\s+(?:want|need)\\b.{0,12}?\\bto|you\\s+can)\\s+(?:highlight|underline|circle)\\b`, 'i');

/** "I'll underline the good points tomorrow", "Next class we will read page six", "Go over page six at home." */
export const isPlan = (sentence) => STARTS_SOON.test(sentence) || (TOLD.test(sentence) && (ENDS_SOON.test(sentence) || (ENDS_WHILE.test(sentence) && !MARK_NOW.test(sentence))));

// Orders start a sentence, or follow a name and a comma, or "please". "The nomads settle down" is no order.
const ORDER = '(?:^|[,.!?])\\W*(?:(?:okay|ok|now|so|and|everyone|class|guys|please|can\\s+you|could\\s+you|you\\s+(?:need|have)\\s+to)[\\s,]+)*';
const MANAGING = new RegExp([
  `${ORDER}(?:(?:sit|calm|settle|quiet(?:en)?)\\s+down|be\\s+(?:quiet|careful|nice)|(?:stop|no|keep)\\s+(?:talking|playing|running|shouting|chatting|quiet|phones)|pay\\s+attention|(?:listen|look)\\s+(?:to\\s+me|at\\s+me|carefully|up\\s+here|here)|hurry(?:\\s+up)?|excuse\\s+me|phones?\\s+away|hands?\\s+(?:up|down)|close\\s+the\\s+(?:door|window)|turn\\s+(?:around|to\\s+page)|(?:who|can\\s+(?:any|some)(?:one|body))\\s+(?:can|knows|wants|tell)|any\\s*(?:one|body)\\s+(?:else|know))\\b`,
  '\\b(?:raise|put|take|get|open|close|bring|share)\\s+(?:away\\s+|out\\s+|down\\s+|up\\s+)?your\\s+(?:hands?|books?|notebooks?|phones?|pencils?|pens?|bags?|homework|worksheets?|things|desks?|chairs?|eyes|mouths?)\\b',
  '\\b(?:you|team|group)\\b.{0,12}\\b(?:lose|get|win|earn)\\s+(?:\\w+\\s+)?points?\\b', '\\bcan\\s+(?:you|everyone)\\s+(?:all\\s+)?(?:see|hear)\\b', '\\bminutes?\\s+left\\b', '\\bgo\\s+to\\s+the\\s+(?:bathroom|toilet)\\b',
  '^\\W*(?:shh+|quiet|silence|listen|good\\s+(?:job|morning|afternoon|question)|well\\s+done|very\\s+(?:good|funny)|thank\\s+you|let[\'’]?s\\s+(?:start|begin|go|continue|move\\s+on))\\W*(?:everyone|class|please)?\\W*$',
].join('|'), 'i');
export const isManaging = (sentence) => MANAGING.test(sentence);
