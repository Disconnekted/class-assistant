// Understands talk about words and grammar: "a synonym for leapt is jumped", "underline all the verbs",
// "find a word that means wet", "the main idea of paragraph two is that frogs adapt".

import { splitPosition } from './positions.mjs';

const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
const NUMBERS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const ORDINAL = `(?:${ORDINALS.join('|')}|last)`;
const NUMBER = `(?:\\d+|${NUMBERS.join('|')})`;
const toIndex = (text) => (/^last$/i.test(text) ? -1 : /^\d+$/.test(text) ? Number(text) - 1 : [ORDINALS, NUMBERS].map((list) => list.indexOf(text.toLowerCase())).find((i) => i >= 0));

/** What each name stands for, as tags of the grammar library. */
const GRAMMAR = [
  [/^(?:proper\s+nouns?|names?)$/, { names: true, name: 'names' }],
  [/^plural(?:\s+nouns?|s)$/, { match: '#Plural', not: '#Pronoun|#ProperNoun', name: 'plural nouns' }],
  [/^(?:present\s+perfect)(?:\s+(?:tense|verbs?))?$/, { match: '(have|has) #Adverb? (#PastTense|#Participle)', whole: true, name: 'present perfect verbs' }],
  [/^(?:past\s+perfect)(?:\s+(?:tense|verbs?))?$/, { match: 'had #Adverb? (#PastTense|#Participle)', whole: true, name: 'past perfect verbs' }],
  [/^(?:past\s+(?:continuous|progressive))(?:\s+(?:tense|verbs?))?$/, { match: '(was|were) #Adverb? #Gerund', whole: true, name: 'past continuous verbs' }],
  [/^(?:present\s+(?:continuous|progressive))(?:\s+(?:tense|verbs?))?$/, { match: '(am|is|are) #Adverb? #Gerund', whole: true, name: 'present continuous verbs' }],
  [/^infinitives?$/, { match: 'to #Adverb? #Infinitive', whole: true, name: 'infinitives' }],
  [/^phrasal\s+verbs?$/, { match: '#PhrasalVerb+', whole: true, name: 'phrasal verbs' }],
  [/^articles?$/, { match: '(a|an|the)', name: 'articles' }],
  [/^nouns?$/, { match: '#Noun', not: '#Pronoun|#Possessive|#ProperNoun', name: 'nouns' }],
  [/^pronouns?$/, { match: '#Pronoun', name: 'pronouns' }],
  [/^(?:past\s+tense(?:\s+verbs?)?|(?:verbs?|words?)\s+in\s+(?:the\s+)?past(?:\s+tense)?)$/, { match: '#PastTense', name: 'past tense verbs' }],
  [/^(?:present\s+tense(?:\s+verbs?)?|(?:verbs?|words?)\s+in\s+(?:the\s+)?present(?:\s+tense)?)$/, { match: '#PresentTense', name: 'present tense verbs' }],
  [/^(?:modals?|modal\s+verbs?)$/, { match: '#Modal', name: 'modal verbs' }],
  [/^(?:gerunds?|-?ing\s+(?:words?|verbs?|forms?))$/, { match: '#Gerund', name: '-ing words' }],
  [/^(?:action\s+(?:verbs?|words?)|verbs?|doing\s+words?)$/, { match: '#Verb', name: 'verbs' }],
  [/^comparatives?(?:\s+(?:adjectives?|forms?|words?))?$/, { match: '#Comparative', name: 'comparatives' }],
  [/^superlatives?(?:\s+(?:adjectives?|forms?|words?))?$/, { match: '#Superlative', name: 'superlatives' }],
  [/^(?:adjectives?|describing\s+words?)$/, { match: '#Adjective', extra: 'adjectives', name: 'adjectives' }],
  [/^adverbs?$/, { match: '#Adverb', name: 'adverbs' }],
  [/^prepositions?$/, { match: '#Preposition', name: 'prepositions' }],
  [/^(?:transitions?|(?:transition(?:al)?|signal)\s+(?:words?|phrases?)(?:\s+and\s+phrases)?)$/, { transitions: true, name: 'transition words' }],
  [/^(?:conjunctions?|connectives?|connectors?|linking\s+words?)$/, { match: '#Conjunction', extra: 'linking', name: 'linking words' }],
  [/^(?:contractions?)$/, { match: '@hasContraction', name: 'contractions' }],
  [/^(?:passives?|passive\s+(?:voice|verbs?))$/, { match: '(is|are|was|were|be|been|being) #Adverb? (#PastTense|#Participle)', whole: true, name: 'passive verbs' }],
  [/^subjects?$/, { subject: true, name: 'subjects' }],
  [/^(?:key|important)\s+(?:words?|vocabulary|terms?)$/, { key: true, name: 'key words' }],
  [/^numbers?$/, { match: '#Value', name: 'numbers' }],
  [/^(?:difficult|hard|tricky|challenging|unfamiliar|new)\s+(?:words?|vocabulary)$/, { rare: true, name: 'less common words' }],
];
const GRAMMAR_NAMES = '(?:(?:present|past)\\s+(?:perfect|continuous|progressive)(?:\\s+(?:tense|verbs?))?|plural(?:\\s+nouns?|s)|infinitives?|phrasal\\s+verbs?|articles|proper\\s+nouns?|names?|nouns?|pronouns?|(?:past|present)\\s+tense(?:\\s+verbs?)?|(?:verbs?|words?)\\s+in\\s+(?:the\\s+)?(?:past|present)(?:\\s+tense)?|modals?(?:\\s+verbs?)?|gerunds?|-?ing\\s+(?:words?|verbs?|forms?)'
  + '|(?:transition(?:al)?|signal)\\s+(?:words?|phrases?)(?:\\s+and\\s+phrases)?|transitions?|(?:action|doing|describing|linking)\\s+(?:words?|verbs?)|verbs?|(?:comparative|superlative)(?:s|\\s+(?:adjectives?|forms?|words?))?|adjectives?|adverbs?|prepositions?|conjunctions?|connectives?|connectors?|contractions?|passives?|passive\\s+(?:voice|verbs?)|numbers?|subjects?|(?:difficult|key|important|hard|tricky|challenging|unfamiliar|new)\\s+(?:words?|vocabulary|terms?))';
