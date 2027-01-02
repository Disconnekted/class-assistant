// Hears wishes for class activities: questions about the passage, a word quiz, picking a student, making groups.

import { NUMBER, toNumber } from './numbers.mjs';
import { readReview } from './review.mjs';

// Not "everyone" or "class": those begin what students should do. "Write a question" is for them too.
const START = '^\\W*(?:(?:okay|ok|so|and|now|then|well|alright|right|good|great|please|um+|uh+|let[\'’]?s|(?:can|could)\\s+you|(?:i\\s+want|i[\'’]?d\\s+like|time)\\s+to|i[\'’]?(?:ll|m\\s+going\\s+to)|i\\s+will|we[\'’]?ll)[\\s,.]+)*';
const END = '(?:[\\s,]+(?:please|now|again|first|for\\s+(?:me|us|them)))*[\\s.!?]*$';
export const only = (body) => new RegExp(`${START}(?:${body})${END}`, 'i');
const THEM = '(?:them|the\\s+(?:class|students|kids|children)|everyone|everybody)';
const SOME = '(?:a|an|some|two|three|four|a\\s+few)';
const KIND = '(?:(?:comprehension|reading|quick|check|easy)\\s+)*';
const PLACE = `(?:(?:(?:the|this|that)\\s+)?(?:(?:whole\\s+)?(?:page|passage|text|story|article|essay|reading)|(?:\\w+\\s+){0,2}(?:paragraph|introduction|conclusion)(?:\\s+${NUMBER})?)|it|this|that)`;
const NAMED = `(?:(?:(?:the|this|that)\\s+)?(?:whole\\s+)?(?:page|passage|text|story|article)|(?:the\\s+)?(?:\\w+\\s+){0,2}(?:paragraph|introduction|conclusion)(?:\\s+${NUMBER})?)`;

