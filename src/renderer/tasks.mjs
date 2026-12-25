// Hears homework and other things to do: "Finish page 12 for Friday", "There's a test next Tuesday".

const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const ORDINALS = ('first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth sixteenth seventeenth eighteenth '
  + 'nineteenth twentieth twenty-first twenty-second twenty-third twenty-fourth twenty-fifth twenty-sixth twenty-seventh twenty-eighth twenty-ninth thirtieth thirty-first').split(' ');
const ORDINAL_WORDS = [...ORDINALS].reverse().map((word) => word.replace('-', '[\\s-]')).join('|');
const DATE = `(?:(\\d{1,2})(?:st|nd|rd|th)?|(${ORDINAL_WORDS}))\\b`;
const DAY = `(?:${DAYS.join('|')})`;
const MONTH = `(?:${MONTHS.join('|')})`;

const WHEN = [
  { words: 'tomorrow(?:\\s+(?:morning|afternoon|evening|night))?', date: (now) => plus(now, 1) },
  { words: 'tonight|this evening', date: (now) => plus(now, 0) },
  { words: `(?:this\\s+|(?<next>next\\s+)|coming\\s+)?(?<day>${DAY})(?:\\s+(?:morning|afternoon|evening|night))?`, date: weekday },
  { words: `(?:the\\s+)?${DATE}(?:\\s+of)?\\s+(?<month>${MONTH})`, date: calendar },
  { words: `(?<month>${MONTH})\\s+(?:the\\s+)?${DATE}`, date: calendar },
  { words: `the\\s+${DATE}`, date: calendar },
  { words: '(?:the\\s+)?end\\s+of\\s+(?:the|this)\\s+week', date: (now) => weekday(now, { groups: { day: 'friday' } }) },
  { words: '(?:the\\s+|our\\s+)?next\\s+(?:lesson|class|time|week)|(?:the\\s+)?(?:lesson|class)\\s+after\\s+(?:the\\s+)?(?:break|holidays?)', date: () => null },
];

