// Words that a class has met come back in later lessons: "Review last week's words". A missed word comes back sooner than a known one.
// Kept in reviews.json on this computer: {[class]: {[word]: {word, meaning, days: string[], step, due, missed?, asked?}}}. No names of students are in it.

const START = '^\\W*(?:(?:okay|ok|so|and|now|then|well|alright|right|good|great|please|let[\'’]?s|(?:can|could)\\s+(?:you|we)|(?:i\\s+want|i[\'’]?d\\s+like|time)\\s+to|i[\'’]?ll|we[\'’]?ll|start|do|have)[\\s,.]+)*';
const END = '(?:[\\s,]+(?:please|now|again|first|together))*[\\s.!?]*$';
const THE = '(?:(?:all\\s+)?(?:the|our)\\s+|some\\s+(?:of\\s+(?:the|our)\\s+)?)?';
const DO = '(?:review|practi[cs]e|revise|go\\s+over|(?:quiz|test)\\s+(?:them|the\\s+class|everyone)\\s+on)';
const WORDS = '(?:(?:key|new|vocabulary)\\s+)?(?:words?|vocabulary|vocab)';
const WHEN = '(?:(?<week>last\\s+week)|(?<yesterday>yesterday)|(?<lesson>(?:(?:the|our)\\s+)?(?:last|previous)\\s+(?:lesson|class|time)|last\\s+time)|(?<old>(?:(?:the|our)\\s+)?(?:earlier|old|older|other|previous|past)\\s+(?:lessons|classes)|before|earlier))';
const REVIEW = [
  new RegExp(`${START}${DO}\\s+${THE}(?:${WHEN}(?:[\'’]?s)?|(?<any>old|older|earlier|previous|missed))\\s+${WORDS}${END}`, 'i'),
  new RegExp(`${START}${DO}\\s+${THE}${WORDS}\\s+(?:(?:from|of)\\s+|(?:that\\s+)?we\\s+(?:learned|learnt|had|did|studied)\\s+(?:in\\s+)?)?${WHEN}${END}`, 'i'),
  new RegExp(`${START}(?:a\\s+|the\\s+)?(?:(?:quick|short|little)\\s+)?(?:word|vocabulary|vocab)\\s+review${END}`, 'i'),
];
/** @returns {'week' | 'yesterday' | 'lesson' | 'old' | null} which words to review */
export function readReview(text) {
  const match = REVIEW.map((pattern) => text.match(pattern)).find(Boolean);
  if (!match) return null;
  // "Vocabulary review" may be a heading that is read aloud, and "Practice yesterday's words" is for the students.
  const asks = /\b(?:let[\'’]?s|can|could|want|like|time|i[\'’]?ll|we[\'’]?ll|start|do|have)\b/i;
  if (/\breview\W*$|\b(?:practi[cs]e|revise|go\s+over)\b/i.test(text) && !asks.test(text)) return null;
  const { week, yesterday, lesson } = match.groups ?? {};
  return week ? 'week' : yesterday ? 'yesterday' : lesson ? 'lesson' : 'old';
}

const DAY = 86400000;
const STEPS = [1, 3, 7, 16, 35, 70]; // days until a word comes back, longer each time it was known
/** "2026-12-31" in the time of this computer, so that a lesson in the evening is not tomorrow's. */
export const dayOf = (time) => { const date = new Date(time); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };
const daysAfter = (time, days) => { const date = new Date(time); date.setHours(12, 0, 0, 0); date.setDate(date.getDate() + days); return dayOf(date.getTime()); };

/** The words of a class with one that it met today. */
export function met(list, { word, meaning }, now) {
  const key = word.toLowerCase(), old = list[key], today = dayOf(now);
  if (old?.days.includes(today) && old.meaning === meaning) return list;
  return { ...list, [key]: { ...old, word: key, meaning, days: [...new Set([...(old?.days ?? []), today])].slice(-12), step: old?.step ?? 0, due: old?.due ?? daysAfter(now, STEPS[0]) } };
}

/** After a review. `known`: true, false (it comes back in the next lesson), or null if nobody can say. */
export function answered(list, word, known, now) {
  const old = list[word.toLowerCase()];
  if (!old) return list;
  // Once a day is enough: a word that was missed today is not known because the class has just seen it.
  if (known !== false && old.asked === dayOf(now)) return list;
  const step = known === null ? old.step : known ? Math.min(STEPS.length - 1, old.step + 1) : 0;
  return { ...list, [old.word]: { ...old, step, missed: known === null ? old.missed ?? false : !known, asked: known === null ? old.asked : dayOf(now), due: daysAfter(now, STEPS[step]) } };
}

/** The days that were meant, as a test of one day. */
function during(when, all, now) {
  const today = dayOf(now), before = [...new Set(all.flatMap(({ days }) => days))].filter((day) => day < today).sort();
  if (when === 'yesterday') return (day) => day === daysAfter(now, -1);
  if (when === 'lesson') return (day) => day === before.at(-1);
  if (when === 'week') { const back = (new Date(now).getDay() + 6) % 7, monday = daysAfter(now, -back), from = daysAfter(now, -back - 7); return (day) => day >= from && day < monday; }
  return (day) => day < today;
}

/**
 * The words to review, missed ones first and then those that have waited longest.
 * @returns {{words: object[], exact: boolean}} `exact` is false if there were none from the days that were meant, and these are other earlier ones
 */
export function wordsFor(list, when, now, most = 10) {
  const all = Object.values(list), earlier = during('old', all, now);
  const order = (some) => some.sort((a, b) => Number(b.missed ?? false) - Number(a.missed ?? false) || (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)).slice(0, most);
  const meant = all.filter(({ days }) => days.some(during(when, all, now)));
  return meant.length ? { words: order(meant), exact: true } : { words: order(all.filter(({ days }) => days.some(earlier))), exact: false };
}
/** Words not met for a year make room. */
export const tidy = (list, now) => Object.fromEntries(Object.entries(list).filter(([, { days }]) => days.at(-1) > dayOf(now - 365 * DAY)));