const LINKING = /^(?:however|therefore|although|though|moreover|furthermore|because|since|unless|while|whereas|meanwhile|finally|firstly|secondly|then|also|instead|besides|consequently|thus|hence|nevertheless|if|when|after|before|until)$/i;

// Words that lead from one idea to the next. Those in STARTING only do so at the start of a sentence.
const TRANSITIONS = ['for example', 'for instance', 'such as', 'in addition', 'in addition to', 'additionally', 'furthermore', 'moreover', 'besides', 'as well as', 'not only', 'however', 'nevertheless', 'nonetheless', 'on the one hand', 'on the other hand',
  'in contrast', 'by contrast', 'in comparison', 'by comparison', 'instead', 'instead of', 'rather than', 'although', 'even though', 'even so', 'despite', 'in spite of', 'whereas', 'similarly', 'likewise', 'in the same way',
  'because', 'because of', 'since then', 'due to', 'as a result', 'as a result of', 'therefore', 'thus', 'hence', 'consequently', 'for this reason', 'for these reasons', 'that is why', 'this is why', 'so that', 'in order to',
  'meanwhile', 'at the same time', 'at first', 'at last', 'in the end', 'after that', 'before that', 'later on', 'afterwards', 'eventually', 'finally', 'in fact', 'in reality', 'in particular', 'especially', 'above all', 'most importantly', 'more importantly',
  'in other words', 'in short', 'in conclusion', 'in summary', 'to sum up', 'to conclude', 'overall', 'in general', 'unless', 'otherwise', 'even if', 'as long as', 'according to'];
const STARTING = ['first', 'firstly', 'first of all', 'to begin with', 'second', 'secondly', 'third', 'thirdly', 'next', 'then', 'later', 'last', 'lastly', 'also', 'but', 'yet', 'so', 'still', 'while', 'since', 'when', 'after', 'before', 'until', 'once', 'if', 'unlike', 'like', 'another', 'today', 'now', 'soon', 'suddenly', 'clearly', 'of course', 'as'];
const phrases = (list) => [...list].sort((a, b) => b.length - a.length).map((words) => words.replaceAll(' ', '\\s+')).join('|');
const TRANSITION = new RegExp(`(?<=^|[.!?:;]["”’)]*\\s+|\\n\\s*["“]?)(?:${phrases([...STARTING, ...TRANSITIONS])})(?![\\p{L}’'-])|(?<![\\p{L}’'-])(?:${phrases(TRANSITIONS)})(?![\\p{L}’'-])`, 'giu');

/** "In the second paragraph", "in this sentence", "on page 3". */
export const SCOPE = `(?:\\s+(?:in|on|of|from|for)\\s+(?:(?:the|this|that)\\s+)?(?:(?:whole\\s+)?(?<nth>${ORDINAL}|next)?\\s*(?<unit>sentence|paragraph)(?:\\s+(?<count>${NUMBER}))?|(?:text|passage|story|page|worksheet|reading)))?(?:\\s+(?:on|of|from)\\s+(?:page\\s+(?<page>\\d+|${NUMBERS.join('|')})|(?:the|this)\\s+page))?`;
export function scopeOf({ nth, unit, count, page }) {
  const scope = {};
  if (unit) scope.kind = unit.toLowerCase();
  if (/^next$/i.test(nth ?? '')) scope.next = true;
  else if (nth || count) scope.index = toIndex(nth ?? count);
  if (page) scope.page = toIndex(page) + 1;
  return scope;
}
const clean = (text) => text.trim().replace(/^[\s"“”'‘’,:]+|[\s"“”'‘’.,:;!?]+$/g, '').replace(/^(?:the\s+)?(?:words?|phrase)\s+["“'‘]?(?=\S)/i, '').trim();
const WORDS = '["“\'‘]?[\\w\'’-]+(?:\\s+[\\w\'’-]+){0,3}?["”\'’]?';