function plus(now, days) { const date = new Date(now); date.setHours(12, 0, 0, 0); date.setDate(date.getDate() + days); return date; }
function weekday(now, { groups: { day, next } }) {
  const ahead = (DAYS.indexOf(day.toLowerCase()) - now.getDay() + 7) % 7 || 7;
  // "Next Friday", said on a Tuesday, is the one in the week after.
  const sameWeek = (now.getDay() || 7) + ahead <= 7;
  return plus(now, ahead + (next && sameWeek ? 7 : 0));
}
function calendar(now, match) {
  const number = match[1] ?? match[2] ?? match[3];
  const spelled = [match[1], match[2], match[3]].find((part) => part && ORDINALS.includes(part.toLowerCase().replace(/\s/, '-')));
  const digits = [match[1], match[2], match[3]].find((part) => part && /^\d+$/.test(part));
  const day = spelled ? ORDINALS.indexOf(spelled.toLowerCase().replace(/\s/, '-')) + 1 : Number(digits ?? number);
  if (!(day >= 1 && day <= 31)) return undefined;
  const month = match.groups?.month ? MONTHS.indexOf(match.groups.month.toLowerCase()) : now.getMonth();
  const date = new Date(now.getFullYear(), month, day, 12);
  if (date < plus(now, 0)) match.groups?.month ? date.setFullYear(date.getFullYear() + 1) : date.setMonth(date.getMonth() + 1);
  return date;
}
const iso = (date) => date && [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');

/** Finds "by Friday" in a sentence. @returns {{due: string|null, said: string, rest: string} | null} */
export function readDue(sentence, now = new Date()) {
  for (const { words, date } of WHEN) {
    const link = '(?:(?:which\\s+is\\s+|it[’\']?s\\s+)?due(?:\\s+in)?(?:\\s+(?:by|for|on))?|(?:in\\s+)?(?:by|for|before|on|until))';
    const alone = /^(?:tomorrow|tonight|\(\?:\(\?:the|\(\?:this)/.test(words) ? '?' : '';
    const match = sentence.match(new RegExp(`(?:^|[\\s,]+)(?:${link}\\s+)${alone}(?:${words})(?=[\\s.,!]|$)`, 'i'));
    if (!match) continue;
    const day = date(now, match);
    if (day === undefined) continue;
    return { due: iso(day), said: match[0].replace(new RegExp(`^[\\s,]*(?:${link}\\s+)?`, 'i'), '').trim(), rest: `${sentence.slice(0, match.index)} ${sentence.slice(match.index + match[0].length)}` };
  }
  return null;
}

const VERB = '(?:finish|complete|do|read|study|bring|hand\\s+in|turn\\s+in|submit|revise|review|learn|prepare|practi[sc]e|write|memori[sz]e|answer|work\\s+on|email|send|research|draw|make|print|watch|start|return|upload|highlight|underline|look\\s+up)';
const THING = '(?:pages?|exercises?|questions?|chapters?|numbers?|(?:the\\s+)?(?:rest|worksheet|reading|vocabulary|spelling))';
const LEAD = new RegExp('^[\\s,]*(?:(?:okay|ok|so|and|now|then|also|right|alright|please|everyone|everybody|class|guys|just|remember|remember\\s+to|(?:don[’\']?t|do\\s+not)\\s+forget(?:\\s+to)?'
  + '|(?:make\\s+sure|be\\s+sure)(?:\\s+(?:that\\s+)?you|\\s+to)?|you(?:[’\']ll)?\\s+(?:all\\s+)?(?:need|have)\\s+to|you\\s+(?:must|should)|i(?:[’\']d|\\s+would)?\\s+(?:want|need|like)\\s+you(?:\\s+all)?\\s+to|to)\\b[\\s,:]*)+', 'i');
const HOMEWORK = /^[\s,]*(?:okay|ok|so|and|now|right|alright)?[\s,]*(?:for\s+(?:your\s+|tonight['’]?s\s+)?homework|(?:(?:your|the|tonight['’]?s|today['’]?s)\s+)?homework(?:\s+(?:tonight|today|for\s+(?:tonight|today)|(?<when>for\s+[\w\s]{3,25}?)))?\s*(?:is|will\s+be|:|,))[\s,:]*(?:is\s+)?/i;
const TEST = /^(?:there(?:['’]?s|\s+is|\s+will\s+be)|we(?:['’]ll|\s+will)?\s+(?:have|are\s+having)|we['’](?:ve\s+got|re\s+having)|you(?:['’]ll|\s+will)?\s+have|(?=(?:the|your|our)\s))\s*(?:(?:an?|the|your|our)\s+)?((?:[\w'’-]+\s+){0,3}(?:test|quiz|exam|presentation|assessment)\b.*)$/i;

/**
 * @returns {{text: string, due: string|null, said?: string, incomplete?: boolean} | null}
 */
export function readTask(sentence, now = new Date()) {
  const words = sentence.trim().replace(/[.!\s]+$/, '');
  if (/\?$/.test(words) || /["“]/.test(words) && !HOMEWORK.test(words)) return null;
  if (/\b(?:no|any|did|was|were)\s+(?:\w+\s+)?homework\b|\bhomework\s+(?:was|were)\b/i.test(words)) return null;
  const marked = words.match(HOMEWORK);
  let rest = words.replace(HOMEWORK, '').replace(LEAD, '');
  if (marked?.groups?.when) rest += ` ${marked.groups.when}`;
  if (marked && !rest) return { text: '', due: null, incomplete: true };
  const homework = marked || /\s(?:for|as)\s+(?:your\s+)?homework\b/i.test(rest);
  rest = rest.replace(/[\s,]+(?:for|as)\s+(?:your\s+)?homework\b/i, '');
  const when = readDue(rest, now);
  const tidy = (text) => { const clean = text.replace(/\s+/g, ' ').replace(/\s+([.,])/g, '$1').replace(/^[\s,]+|[\s,]+$/g, ''); return clean && clean[0].toUpperCase() + clean.slice(1); };
  const task = (text) => ({ text: tidy(text), due: when?.due ?? null, ...(when && { said: when.said }) });

  if (homework && !new RegExp(`^(?:${VERB}|${THING})\\b`, 'i').test(rest)) {
    if (/^due\b/i.test(rest) && when) return task('Homework');
    return marked && /^(?:to\s+)?\w+/.test(rest) && when ? task(when.rest) : null;
  }
  if (homework) return task(when?.rest ?? rest);
  if (!when || /\b(?:don['’]?t|do\s+not|no\s+need|was|were|did|didn['’]?t)\b/i.test(rest)) return null;
  if (/^(?:make|write|add)\s+(?:\w+\s+){0,2}(?:note|comment)\b/i.test(rest)) return null;
  const test = when.rest.trim().match(TEST);
  if (test) return task(test[1].replace(/[,\s]+(?:so|because|which|and|but)\b.*$/i, ''));
  const due = rest.match(/^(?:the|your|this|that)\s+(.{2,60}?)\s+(?:is|are)\s+due\b/i);
  if (due) return task(`Hand in ${due[1]}`);
  // Marking words with a day in them are for now, unless they were called homework.
  if (/^(?:highlight|underline|look\s+up)\b/i.test(rest) || /^do\s+(?:you|we|they|i)\b/i.test(rest)) return null;
  return new RegExp(`^${VERB}\\s+\\S`, 'i').test(when.rest.trim()) ? task(when.rest) : null;
}

/** "tomorrow", "Friday" or "14 January", as seen today. */
export function dueName(due, now = new Date()) {
  const [year, month, day] = due.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  const days = Math.round((date - plus(now, 0)) / 864e5);
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  if (days > 1 && days < 7) return date.toLocaleDateString('en-GB', { weekday: 'long' });
  return date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' });
}
