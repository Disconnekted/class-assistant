// Which drawing fits, by what the teacher says it is about: "the life cycle of a frog" is a cycle, "the history of Korea" a timeline.

const clean = (text) => text.trim().replace(/^["“'‘]+|["”'’.,!?\s]+$/g, '').trim();
const CYCLE = /\b(?:(?:life|water|rock|carbon|nitrogen|food|seasonal|day)[\s-]+circle|cycles?|life\s*cycles?)\b(?!\s+(?:lane|path|race|shop|helmet))|\b(?:four|4)\s+seasons\b|\bseasons\s+of\s+the\s+year\b|\b(?:life|lives)\s+of\s+(?:an?\s+|the\s+)?(?:frogs?|toads?|butterfl(?:y|ies)|moths?|bees?|honey\s?bees?|ants?|insects?|silkworms?|lady\s?bugs?|mosquito(?:es)?|chickens?|hens?|birds?|penguins?|salmon|fish|(?:sea\s+)?turtles?|plants?|seeds?|trees?|flowers?|sunflowers?|apples?|mushrooms?|stars?|animals?)$/iu;
const KINDS = [
  ['compare', /\b(?:differences?|similarities)\s+between\b|\bversus\b|\bvs\b|^how\s+.+\s+and\s+.+\s+(?:are|is)\s+(?:so\s+)?(?:different|the\s+same|similar|alike)\b/i],
  ['map', /^(?:(?:the|all|some|many|three|four|five|six|two|\d)\s+)?(?:(?:different|main|many|three|four|five|six|two|\d)\s+)*(?:parts|kinds|types|sorts|features)\s+of\b/i],
  ['cycle', CYCLE],
  ['timeline', /\b(?:history|time\s*line|biography)\b|\b[Ll]ife(?:\s+story)?\s+of\s+(?!the\b|an?\b)\p{Lu}/u],
  ['cause', /\bcauses?\s+and\s+effects?\b|\bwhat\s+happens\s+(?:when|if|after)\b/i],
  ['steps', /^how\s+to\b|\bhow\s+(?:we|you|people|they)\s+make\b|\bsteps?\s+(?:of|for|to|in)\b|\bprocess\s+of\b|\bstages\s+(?:of|in)\b|\brecipe\b/i],
];
const NAMED = '(?<named>(?:life\\s+)?cycle|circle|time\\s*-?\\s*line|flow\\s*-?\\s*chart|steps|comparison|venn|mind\\s*-?\\s*map|cause\\s+and\\s+effect)(?:\\s+(?:mind\\s*-?\\s*map|diagram|chart|map|drawing))?';
const WITH = new RegExp(`(?:^|\\s+)(?:with|as|using|in|like)\\s+an?\\s+${NAMED}$`, 'i');
const named = (name) => (/cycle|circle/i.test(name) ? 'cycle' : /time/i.test(name) ? 'timeline' : /flow|steps/i.test(name) ? 'steps' : /compar|venn/i.test(name) ? 'compare' : /cause/i.test(name) ? 'cause' : 'map');

/** The drawing that a topic asks for, and the topic without "with a cycle". `kind` is undefined when it isn't clear. @returns {{topic: string, kind?: string}} */
export function readTopic(said) {
  let topic = clean(said);
  const way = topic.match(WITH);
  if (way) return { topic: clean(topic.slice(0, way.index)), kind: named(way.groups.named) };
  const kind = KINDS.find(([, pattern]) => pattern.test(topic))?.[0];
  if (kind === 'compare') topic = topic.replace(/^how\s+(.+\s+and\s+.+?)\s+(?:are|is)\s+.*$/i, 'the difference between $1');
  if (kind === 'cycle') topic = topic.replace(/\bcircle\b/i, 'cycle'); // "life circle" is how it is often heard
  return { topic, ...(kind && { kind }) };
}

const INTRO = /^\W*(?:(?:okay|ok|so|now|well|and|today|class|everyone|alright|right|first|let['’]?s\s+see)[\s,.]+)*(?:(?:(?:this|it|that)(?:\s+is|['’]s)|here(?:\s+is|['’]s)|(?:we|i)(?:['’]re|['’]m|\s+are|\s+am)?\s+(?:will|can|going\s+to|want\s+to|have|['’]ll)?\s*(?:look(?:ing)?\s+at|talk(?:ing)?\s+about|learn(?:ing)?\s+about|learn|see|have|explain(?:ing)?|do(?:ing)?)|let['’]?s\s+(?:look\s+at|talk\s+about|learn\s+about|draw|explain|do)|look\s+at|about|it['’]?s\s+about|(?:we|i)['’]ll\s+(?:look\s+at|talk\s+about|learn\s+about|explain|do))\s+)?/i;
// What a subject looks like. "Bears eat different kinds of food" and "What happens when the egg hatches?" are parts of an explanation.
const NP = "(?:[\\p{L}\\d'’-]+\\s+){0,2}";
const SUBJECT = new RegExp(`^(?:(?:the|an?|our)\\s+)?(?:(?:life|water|rock|carbon|nitrogen|food)\\s+(?:cycle|circle)|four\\s+seasons|(?:${NP})(?:life\\s+(?:cycle|circle))|life|history|time\\s*line|biography|differences?|similarities|causes?\\s+and\\s+effects?|steps|stages|process|(?:(?:different|main|many|two|three|four|five|six)\\s+)?(?:parts|kinds|types|sorts))(?:\\s+(?:of|for|in|to|between)\\s+.+)?$|^(?:how\\s+to\\s|how\\s+(?:we|you|people|they)\\s+make\\s|how\\s+.+\\s+(?:different|similar|alike|the\\s+same)$|.+\\s(?:versus|vs)\\s)`, 'iu');
const VERB = /\b(?:is|are|was|were|goes|go|lays?|becomes?|turns?|starts?|begins?|comes?|has|have|can|will|needs?|lives?|eats?|moves?|takes?|helps?|happens?|changes?|grows?|works?|shows?|gives?|gets?|makes?|do|does)\b/i;

/**
 * The beginning of an explanation that says what it is about: "Let me explain." "The life cycle of a frog." "It has four stages."
 * @returns {{topic: string, kind: string, alone: boolean} | null} `alone`: the sentence says nothing else, so it makes no box.
 */
export function readSubject(text) {
  const [first, ...rest] = text.trim().split(/(?<=[.!?])\s+/);
  const bare = clean(first.replace(INTRO, ''));
  const [, subject, tail = ''] = bare.match(/^(.+?)(?:\s+(?:(?:has|have|is\s+made\s+of|consists?\s+of|goes\s+through|is\s+in)\s+(?:\w+\s+)?(?:\w+\s+)?(stages|steps|parts|kinds|types|phases)|(works|happens|goes)\s+like\s+this|(looks)\s+like\s+this))?$/i) ?? [];
  if (!subject || subject.split(/\s+/).length > 9 || /^(?:an?\s+)?(?:it|this|that|they|he|she|we|you|i|there)\b/i.test(subject)) return null;
  const { topic, kind } = readTopic(subject);
  const others = subject.replace(/^(?:the\s+)?life\b/i, '');
  if (!kind || !SUBJECT.test(subject) || (!/^how\b/i.test(subject) && VERB.test(others))) return null;
  return { topic, kind, alone: !rest.length };
}

const SO = "^\\W*(?:(?:okay|ok|so|no|and|now|actually|please|sorry|i\\s+mean|well|let['’]?s)[\\s,]+)*", LAST = '(?:\\s+(?:please|instead|now|for\\s+(?:this|it)))*[\\s.!?]*$';
const IT = '(?:it|this|that|the\\s+(?:type|kind|drawing|(?:mind\\s*)?map|diagram|board))';
// Clear orders, in which even "circle" is a kind of drawing.
const CHANGE = new RegExp(`${SO}(?:(?:switch|change)(?:\\s+${IT})?\\s+(?:in)?to|(?:turn|make)\\s+${IT}(?:\\s+into)?|(?:show|draw|do)\\s+(?:it|this|that)\\s+as|(?:it|this)\\s+(?:should|needs\\s+to|has\\s+to)\\s+be)\\s+(?:an?\\s+|the\\s+)?${NAMED}${LAST}`, 'i');
const WANT = new RegExp(`${SO}(?:(?:i|we)(?:\\s+(?:want|need|would\\s+like)|['’]?d\\s+like)|can\\s+(?:we|i|you)\\s+(?:have|use|do|make)|use|try|choose|pick)\\s+(?:an?\\s+)?(?!circle|the\\b)${NAMED}${LAST}`, 'i');
const ALONE = new RegExp(`${SO}(?:an?\\s+)?(?:(?<named>(?:life\\s+)?cycle|time\\s*-?\\s*line|flow\\s*-?\\s*chart|mind\\s*-?\\s*map)(?:\\s+(?:mind\\s*-?\\s*map|diagram|chart|map|drawing))?|(?<with>steps|comparison|venn|circle|cause\\s+and\\s+effect)\\s+(?:mind\\s*-?\\s*map|diagram|chart|map|drawing))${LAST}`, 'i');
const IS = new RegExp(`${SO}(?:it|this|that)(?:['’]s|\\s+is)\\s+(?:like\\s+)?(?:an?\\s+)(?!circle)${NAMED}${LAST}`, 'i');
/**
 * "I want a cycle", "Change it to a timeline", "Cycle diagram": the kind for the drawing on the screen. Null for anything else.
 * @param {boolean} [explaining] while something is explained, "It's a cycle" says it too
 */
export function readKind(text, { explaining = false } = {}) {
  const found = (text.match(CHANGE) ?? text.match(WANT) ?? text.match(ALONE) ?? (explaining && text.match(IS)) ?? null)?.groups, name = found?.named ?? found?.with;
  return name ? named(name) : null;
}

const DRAW = new RegExp(`^\\W*(?:(?:okay|ok|so|now|and|let['’]?s|i\\s+want\\s+(?:you\\s+)?to|please)[\\s,]+)*(?:draw|make|create)\\s+(?:me\\s+|us\\s+|them\\s+)?(?<topic>(?:an?\\s+|the\\s+)?(?:life|water|rock|carbon|nitrogen)\\s+(?:cycle|circle)(?:\\s+(?:of|for)\\s+.{2,40}?)?|(?:the\\s+)?history\\s+of\\s+.{2,40}?)[\\s.!?]*(?:please)?[\\s.!?]*$`, 'i');
/** Words that make it a task for the students. */
export const CLASSWORK = /\b(?:your|partners?|notebooks?|homework|worksheets?|desks?|paper|page)\b/i;
/** "Draw the life cycle of a frog": the topic and its kind, or null. */
export const readDrawing = (text) => { const topic = text.match(DRAW)?.groups.topic; return topic && !CLASSWORK.test(text) ? readTopic(topic.replace(/^an?\s+/i, '')) : null; };
