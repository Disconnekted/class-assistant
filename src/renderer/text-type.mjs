// The kinds of text that a class reads, how each is built, and the words that show it. For the warm-up before a passage.

/** `parts`: how it is built. `clues`: words that readers of this kind can look for. `not`: kinds that are too close to be offered as a wrong choice. */
export const TYPES = {
  story: { name: 'A story', parts: ['Who and where', 'A problem', 'What happens', 'The end'], look: 'Look for the problem, and how it ends.', clues: ['one day', 'at first', 'suddenly', 'then', 'later', 'after that', 'that night', 'finally', 'in the end'], not: ['life'] },
  opinion: { name: 'An opinion', parts: ['What the writer thinks', 'Reasons', 'Examples', 'The opinion again'], look: 'Look for the reasons. Do you agree with them?', clues: ['in my opinion', 'i think', 'i believe', 'should', 'first of all', 'secondly', 'another reason', 'for example', 'to sum up', 'in conclusion'], not: ['two sides', 'problem'] },
  'two sides': { name: 'Two sides of a question', parts: ['The question', 'Reasons for', 'Reasons against', 'What the writer thinks'], look: 'Look for one reason for, and one reason against.', clues: ['some people', 'others', 'on the one hand', 'on the other hand', 'however', 'although', 'in conclusion'], not: ['opinion', 'compare', 'problem'] },
  compare: { name: 'Comparing two things', parts: ['The first thing', 'What is the same', 'The other thing'], look: 'Look for what is the same, and what is different.', clues: ['both', 'similar', 'the same', 'different', 'unlike', 'while', 'however', 'on the other hand', 'than'], not: ['two sides', 'facts'] },
  problem: { name: 'A problem and how to solve it', parts: ['The problem', 'Why it happens', 'Ways to solve it'], look: 'Look for the problem, and one way to solve it.', clues: ['problem', 'the cause', 'because', 'solve', 'solution', 'one way', 'another way', 'should', 'as a result'], not: ['cause', 'opinion', 'facts', 'two sides'] },
  cause: { name: 'Why something happens', parts: ['The cause', 'What happens', 'The result'], look: 'Look for what makes it happen.', clues: ['because', 'because of', 'causes', 'caused by', 'therefore', 'as a result', 'leads to', 'this is why'], not: ['problem', 'facts', 'steps'] },
  steps: { name: 'How to do something', parts: ['What you need', 'First', 'Next', 'Last'], look: 'Look for what comes first, and what comes last.', clues: ['first', 'next', 'then', 'after that', 'before', 'until', 'finally'], not: ['cause'] },
  life: { name: 'A true story from the past', parts: ['The beginning', 'What changed', 'Later', 'Why we remember it'], look: 'Look for the dates, and what changed.', clues: ['was born', 'as a child', 'in those days', 'years later', 'later', 'after', 'became', 'today', 'finally'], not: ['story', 'facts'] },
  facts: { name: 'Facts about something', parts: ['What it is', 'What it is like', 'Why it matters'], look: 'Look for two facts that you didn’t know.', clues: ['for example', 'such as', 'is called', 'are called', 'also', 'another', 'because', 'however'], not: ['cause', 'problem', 'compare', 'life'] },
};
const NAMES = Object.keys(TYPES);

/** The words for this kind of text that this passage really has, at most `many`, in the order in which they come. */
export function cluesIn(type, text, many = 5) {
  const words = text.toLowerCase().replace(/\s+/g, ' ');
  const found = TYPES[type].clues.map((clue) => ({ clue, at: words.search(new RegExp(`(?<![\\p{L}’'-])${clue}(?![\\p{L}’'-])`, 'u')) })).filter(({ at }) => at >= 0);
  return found.filter(({ clue, at }) => !found.some((other) => other.clue !== clue && other.clue.includes(clue) && other.at <= at && other.at + other.clue.length >= at + clue.length)) // "because" in "because of"
    .slice(0, many).sort((a, b) => a.at - b.at).map(({ clue }) => clue.replace(/^i\b/, 'I'));
}

const count = (text, pattern) => (text.match(pattern) ?? []).length;
/** The kind of a text by its title and its words, for when there is no AI model. Only what is quite clear, otherwise "facts". */
export function typeByRules(title, text) {
  const words = text.split(/\s+/).length;
  if (/^\W*how\s+to\b/i.test(title)) return 'steps';
  if (/\bvs?\.?\b|\bversus\b|\bdifferences?\b/i.test(title)) return 'compare';
  const sides = /\bon\s+the\s+one\s+hand\b/i.test(text) || (/\bsome\s+people\b/i.test(text) && /\bother(?:s|\s+people)\b/i.test(text));
  const mine = /\b(?:in\s+my\s+(?:opinion|view)|i\s+(?:strongly\s+)?(?:think|believe|agree|disagree))\b/i.test(text.replace(/[“"][^“”"]*[”"]/g, ' ')); // not what somebody in a story says
  if (/^\W*(?:should|do\s+we\s+need|is\s+it\s+(?:right|better|good))\b/i.test(title)) return sides && !mine ? 'two sides' : 'opinion';
  if (mine) return 'opinion';
  const said = count(text, /[“"][^“”"]{2,}[”"]\s+(?:\p{L}+\s+){0,3}(?:said|asked|shouted|cried|whispered|replied|answered)\b|\b(?:said|asked|shouted|cried|whispered|replied|answered)\b[^.!?]{0,30}[“"]/giu);
  const people = count(text, /\b(?:he|she|his|her|him)\b/gi);
  if (count(text, /\b(?:1[0-9]|20)\d\d\b/g) >= 3 && people > words / 40) return 'life';
  if ((said && people > words / 40) || (people > words / 25 && /\b(?:one\s+(?:day|night|morning)|suddenly|once\s+upon)\b/i.test(text))) return 'story';
  return 'facts';
}

/** What the AI model says and what the rules see, put together: the rules only speak when it is clear. */
export function settleType(said, title, text) {
  const clear = typeByRules(title, text);
  if (!TYPES[said] || clear === said) return clear;
  if (clear === 'facts' || (clear === 'opinion' && said === 'two sides' && !/\bin\s+my\s+(?:opinion|view)\b/i.test(text)) || (clear === 'opinion' && ['story', 'life'].includes(said)) || (clear === 'story' && said === 'life')) return said;
  return clear;
}

/** The right kind and two that are surely wrong. */
export function typeChoices(type, mix) {
  const plain = ['story', 'steps', 'opinion', 'facts', 'compare'];
  const near = new Set([type, ...TYPES[type].not, ...NAMES.filter((name) => TYPES[name].not.includes(type))]);
  return mix([type, ...mix(plain.filter((name) => !near.has(name))).slice(0, 2)]);
}