/** "The main ideas", "all the supporting details in paragraph two", "the main idea and the supporting details". Null if it isn't about these. */
export function readIdeas(rest) {
  const text = rest.trim().replace(/[\s,.!]+$/, '').replace(/[\s,]+(?:please|together|guys|everyone|everybody|now|for me|class|here)$/i, '').replace(/\s+(?:in|with)\s+(?:red|blue|green|yellow|pink|orange|purple)$/i, '');
  const main = '(?:main|key|central|big|most\\s+important)\\s+(?:idea|point)s?|topic\\s+sentences?';
  const details = '(?:the\\s+)?(?:supporting|supportive|key|important)\\s+(?:details?|sentences?|ideas?|points?|facts?|evidence|examples?|reasons?)|details|evidence';
  const match = text.match(new RegExp(`^(?:all\\s+(?:of\\s+)?)?(?:(?:the|its|their|each|every)\\s+)?(?:(?<main>${main})(?:(?:,|\\s+and|\\s+with|\\s*/)\\s*(?:its\\s+|their\\s+)?(?<both>${details}))?|(?<details>${details}))${SCOPE}$`, 'i'));
  if (!match) return null;
  const { main: first, both, details: only } = match.groups;
  // One main idea is looked for in one paragraph, elsewhere.
  if (first && !both && !/s$/i.test(first) && !/^(?:each|every|all)\b/i.test(text)) return null;
  return { ideas: [...(first ? ['main'] : []), ...(both || only ? ['details'] : [])], scope: scopeOf(match.groups) };
}

/** Which words to mark, when they are named by their grammar. `rest` is what follows "highlight". */
export function readGrammar(rest) {
  const text = rest.trim().replace(/[\s,.!]+$/, '').replace(/[\s,]+(?:please|together|guys|everyone|everybody|now|for me|class)$/i, '').replace(/\s+(?:in|with)\s+(?:red|blue|green|yellow|pink|orange|purple)$/i, '');
  const every = '(?:(?:all|every|each|any)\\s+(?:of\\s+)?)?(?:the\\s+|their\\s+)?';
  let match = text.match(new RegExp(`^${every}(?<name>${GRAMMAR_NAMES}(?:(?:,\\s*|\\s+and\\s+|,\\s*and\\s+)(?:all\\s+)?(?:the\\s+)?${GRAMMAR_NAMES})*)${SCOPE}$`, 'i'));
  if (match) {
    const rules = match.groups.name.toLowerCase().replace(/\s+/g, ' ').split(/(?:,|\band\b)\s*(?:and\s+)?(?:all\s+)?(?:the\s+)?/).map((name) => GRAMMAR.find(([pattern]) => pattern.test(name.trim()))?.[1]).filter(Boolean);
    if (rules.length === 1) return { grammar: rules[0], scope: scopeOf(match.groups) };
    if (rules.length) return { grammar: { any: rules, name: rules.map((rule) => rule.name).join(' and ') }, scope: scopeOf(match.groups) };
  }
  // "The first transition word", "the last two verbs", "the next adjective in paragraph 2"
  match = text.match(new RegExp(`^(?:the\\s+)?(?<which>${ORDINAL}|next)\\s+(?:(?<many>${NUMBER})\\s+)?(?<name>${GRAMMAR_NAMES})${SCOPE}$`, 'i'));
  const rule = match && GRAMMAR.find(([pattern]) => pattern.test(match.groups.name.toLowerCase().replace(/\s+/g, ' ')))?.[1];
  if (rule) {
    const { which, many } = match.groups;
    return { grammar: rule, scope: scopeOf(match.groups), pick: { ...(/next/i.test(which) ? { next: true } : { index: toIndex(which) }), count: many ? toIndex(many) + 1 : 1 } };
  }
  match = text.match(new RegExp(`^(?<every>(?:all\\s+|every\\s+)?)(?:an?\\s+|the\\s+|any\\s+)?(?<what>words?|synonyms?|phrases?|expressions?)${SCOPE}\\s+(?:(?:that|which)\\s+)?(?:means?|meaning|(?:is|are)\\s+(?:similar\\s+to|(?:a\\s+)?synonyms?\\s+(?:for|of)|the\\s+same\\s+as)|similar\\s+to|for|of)\\s+(?:the\\s+same\\s+(?:thing\\s+)?as\\s+)?(?<meaning>.+)$`, 'i'))
    ?? text.match(new RegExp(`^(?<every>(?:all\\s+|every\\s+)?)(?:an?\\s+|the\\s+|any\\s+)?(?<what>words?|synonyms?)\\s+(?:(?:that|which)\\s+)?(?:means?|meaning|for|of)\\s+(?:the\\s+same\\s+(?:thing\\s+)?as\\s+)?(?<meaning>${WORDS})${SCOPE}$`, 'i'));
  const inside = match?.groups.meaning.match(new RegExp(`^(.+?)(${SCOPE.replaceAll('?<nth>', '').replaceAll('?<unit>', '').replaceAll('?<count>', '').replaceAll('?<page>', '')})$`, 'i'));
  if (inside?.[2]) { const trimmed = readGrammar(`${text.slice(0, -inside[0].length)}${inside[1]}`); if (trimmed) return { ...trimmed, scope: { ...scopeOf(inside[2].match(new RegExp(`^${SCOPE}$`, 'i')).groups), ...trimmed.scope } }; }
  if (match && clean(match.groups.meaning).split(/\s+/).length <= 6) {
    return { synonymOf: clean(match.groups.meaning), every: Boolean(match.groups.every) || /s$/i.test(match.groups.what), scope: scopeOf(match.groups) };
  }
  return null;
}