// "Ask me a question" is said to a student, so "me" is only heard with "give" and "show".
const ASK = only(`(?:(?:ask|make|create)\\s+(?:${THEM}\\s+)?(?:up\\s+)?|give\\s+(?:(?:${THEM}|me|us)\\s+)?)${SOME}\\s+${KIND}questions?(?:\\s+(?:about|on|for|from)\\s+(?<a>${PLACE}))?|(?:comprehension\\s+)?questions?\\s+(?:about|on)\\s+(?<b>${NAMED})|(?:quiz|test)\\s+${THEM}\\s+(?:about|on)\\s+(?<c>${PLACE})`);
// "An easier question", "something harder": one level down or up from the question on the card.
const LEVELS = '(?:(?<easier>easier|simpler)|(?<harder>harder|more\\s+(?:difficult|challenging)|tougher))';
const LEVEL = only(`(?:(?:ask|make|give|show|have)\\s+(?:(?:${THEM}|me|us)\\s+)?)(?:(?:an?|some|another)\\s+)?(?:(?:much|a\\s+(?:bit|little)|even)\\s+)?${LEVELS}\\s+questions?(?:\\s+(?:about|on|for|from)\\s+(?<place>${PLACE}))?|(?:ask|give)\\s+${THEM}\\s+something\\s+(?<easier2>easier|simpler)|(?:ask|give)\\s+${THEM}\\s+something\\s+(?<harder2>harder|more\\s+difficult)`);
// While a question is on the card, less is enough: "Try a harder one" can be about the book otherwise.
const LEVEL_ONE = only(`(?:(?:ask|make|give|try|show|have)\\s+(?:(?:${THEM}|me|us)\\s+)?)?(?:(?:an?|some|another|the)\\s+)?(?:(?:much|a\\s+(?:bit|little)|even)\\s+)?${LEVELS}\\s+(?:questions?|ones?)`);
const LEVEL_OPEN = only('(?:make\\s+(?:it|this|that|the\\s+questions?)|something)\\s+(?:(?:much|a\\s+(?:bit|little))\\s+)?(?:(?<easier>easier|simpler)|(?<harder>harder|more\\s+difficult))');
// With the "s" it is the name of the activity. "Everyone, answer the questions" is for the students.
const ALL = `(?:everyone|everybody|(?:the\\s+)?whole\\s+class)`;
const TOGETHER = only(`${ALL}\\s+answers(?:\\s+(?:together|at\\s+once|at\\s+the\\s+same\\s+time))?(?:\\s+(?:(?:a|some|the|this|that)\\s+questions?|(?:this|that)\\s+one))?(?:\\s+(?:about|on)\\s+(?<place>${PLACE}))?|${ALL}\\s+answer\\s+(?:together|at\\s+once|at\\s+the\\s+same\\s+time)|(?:we\\s+)?all\\s+answer\\s+(?:together|at\\s+once)|(?:have|let)\\s+${ALL}\\s+answer(?:\\s+(?:it|(?:this|that)(?:\\s+(?:one|question))?|together|at\\s+once))?`);
const TOGETHER_ONE = only(`${ALL}\\W+answer(?:\\s+(?:it|(?:this|that)(?:\\s+(?:one|question))?))`);
const WORDS = '(?:key\\s+|new\\s+)?(?:words?|vocabulary|vocab)';
const QUIZ = only(`(?:(?:start|do|play|have|give\\s+${THEM}|make|open)\\s+)?(?:a|the|another|our)?\\s*(?:quick\\s+)?${WORDS}\\s+(?:quiz|game)|(?:quiz|test)\\s+${THEM}(?:\\s+on\\s+(?:the|these|those|today[\'’]?s|our)?\\s*${WORDS})?|(?:start|do|play|have|give\\s+${THEM})\\s+(?:a|the|another)\\s+(?:quick\\s+)?quiz`);
// Not "check your answers" or "go over the questions", which are for the students. "Let's go over the questions" is for all.
const CHECK = only('(?:(?:check|go\\s+(?:over|through))\\s+(?:all\\s+(?:of\\s+)?)?(?:the|these|our)\\s+(?:answers(?:\\s+to\\s+(?:the|these)\\s+questions)?|(?:(?:comprehension|reading)\\s+)?questions)|(?:start|begin)\\s+checking(?:\\s+the\\s+(?:answers|questions))?)(?:\\s+(?:together|one\\s+by\\s+one|on\\s+(?:this|the)\\s+page|(?:with|as)\\s+(?:the|a)\\s+(?:whole\\s+)?class))?');
const PICK = only(`(?:(?:pick|choose|select|call\\s+on)\\s+(?:(?:a|another|one|the\\s+next|a\\s+random|a\\s+different)\\s+student|a\\s+random\\s+name)|pick\\s+(?:someone|somebody)(?:\\s+else)?)(?:\\s+(?:to\\s+(?:answer|read|speak|go|start|try)(?:\\s+(?:it|this|next|first|the\\s+question))?|at\\s+random|randomly|from\\s+the\\s+(?:list|class)))?|random\\s+(?:student|name)`);
const OF = `of\\s+${NUMBER}(?:\\s+(?:students|people|kids))?`;
const GROUPS = only(`(?:(?:put|split|divide|sort|get)\\s+(?:${THEM}|the\\s+names)\\s+(?:up\\s+)?in(?:to)?|group\\s+them\\s+in(?:to)?)\\s+(?:(?<pairs>pairs|partners|twos)|(?<size>threes|fours|fives|(?:groups?|teams?)\\s+${OF})|(?<many>${NUMBER}\\s+(?:groups|teams)))|(?:make|create|form)\\s+(?:some\\s+)?(?:(?<pairs2>pairs)|(?<size2>(?:groups?|teams?)\\s+${OF})|(?<many2>${NUMBER}\\s+(?:groups|teams)))`);

const sentencesOf = (text) => text.split(/(?<=[.!?])\s+/).filter(Boolean);
/**
 * "Underline the topic sentence. Now ask a question about it." → both parts, in order, or null if there is only one thing to do.
 * @returns {string[] | null}
 */
export function splitActivities(text) {
  const sentences = sentencesOf(text);
  if (sentences.length < 2 || !sentences.some((one) => readActivity(one))) return null;
  const parts = [];
  let talk = '';
  for (const one of sentences) {
    if (!readActivity(one)) { talk = talk ? `${talk} ${one}` : one; continue; }
    if (talk) parts.push(talk);
    talk = '';
    parts.push(one);
  }
  return talk ? [...parts, talk] : parts;
}