const NOT_WORDS = /^(?:it|that|this|which|what|he|she|they|we|you|i|there|here|these|those|who|and|so|but|or|no|yes|by|the|a|an)$/i;
const PARTS = '(?:(?:proper\\s+)?noun|verb|adjective|adverb|pronoun|preposition|conjunction|phrasal\\s+verb|idiom|metaphor|simile|(?:past|present|future)\\s+tense|past\\s+participle|gerund|comparative|superlative|subject|object|plural|topic\\s+sentence|linking\\s+word|transition\\s+word)';
// "The answer is a noun" and "the author is someone who..." are about the lesson, not about a word on the page.
const NOT_PASSAGE = /^(?:(?:the|an?|this|that|our|your)\s+)?(?:answer|question|author|writer|homework|word|one|main\s+idea|test|lesson|topic|first|second|next|last)\b/i;
const OPENING = '^[\\s,]*(?:(?:okay|ok|so|and|now|right|good|yes|remember|class|everyone|everybody|here)[\\s,]+)*';

const ASKED = '(?:some\\s+|an?\\s+|the\\s+|its\\s+|another\\s+|a\\s+few\\s+|two\\s+|three\\s+)?(?:good\\s+|other\\s+|possible\\s+)*(?<kind>synonyms?|antonyms?|opposites?|similar\\s+words?|meanings?|definitions?|what\\s+(?:it|that|this)\\s+means)';
const WORD_REQUEST = new RegExp(`(?:^\\W*|[\\s,]*(?:,|\\.|\\band\\b|\\bthen\\b)[\\s,]*)(?:(?:and|then|also|please|now|can\\s+you|everyone)[\\s,]+)*(?<verb>write|give|add|show|tell|find|put|include|say)\\s+(?:down\\s+|in\\s+)?(?:me\\s+|us\\s+)?${ASKED}(?:\\s+(?:for|of)\\s+(?<word>[\\w'’-]+(?:\\s+[\\w'’-]+){0,2}?))?(?:\\s+(?:down|too|as\\s+well|here|there|(?:next\\s+to|beside|by|above|under|below)\\s+(?:it|that|this|the\\s+word)))?[\\s.!?]*$`, 'i');

/**
 * "Underline dragonfly and write some synonyms": what comes before, and the request about the word.
 * @returns {{before: string, command: object}|null} The command's word is null when it is a word marked earlier.
 */
export function readWordRequest(sentence) {
  const match = sentence.match(WORD_REQUEST);
  if (!match) return null;
  const { verb, kind, word } = match.groups;
  const before = sentence.slice(0, match.index).trim();
  const named = word && !/^(?:it|this|that|them|the\s+word|this\s+word|that\s+word)$/i.test(word) ? word : null;
  const head = before.replace(/^.*?\b(?:highlight|underlin(?:e|ing)|circle|mark)\s+/i, '');
  const marked = head.match(/^(?:the\s+)?(?:words?\s+)?["“]?(?<it>[\w'’-]+(?:\s+[\w'’-]+)?)["”]?(?:\s+here)?[\s,.]*$/i)?.groups.it;
  if (!named && before && !(marked && head !== before)) return null;
  return { before, command: { action: 'define', word: clean((named ?? marked ?? '').replace(/^the\s+word\s+/i, '')) || null, ...(/anto|oppo/i.test(kind) && { opposite: true }), ...(!/^(?:tell|show|say|find)$/i.test(verb) && { write: /mean|defin/i.test(kind) ? 'meaning' : true }) } };
}

/**
 * What a sentence says about words. @returns {object|null} A command:
 * meaning: write what a word means beside it. define: show a word's meaning and synonyms.
 * mainIdea: write a paragraph's main idea beside it. attend: mark a word the teacher points out. note: write down what was just said.
 */
export function readWordTalk(sentence, { spoken = false } = {}) {
  const text = sentence.trim().replace(/[.!\s]+$/, '');
  const asks = /\?$/.test(text);
  const say = (pattern) => text.replace(/\?+$/, '').match(new RegExp(OPENING + pattern, 'i'));
  const meaning = (word, other, sign = '=') => {
    const lower = (said) => (/^\p{Lu}\p{Ll}/u.test(said) && !/^I\b/.test(said) && sentence.trim().startsWith(said) ? said[0].toLowerCase() + said.slice(1) : said);
    const [a, b] = [lower(clean(word)), lower(clean(other)).replace(/^to\s+(?=\w+$)/i, '')];
    return a && b && !NOT_WORDS.test(b) && !NOT_WORDS.test(a.split(/\s+/)[0]) && a.split(/\s+/).length <= 4 && b.split(/\s+/).length <= 8 ? { action: 'meaning', word: a, text: b, sign } : null;
  };
  let match;

  // "Synonym for solve in paragraph two"
  if (/\b(?:synonyms?|antonyms?|opposites?|words?|meaning|definition|mean)\b/i.test(text)) {
    const split = splitPosition(text.replace(/\?+$/, ''));
    const asked = split?.words && split.places.length === 1 && /^[\s,]+(?:in|on|of|from)\b/i.test(text.slice(split.words.length)) && readWordTalk(`${split.words}${asks ? '?' : ''}`, { spoken });
    if (asked?.action === 'define' && asked.word) return { ...asked, within: split.places[0] };
  }

  if (/^\W*(?:\w+[\s,]+){0,6}?(?:cross|highlight|underline|circle|mark|draw|write|put|delete|remove)\b/i.test(text) && !/\bdown$/i.test(text) && !/\bwrite\b.+\b(?:above|over|on\s+top\s+of)\b/i.test(text)) return null; // read elsewhere
  // Questions and requests
  if ((match = text.match(/^\W*(?:(?:okay|ok|now|and|so|please|(?:tell\s+me|give\s+(?:me|us)|show\s+me|find|write|add|can\s+you\s+(?:find|give\s+(?:me|us)|write|add))(?:\s+(?:an?|some|the))?)[\s,.]+)*(?<kind>synonyms?|antonyms?|opposites?|another\s+word)(?:\s+(?:please|here|for\s+(?:it|that|this)(?:\s+word)?))?\W*$/i)))
    return { action: 'define', word: null, write: true, ...(/anto|oppo/i.test(match.groups.kind) && { opposite: true }) };
  if ((match = say('(?:(?:can|could)\\s+(?:you|anyone|we)\\s+(?:please\\s+)?)?(?:find|look\\s+for|show\\s+me|look\\s+at)\\s+(?<rest>.+)$'))) {
    const words = readGrammar(match.groups.rest);
    if (words?.synonymOf && !/^(?:an?\s+|another\s+|the\s+)?(?:synonym|word)s?\s+for\b/i.test(match.groups.rest)) return { action: 'markWords', style: 'highlight', ...words };
  }
  if ((match = say(`(?:an?\\s+|the\\s+|another\\s+|some\\s+)?(?<kind>synonyms?|antonyms?|opposites?|(?:an)?other\\s+words?|meaning|definition)\\s+(?:for|of)\\s+(?:the\\s+word\\s+)?(?<word>[\\w'’-]+(?:\\s+[\\w'’-]+)?)(?:\\s+here)?$`))) {
    const opposite = /antonym|opposite/i.test(match.groups.kind);
    return { action: 'define', word: clean(match.groups.word), ...(opposite && { opposite: true }), ...(!/meaning|definition/i.test(match.groups.kind) && { write: true }) };
  }
  if ((match = say(`(?:(?:who\\s+)?(?:can|could|does|do|who|knows)\\s+(?:you|anyone|anybody|someone|somebody|knows?|us)?\\s*(?:please\\s+)?(?:know\\s+|tell\\s+us\\s+|tell\\s+me\\s+|give\\s+me\\s+|think\\s+of\\s+|find\\s+|say\\s+)?)?(?:(?:what(?:['’]?s|\\s+is|\\s+are|\\s+would\\s+be)|find|give\\s+(?:me|us)|show\\s+(?:me|us)|look\\s+up|think\\s+of|tell\\s+me)\\s+)?(?:an?|another|some|the)?\\s*(?:other\\s+)?(?<kind>synonyms?|antonyms?|opposites?|word|meaning|definition)\\s+(?:for|of)\\s+(?<word>${WORDS})(?:\\s+(?:in|on)\\s+(?:the|this)\\s+(?:text|passage|page|paragraph|sentence))?$`))
    && !/\s(?:is|would|could|might)\s/i.test(` ${match.groups.word} `) && (asks || /^\W*(?:\w+\s+){0,2}(?:what|find|give|show|look|think|tell|who|can|could)\b/i.test(text) || (!spoken && !/^the\b/i.test(text)))) return { action: 'define', word: clean(match.groups.word), ...(/antonym|opposite/i.test(match.groups.kind) && { opposite: true }) };
  if ((match = say(`(?:(?:and\\s+)?what\\s+(?:does|do)\\s+(?<word>${WORDS})\\s+mean(?:\\s+(?:here|in\\s+(?:this\\s+(?:sentence|context|paragraph)|korean|english)))?|define\\s+(?<word2>${WORDS}))$`))) {
    const word = clean(match.groups.word ?? match.groups.word2);
    return NOT_WORDS.test(word) || /^(?:the\s+|our\s+)?(?:author|writer|narrator|text|passage|story|poem|teacher)\b/i.test(word) ? null : { action: 'define', word };
  }
  if (asks) return null;

  // Statements
  if ((match = say(`(?:the\\s+)?(?:key|important|main)\\s+(?:(?<kind>word|phrase|expression)s?|sentence|line|part)(?:\\s+(?:here|in\\s+(?:this|the)\\s+\\w+))?\\s+(?:is|are)[\\s,:]+(?<what>.+)$`))) return { action: 'attend', what: `the ${match.groups.kind ?? 'sentence'} ${match.groups.what}` };
  if ((match = say(`(?:(?:this|the\\s+next)\\s+(?:sentence|line|part)\\s+is\\s+(?:very\\s+|really\\s+|so\\s+)?(?:important|useful|key)|(?:remember|read)\\s+(?:this|the\\s+next)\\s+(?:sentence|line|part))[\\s,.:]+(?<what>\\S+\\s+\\S+\\s+\\S.*)$`))) return { action: 'attend', what: `the sentence ${match.groups.what}` };
  if ((match = say(`(?:an?|another|the|one)\\s+(?:good\\s+|possible\\s+)?(?<kind>synonym|antonym|opposite|word)\\s+(?:for|of)\\s+(?<word>${WORDS})\\s+(?:is|would\\s+be|could\\s+be|might\\s+be)\\s+(?<other>.+)$`))) return meaning(match.groups.word, match.groups.other, /antonym|opposite/i.test(match.groups.kind) ? '≠' : '=');
  if ((match = say(`(?<other>${WORDS})\\s+is\\s+(?:an?|another|the)\\s+(?:good\\s+)?(?<kind>synonym|antonym|opposite|word)\\s+(?:for|of)\\s+(?<word>${WORDS})$`))) return meaning(match.groups.word, match.groups.other, /antonym|opposite/i.test(match.groups.kind) ? '≠' : '=');
  if ((match = say(`(?<word>${WORDS})\\s+(?:here\\s+)?(?:just\\s+|basically\\s+|really\\s+)?means\\s+(?:the\\s+same\\s+(?:thing\\s+)?as\\s+|something\\s+like\\s+|that\\s+(?:something|someone|it)\\s+is\\s+)?(?<other>.+)$`))) return meaning(match.groups.word, match.groups.other);
  if ((match = say(`(?:an?\\s+)?(?<word>${WORDS})\\s+is\\s+(?:also\\s+)?(?:an?|the|in\\s+the)\\s+(?<name>${PARTS})(?:\\s+(?:here|of\\s+(?<base>[\\w'’-]+)|in\\s+(?:this|the)\\s+(?:sentence|paragraph|text)))?$`))) {
    const { word, name, base } = match.groups;
    return !NOT_PASSAGE.test(word) && meaning(word, base ? `${name} of ${base}` : name, '');
  }
  if ((match = say(`(?:an?|the)\\s+(?<word>[\\w'’-]+(?:\\s+[\\w'’-]+)?)\\s+is\\s+(?<other>(?:something|someone|somebody|a\\s+(?:person|place|thing|type|kind|group|part|piece)|an\\s+(?:animal|object|area|idea)|when)\\b.+)$`))) return !NOT_PASSAGE.test(match.groups.word) && meaning(match.groups.word, match.groups.other);
  if ((match = text.match(new RegExp(`${OPENING}(?:please\\s+)?write\\s+(?<other>.+?)\\s+(?:above|over|on\\s+top\\s+of)\\s+(?<word>${WORDS})$`, 'i')))) return meaning(match.groups.word, match.groups.other, '');
  if ((match = say(`(?:the\\s+)?main\\s+(?:idea|point|message)(?:\\s+(?:of|in|for)\\s+(?:(?:the|this|that)\\s+)?(?:(?<nth>${ORDINAL}|next)\\s+)?(?:paragraph|text|passage|page|story)(?:\\s+(?<count>${NUMBER}))?)?\\s+is\\s+(?:about\\s+|that\\s+)?(?<idea>.{4,})$`)) && !/^(?:in|on|at|usually|often|always|sometimes|normally|generally|not|very|important|here|there|what|the\s+most|easy|hard|clear)\b/i.test(match.groups.idea)) {
    const { nth, count, idea } = match.groups;
    return { action: 'mainIdea', text: clean(idea), scope: { kind: 'paragraph', ...(nth && !/next/i.test(nth) ? { index: toIndex(nth) } : count ? { index: toIndex(count) } : {}), ...(/next/i.test(nth ?? '') && { next: true }) } };
  }
  if ((match = say(`(?:let['’]?s\\s+)?(?:look(?:\\s+(?:carefully|closely))?\\s+at|notice|focus\\s+on|pay\\s+(?:close\\s+)?attention\\s+to|see|check|find|go\\s+(?:back\\s+)?to|move\\s+(?:on\\s+)?to|turn\\s+to)\\s+(?<what>(?:(?:the|this|that)\\s+)?(?:(?:${ORDINAL}|next|previous)\\s+)?(?:word|phrase|expression|sentence|part|line|paragraph|title|question|number)s?\\b.*)$`))) return { action: 'attend', what: match.groups.what };
  if (say('(?:(?:great|exactly|perfect|excellent|correct|that[\'’]s\\s+right|very\\s+good|well\\s+done)[\\s,.!]+)*(?:(?:please|let[\'’]?s|everyone|everybody|you\\s+can)[\\s,]+)*(?:write|put|note|get)\\s+(?:that|it|this)\\s+down$')) return { action: 'note', said: true };
  return null;
}