/** @returns {{do: 'ask', what: string | null, level?: -1 | 1} | {do: 'together', what: string | null} | {do: 'review', when: string} | {do: 'quiz' | 'check' | 'pick'} | {do: 'groups', size?: number, many?: number} | null} */
export function readActivity(text) {
  if (sentencesOf(text).length > 1) return null; // `splitActivities` comes first
  if (QUIZ.test(text)) return { do: 'quiz' };
  if (CHECK.test(text) && (/\banswers\b/i.test(text) || /\b(?:let[’']?s|we[’']?ll|we\s+will|time\s+to|(?:can|could)\s+you|start|begin|i[’']?(?:ll|m)|i\s+want|i[’']?d)\b/i.test(text))) return { do: 'check' };
  const level = text.match(LEVEL)?.groups;
  if (level) return { do: 'ask', what: level.place ?? null, level: level.easier || level.easier2 ? -1 : 1 };
  const together = text.match(TOGETHER);
  if (together) return { do: 'together', what: together.groups?.place ?? null };
  const review = readReview(text);
  if (review) return { do: 'review', when: review };
  const ask = text.match(ASK);
  if (ask) return { do: 'ask', what: Object.values(ask.groups ?? {}).find(Boolean) ?? null };
  if (PICK.test(text)) return { do: 'pick' };
  const groups = text.match(GROUPS)?.groups;
  if (!groups) return null;
  const size = groups.size ?? groups.size2, many = groups.many ?? groups.many2;
  if (many) return { do: 'groups', many: toNumber(many.match(new RegExp(NUMBER, 'i'))[0]) };
  const named = { threes: 3, fours: 4, fives: 5 }[size?.toLowerCase()];
  return { do: 'groups', size: size ? named ?? toNumber(size.match(new RegExp(NUMBER, 'i'))[0]) : 2 };
}

const ANSWER = only('(?:show|reveal|check)(?:\\s+(?:me|us|them|everyone))?\\s+(?:the\\s+)?(?:right\\s+|correct\\s+)?answers?|let[’\']?s\\s+(?:check|see)\\s+the\\s+answers?');
const NEXT = only('(?:(?:go\\s+(?:on\\s+)?to\\s+|show\\s+(?:me\\s+|us\\s+)?)?(?:the\\s+)?next|(?:(?:ask|give)\\s+(?:(?:me|us|them|the\\s+class)\\s+)?)?(?:another|one\\s+more))(?:\\s+(?:question|word|one|student|person|name))|(?:the\\s+)?next|show\\s+(?:(?:me|us)\\s+)?another|go\\s+to\\s+the\\s+next');
const CLOSE = only('(?:close|stop|end|finish|hide|remove)\\s+(?:the\\s+|this\\s+)?(?:question|questions|quiz|card|game|names?|groups?|pictures?|photos?|words?\\s+quiz)|close\\s+(?:it|this|that)');
// "It's a..." is how many answers begin, so A is only heard as "letter A" or "answer A".
const LETTER = only('(?:(?:the\\s+)?(?:right\\s+|correct\\s+)?answer\\s+is|(?:i\\s+think\\s+)?it[\'’]?s|it\\s+is)\\s+(?:(?:letter|answer)\\s+(?<any>[a-d])|(?<letter>[b-d]))|(?:letter|answer)\\s+(?<bare>[a-d])');

// "They missed that one", "Practice that word again": it comes back sooner.
const MISSED = only('(?:nobody|no\\s+one)\\s+(?:knew|got|remembered)\\s+(?:it|this|that)(?:\\s+(?:one|word))?|(?:they|we|many|most|some)(?:\\s+of\\s+(?:them|you|us))?\\s+(?:(?:missed|forgot|didn[\'’]?t\\s+(?:know|get))\\s+(?:it|this|that)(?:\\s+(?:one|word))?|got\\s+(?:it|this|that)(?:\\s+(?:one|word))?\\s+wrong)|(?:practi[cs]e|review)\\s+(?:(?:this|that)\\s+(?:one|word))\\s+(?:again|later)(?:\\s+(?:later|next\\s+time))?');
// The end of the time to think
const NOW = only('(?:three\\W+two\\W+one|3\\W+2\\W+1)(?:\\W+(?:go|show(?:\\s+(?:me|us))?(?:\\s+your\\s+answers?)?))?|(?:(?:everyone|everybody)\\W+)?show\\s+(?:(?:me|us)\\s+)?your\\s+answers?|time(?:[\'’]?s|\\s+is)\\s+up|hands\\s+up');