/** Text of the same length with line breaks as spaces, so that positions stay right. */
const flat = (text) => text.replace(/\s/g, ' ');

/** The subject of each sentence, as the grammar library sees it. */
function subjects(nlp, text, range) {
  let from = range.start;
  return nlp(flat(text.slice(range.start, range.end))).sentences().json().flatMap(({ text: sentence, sentence: parts }) => {
    const at = flat(text).indexOf(sentence.trim(), from);
    if (at < 0) return [];
    from = at + sentence.trim().length;
    const subject = parts?.subject?.replace(/[^\p{L}\p{N}'’ -]/gu, '').trim();
    const place = subject ? flat(text).toLowerCase().indexOf(subject.toLowerCase(), at) : -1;
    return place >= 0 && place < from ? [{ start: place, end: place + subject.length }] : [];
  });
}

/** The words in a stretch of text that a grammar rule names. `nlp` is the grammar library. */
export function findGrammar(nlp, text, range, rule) {
  if (rule.any) return rule.any.flatMap((one) => findGrammar(nlp, text, range, one)).sort((a, b) => a.start - b.start);
  if (rule.subject) return subjects(nlp, text, range);
  if (rule.names) return namesIn(nlp, text, [range]);
  if (rule.transitions) return [...text.slice(range.start, range.end).matchAll(TRANSITION)].map((match) => ({ start: range.start + match.index, end: range.start + match.index + match[0].length }));
  const doc = nlp(flat(text.slice(range.start, range.end)));
  let found = doc.match(rule.match);
  if (rule.not) found = found.not(rule.not);
  const spot = ({ offset: { start, length } }) => ({ start: range.start + start, end: range.start + start + length });
  const words = found.json({ offset: true }).flatMap((phrase) => {
    const terms = phrase.terms.filter((term) => /[\p{L}\p{N}]/u.test(term.text) && term.offset);
    if (!terms.length) return [];
    return rule.whole ? [{ start: spot(terms[0]).start, end: spot(terms.at(-1)).end }] : terms.map(spot);
  });
  if (rule.extra === 'linking') {
    for (const phrase of doc.terms().json({ offset: true })) for (const term of phrase.terms) {
      if (LINKING.test(term.text) && !words.some(({ start }) => start === spot(term).start)) words.push(spot(term));
    }
  }
  if (rule.extra === 'adjectives') {
    // "Early in the morning" and "pushed hard against" say how or when, so they are adverbs there.
    for (let i = words.length - 1; i >= 0; i--) {
      const { start, end } = trimWord(text, words[i].start, words[i].end) ?? words[i];
      if (/^(?:early|late|hard|fast)$/i.test(text.slice(start, end)) && /^(?:\s+(?:in|on|at|against|to|for|into)\b|[.,;!])/.test(text.slice(end, end + 12)) && !/\b(?:is|are|was|were|be|been|very|too|so)\s+$/i.test(text.slice(Math.max(0, start - 8), start))) words.splice(i, 1);
    }
    // the library calls "back" in "its back legs" a noun
    for (const { terms } of doc.json({ offset: true })) terms.forEach((term, i) => {
      if (/^(?:back|front|left|right)$/.test(term.normal) && terms[i + 1]?.tags.includes('Noun') && /\s$/.test(term.post) && !words.some(({ start }) => start === spot(term).start)) words.push(spot(term));
    });
  }
  return words.map(({ start, end }) => trimWord(text, start, end)).filter(Boolean).sort((a, b) => a.start - b.start)
    .filter((word, i, all) => i === 0 || word.start >= all[i - 1].end);
}
function trimWord(text, start, end) {
  while (start < end && !/[\p{L}\p{N}]/u.test(text[start])) start++;
  while (end > start && !/[\p{L}\p{N}]/u.test(text[end - 1])) end--;
  return end > start ? { start, end } : null;
}

/** Capitalised words that are names, not only the start of a sentence. */
export function namesIn(nlp, text, ranges, page = ranges) {
  const inside = new Set();
  const starts = /(?:^|[.!?:]["”’)]*\s+|[“"‘(]\s*|\n\n\s*)$/;
  for (const range of page) for (const match of text.slice(range.start, range.end).matchAll(/(?<![\p{L}’'-])\p{Lu}[\p{Ll}]+(?:-\p{L}\p{Ll}+)?/gu)) {
    const before = text.slice(Math.max(range.start, range.start + match.index - 6), range.start + match.index);
    if (!starts.test(before) && match.index > 0) inside.add(match[0]);
  }
  const said = nlp(ranges.map(({ start, end }) => text.slice(start, end)).join(' '));
  const known = new Set(said.match('(#Person|#Place)').terms().json().flatMap(({ terms }) => terms.map((term) => term.text.replace(/[^\p{L}-]|[’']s$/gu, ''))));
  return ranges.flatMap((range) => [...text.slice(range.start, range.end).matchAll(/(?<![\p{L}’'-])\p{Lu}[\p{Ll}]+(?:-\p{L}\p{Ll}+)?(?:\s+\p{Lu}\p{Ll}+)*/gu)].flatMap((match) => {
    const words = match[0].split(/\s+/), first = words[0];
    const skip = !inside.has(first) && !(known.has(first) && !/^(?:The|He|She|They|It|We|You|His|Her|My|In|At|On|If|So|But|And|What|Who|Why|How|When|Where)$/.test(first)) ? 1 : 0;
    if (words.length === skip) return [];
    const from = skip ? match[0].length - match[0].slice(first.length).trimStart().length : 0;
    return [{ start: range.start + match.index + from, end: range.start + match.index + match[0].length }];
  })).filter(({ start, end }) => !/^(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day$|^(?:January|February|March|April|May|June|July|August|September|October|November|December|English|Korean|Chinese|I)$/.test(text.slice(start, end)));
}

/** Every word that carries meaning, with its simpler forms: {start, end, forms, part}. */
export function contentWords(nlp, text, range) {
  return nlp(flat(text.slice(range.start, range.end))).json({ offset: true }).flatMap(({ terms }) => terms).filter((term) => term.offset && /^\p{L}{3,}/u.test(term.normal))
    .map((term) => {
      const part = ['Verb', 'Adjective', 'Adverb', 'Noun'].find((tag) => term.tags.includes(tag));
      const place = trimWord(text, range.start + term.offset.start, range.start + term.offset.start + term.offset.length);
      return part && place && !term.tags.some((tag) => ['Pronoun', 'Copula', 'Auxiliary', 'Modal', 'ProperNoun'].includes(tag)) ? { ...place, part: part.toLowerCase(), forms: wordForms(nlp, term.normal, part) } : null;
    }).filter(Boolean);
}

export function wordForms(nlp, word, part) {
  const plain = word.toLowerCase().replace(/[’]/g, "'").replace(/'s$/, '').trim();
  const forms = [plain];
  const add = (view) => { const form = view.text().trim().toLowerCase(); if (form && form !== plain) forms.push(form); };
  if (!part || part === 'Verb') add(nlp(plain).tag('Verb').verbs().toInfinitive());
  if (!part || part === 'Noun') add(nlp(plain).tag('Noun').nouns().toSingular());
  if (/(?:er|est)$/.test(plain)) forms.push(plain.replace(/(?:er|est)$/, ''), plain.replace(/(?:er|est)$/, 'e'), plain.replace(/i(?:er|est)$/, 'y'), plain.replace(/(.)\1(?:er|est)$/, '$1'));
  if (/ed$|ing$/.test(plain)) forms.push(plain.replace(/(?:ed|ing)$/, ''), plain.replace(/(?:ed|ing)$/, 'e'), plain.replace(/(.)\1(?:ed|ing)$/, '$1'));
  return [...new Set(forms)];
}