/** What is said while a card is open. @returns {{do: 'next', who?: boolean} | {do: 'answer' | 'close' | 'missed' | 'now' | 'together'} | {do: 'level', level: number} | {do: 'letter', index: number} | null} */
const PAGE_TOO = /^\W*(?:(?:okay|ok|now|please|can\s+you|you\s+can|let[’']?s)[\s,]+)*(?:(?<beside>(?:show|open|bring\s+back)(?:\s+(?:me|us|them))?\s+the\s+(?:page|passage|text)(?:\s+(?:again|too|as\s+well))?)|hide\s+the\s+(?:page|passage|text)|fill\s+the\s+screen)(?:[\s,]+(?:please|now))*\W*$/i;
export function readCardTalk(text, { choices = false } = {}) {
  const page = text.match(PAGE_TOO);
  if (page) return { do: 'page', beside: Boolean(page.groups.beside) };
  if (ANSWER.test(text)) return { do: 'answer' };
  if (NEXT.test(text)) return { do: 'next', ...(/\b(?:student|person|name)\b/i.test(text) && { who: true }) };
  if (CLOSE.test(text)) return { do: 'close' };
  if (MISSED.test(text)) return { do: 'missed' };
  if (NOW.test(text)) return { do: 'now' };
  if (TOGETHER_ONE.test(text)) return { do: 'together' };
  const level = (text.match(LEVEL_ONE) ?? text.match(LEVEL_OPEN))?.groups;
  if (level) return { do: 'level', level: level.easier ? -1 : 1 };
  const letter = choices && Object.values(text.match(LETTER)?.groups ?? {}).find(Boolean);
  return letter ? { do: 'letter', index: 'abcd'.indexOf(letter.toLowerCase()) } : null;
}

/** How an answer may begin, so that nobody has to start from nothing. */
export function starterFor(question) {
  const [first] = question.toLowerCase().match(/\b(?:why|how\s+(?:many|much|long|often|old|far)|how|mostly\s+about|main\s+idea|who|where|when|what)\b/g) ?? [];
  if (/mostly about|main idea|mainly about/i.test(question)) return 'It is mostly about …';
  if (/^do you (?:agree|think)\b/i.test(question)) return 'I think … because …';
  if (/\byour own (?:words|life)\b/i.test(question)) return /life/i.test(question) ? 'It makes me think of …' : 'The most important idea is …';
  if (/ask the writer/i.test(question)) return 'I would like to know …';
  if (first === 'why') return 'I think it is because …';
  if (first === 'who') return 'It was …';
  if (first === 'where' || first === 'when') return 'The passage says it was …';
  if (first?.startsWith('how ')) return 'There are … / It is …';
  return 'The passage says that …';
}

/** Mixes a list. @template T @param {T[]} list @returns {T[]} */
export function mix(list, random = Math.random) {
  const mixed = [...list];
  for (let i = mixed.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [mixed[i], mixed[j]] = [mixed[j], mixed[i]]; }
  return mixed;
}
/** The names in groups. Nobody is left alone: a last group that is too small is shared out. */
export function groupsOf(names, { size, many }, random) {
  const mixed = mix(names, random);
  let count = Math.max(1, Math.min(mixed.length, many ?? Math.ceil(mixed.length / size)));
  if (!many) while (count > 1 && Math.floor(mixed.length / count) < 2) count -= 1;
  const groups = Array.from({ length: count }, () => []);
  mixed.forEach((name, i) => groups[i % count].push(name));
  return groups;
}
/** Everyone has a turn before anyone has a second one. @returns {{name: string, had: string[]}} */
export function pickNext(names, had, random = Math.random) {
  const left = names.filter((name) => !had.includes(name));
  const last = had.at(-1), pool = left.length ? left : names.filter((name) => name !== last || names.length === 1);
  const name = pool[Math.floor(random() * pool.length)];
  return { name, had: left.length ? [...had.filter((one) => names.includes(one)), name] : [name] };
}
