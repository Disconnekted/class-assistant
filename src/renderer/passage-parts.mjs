// Understands what teachers call the parts of a passage: the examples, the reasons, the characters, what Joon said,
// the words that show contrast, the writer's opinion. Rules find most of them. The AI model finds the others, if it is there.

import { namesIn, scopeOf, SCOPE } from './language.mjs';
import { sentences } from './match.mjs';
import { NUMBER, ORDINAL, ORDINALS, toNumber } from './numbers.mjs';

const any = (words) => new RegExp(`(?<![\\p{L}’'-])(?:${words.replaceAll(' ', '\\s+')})(?![\\p{L}’'-])`, 'giu');
const FEELINGS = any('happy|happily|sad|sadly|angry|angrily|afraid|scared|frightened|terrified|worried|nervous|anxious|excited|proud|proudly|lonely|jealous|surprised|amazed|shocked|disappointed|upset|embarrassed|ashamed|guilty|bored|confused|calm|relaxed|relieved|grateful|thankful|hopeful|hopeless|cheerful|delighted|pleased|glad|miserable|furious|annoyed|frustrated|homesick|curious|brave|shy|joy|joyful|sorrow|fear|anger|love|loved|loves|hate|hated|hates|cried|cry|crying|smiled|smiling|laughed|sighed|trembled|wept|heartbroken');
const WORDS = {
  contrast: any('however|but|although|though|even though|even so|while|whereas|yet|despite|in spite of|on the other hand|instead|instead of|rather than|nevertheless|nonetheless|unlike|in contrast|by contrast|on the contrary|still(?=,)'),
  cause: any('because|because of|so|so that|therefore|as a result|as a result of|consequently|thus|hence|since(?!\\s+(?:then|\\d))|due to|for this reason|for these reasons|that is why|this is why|in order to|leads? to|led to|causes?|caused'),
  time: any("(?:(?:that|this|last|the next|next|one|every|each)\\s+(?:day|night|morning|afternoon|evening|week|month|year|time|summer|winter|spring|autumn|weekend))|(?:in|since|by|from)\\s+\\d{4}|(?:(?:a|an|one|two|three|four|five|six|many|several|\\d+)\\s+)?(?:few\\s+)?(?:minutes?|hours?|days?|weeks?|months?|years?)\\s+(?:later|ago)|long ago|in the (?:morning|afternoon|evening)|(?:at|by) (?:night|noon|midnight)|at first|at last|first(?=,)|then|next(?!\\s+to\\b)|finally|suddenly|later on|later|soon|now|today|yesterday|tomorrow|tonight|once upon a time|when|while|before|afterwards|after that|after|until|during|meanwhile|at the same time|eventually|in the end|always|often|sometimes|never|usually"),
  sequence: any('first(?!\\s+\\p{Ll}+\\b(?<!first\\s+of))|firstly|first of all|at first|to begin with|second|secondly|third|thirdly|next|then|after that|before that|later|finally|lastly|in the end|at last'),
  adding: any('and also|also|in addition|in addition to|additionally|moreover|furthermore|besides|as well as|as well|too|another'),
  example: any('for example|for instance|such as|e\\.g\\.|including|like(?=\\s+\\p{Ll}+(?:,|\\s+(?:and|or)\\b))'),
  comparison: any('like|as|similarly|likewise|in the same way|both|same|similar|than|more|less|unlike|compared (?:to|with)'),
};
const WORD_NAMES = [
  ['contrast', 'contrast(?:ing)?|opposition|a\\s+contrast|differences?|a\\s+difference'], ['cause', 'cause(?:\\s*(?:and|or)\\s*(?:effect|result))?|reasons?|results?|effects?'], ['time', 'time'],
  ['sequence', 'sequence|sequencing|order|the\\s+order|steps'], ['adding', 'addition|adding|more\\s+information'], ['example', 'examples?|an\\s+example'], ['comparison', 'comparison|comparing|similarit(?:y|ies)'],
];
const WORD_LABELS = { contrast: 'contrast words', cause: 'cause and effect words', time: 'time words', sequence: 'order words', adding: 'adding words', example: 'example words', comparison: 'comparing words' };

const OTHERS = '(?:some|other|many|most|a\\s+few|certain)\\s+(?:\\p{L}+\\s+)?(?:people|students|parents|teachers|scientists|experts|adults|children|critics|doctors|writers)|others|critics|opponents|supporters|those\\s+who|it\\s+is\\s+(?:often\\s+)?(?:said|argued|believed)|(?:people|students|parents|teachers)';
const OPINION = new RegExp(`\\b(?:in\\s+my\\s+(?:opinion|view)|i\\s+(?:strongly\\s+|really\\s+|firmly\\s+)?(?:think|believe|feel|agree|disagree|prefer)|personally|if\\s+you\\s+ask\\s+me|should(?:n[’']t)?|ought\\s+to|had\\s+better)\\b|\\b(?:${OTHERS})\\s+(?:\\p{L}+\\s+)?(?:think|believe|argue|feel|say|claim|love|hate|prefer|agree|disagree)s?\\b|\\b(?:is|are|was|were)\\s+(?:\\p{L}+\\s+)?(?:better|best|worse|worst|unfair|fair|wrong|important|boring|beautiful|terrible|wonderful|useful|useless)\\b`, 'iu');
const OWN_OPINION = [/\b(?:in\s+my\s+(?:opinion|view)|i\s+(?:strongly\s+|really\s+|firmly\s+)?(?:think|believe|feel|agree|disagree|prefer)|personally)\b/i, /\b(?:should(?:n[’']t)?|ought\s+to|must)\b/i];
const FACT = /\d|\b(?:scientists?|researchers?|research|stud(?:y|ies)|surveys?|experts?|doctors?)\s+(?:\p{L}+\s+)?(?:have\s+|has\s+)?(?:found|find|shows?|showed|shown|discovered|say|says|proved?|report(?:ed)?)\b|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand|million|billion|half|per\s*cent|percent)\b/iu;
const ADVICE = /\b(?:you|we|they|people|students|children|parents|teachers|schools?|everyone|it)\s+(?:\p{L}+\s+)?(?:should(?:n[’']t)?|must(?:n[’']t)?|ought\s+to|need\s+to|had\s+better)\b|\bthe\s+(?:best|easiest)\s+way\s+to\b|\b(?:it\s+is|it[’']s)\s+(?:important|a\s+good\s+idea|best|better|wise)\s+to\b|^(?:always|never|try\s+to|remember\s+to|make\s+sure|avoid|don[’']t)\b/iu;
const ENUMERATES = /^\W*(?:first(?:ly|\s+of\s+all)?|second(?:ly)?|third(?:ly)?|fourth(?:ly)?|to\s+begin\s+with|(?:one|another|the\s+(?:first|second|third|next|last|final|main|other))\s+(?:\p{L}+\s+)?(?:reason|advantage|benefit|problem|point|argument)|in\s+addition|additionally|moreover|furthermore|besides|finally|lastly|also)\b/iu;
const ANNOUNCES = /\b(?:there\s+are|here\s+are|for)\s+(?:\p{L}+\s+)?(?:reasons|causes|advantages|benefits|ways|problems)\b[^,]*[.:]$/iu;
const BECAUSE = /\b(?:because(?:\s+of)?|due\s+to|the\s+reason\s+(?:is|was|for)|that\s+is\s+why|this\s+is\s+why|thanks\s+to)\b/i;
const COUNTS = /^\W*(?:first|second|third|fourth|to\s+begin\s+with|(?:one|another|the\s+(?:first|second|third|next|last|final|main|other))\s+(?:\p{L}+\s+)?(?:reason|advantage|benefit|problem|point|argument))/iu;
const FOLLOWS = /^\W*(?:because\s+of\s+(?:this|that|these|it)|due\s+to\s+(?:this|that)|(?:that|this)\s+is\s+why|thanks\s+to\s+(?:this|that))\b/i; // what comes of a reason
const RESULT = /^\W*(?:therefore|as\s+a\s+result|consequently|thus|hence|for\s+(?:this|that)\s+reason|so|that\s+is\s+why|this\s+is\s+why)\b[\s,]*/i;

/** Sentences that a kind names. `list` has the sentences of the passage, each {start, end, words, block}. */
const SENTENCES = {
  examples: (list) => list.filter(({ words }) => /\b(?:for\s+(?:example|instance)|such\s+as|e\.g\.|(?:an|another|one|a\s+good)\s+example\s+(?:is|of))/i.test(words)),
  reasons(list) {
    const told = [];
    list.forEach((one, i) => {
      if (ANNOUNCES.test(one.words)) for (let next = i + 1; list[next]?.block === one.block; next += 1) told.push(list[next]);
    });
    const may = list.filter(({ words }) => !ANNOUNCES.test(words) && !/\?["”’)]*$/.test(words) && !FOLLOWS.test(words));
    // "First, ... Second, ..." are the reasons. The claim that they are for often has a "because" too, and isn't one of them.
    const counted = may.filter(({ words }) => ENUMERATES.test(words)), clear = counted.filter(({ words }) => COUNTS.test(words));
    return list.filter((one) => told.includes(one) || (clear.length > 1 ? counted : may).includes(one) && (clear.length > 1 || BECAUSE.test(one.words) || counted.includes(one)));
  },
  opinions: (list) => list.filter(({ words }) => OPINION.test(words)),
  writer: (list) => { for (const pattern of OWN_OPINION) { const found = list.filter(({ words }) => pattern.test(words) && !/^\W*(?:some|other|many)\s/i.test(words)); if (found.length) return found.slice(0, 1); } return []; },
  facts: (list) => list.filter(({ words }) => FACT.test(words) && !OPINION.test(words)),
  advice: (list) => list.filter(({ words }) => ADVICE.test(words)),
  counterargument(list) {
    const said = new RegExp(`\\b(?:${OTHERS})\\s+(?:\\p{L}+\\s+)?(?:argue|say|believe|think|claim|disagree|worry|complain|feel)s?\\b`, 'iu');
    const found = list.filter(({ words }) => said.test(words)), later = found.filter(({ block }) => block !== list[0]?.block);
    return (later.length ? later : found).slice(0, 2);
  },
  questions: (list) => list.filter(({ words }) => /\?["”’)]*$/.test(words)),
  exclamations: (list) => list.filter(({ words }) => /!["”’)]*$/.test(words)),
  comparisons: (list) => list.filter(({ words }) => /\b(?:is|are|was|were|be|looks?|looked|feels?|felt|sounds?|just|much|seems?)\s+like\b|\bas\s+\p{L}+\s+as\b|\bthan\b|\bsimilar\s+to\b|\bcompared\s+(?:to|with)\b|\b(?:similarly|likewise|both)\b/iu.test(words)),
  conditionals: (list) => list.filter(({ words }) => /\b(?:if|unless)\b/i.test(words)),
};
/** One and several of each kind. */
const LABELS = { examples: 'example', reasons: 'reason', opinions: 'opinion', writer: 'opinion', facts: 'fact', advice: ['piece of advice', 'pieces of advice'], counterargument: 'counterargument', questions: 'question', exclamations: 'exclamation', conditionals: 'if sentence', comparisons: 'comparison', causes: 'cause', effects: 'effect', quotes: ['line of speech', 'lines of speech'], characters: 'character', feelings: 'feeling word', passive: 'passive sentence', relative: 'relative clause' };
const NAMES = [
  ['examples', '(?:specific\\s+)?examples?'], ['reasons', '(?:main\\s+)?(?:reasons?|arguments?)'], ['writer', "(?:writer|author|narrator|speaker)[’']?s\\s+(?:own\\s+|main\\s+)?(?:opinion|view|point\\s+of\\s+view|position|claim)"],
  ['opinions', 'opinions?'], ['facts', 'facts?'], ['advice', '(?:pieces?\\s+of\\s+)?advice|suggestions?|recommendations?|tips'], ['counterargument', 'counter[\\s-]?(?:arguments?|claims?)|opposing\\s+(?:opinions?|views?|arguments?|side)|other\\s+side(?:\\s+of\\s+the\\s+argument)?'],
  ['causes', 'causes?'], ['effects', 'effects?|results?|consequences?'], ['conditionals', "if[\\s-]?(?:sentences?|clauses?)|conditionals?(?:\\s+sentences?)?|sentences?\\s+with\\s+if"], ['passive', 'passive\\s+sentences?|sentences?\\s+in\\s+the\\s+passive(?:\\s+voice)?'],
  ['relative', '(?:relative|adjective)\\s+clauses?'], ['comparisons', 'comparisons?|similes?'], ['exclamations', 'exclamations?|exclamation\\s+sentences?'],
  ['quotes', "dialogues?|quotes?|quotations?|quoted\\s+(?:words|speech)|direct\\s+speech|speech|conversations?|(?:words|sentences|things)\\s+(?:that\\s+)?(?:people|somebody|someone|the\\s+characters)\\s+(?:say|said|says)"],
  ['characters', '(?:main\\s+)?characters?|people(?:\\s+in\\s+the\\s+story)?'], ['feelings', "feelings?|emotions?|(?:feeling|emotion|emotional)\\s+words?|words?\\s+(?:about|for|that\\s+show|showing|of)\\s+(?:feelings?|emotions?)"],
];
// What no rule can find. The AI model reads the passage for these. `like` is what a sentence about it says, for a computer without the model.
const THOUGHTS = [
  ['setting', 'setting', 'where and when the story happens'], ['problem', '(?:main\\s+)?(?:problem|conflict)', 'something goes wrong and there is a problem'], ['solution', '(?:solution|resolution)', 'the problem is solved'],
  ['climax', '(?:climax|turning\\s+point|most\\s+exciting\\s+part)', 'the most exciting moment'], ['lesson', '(?:lesson|moral|message|theme)', 'the lesson that somebody learned'], ['purpose', "(?:(?:author|writer)[’']?s\\s+)?purpose", 'why the writer wrote this'],
  ['ending', 'ending', 'how it ends'], ['advantages', '(?:advantages?|benefits?|pros|good\\s+points?)', 'an advantage, something good about it'], ['disadvantages', '(?:disadvantages?|drawbacks?|cons|bad\\s+points?)', 'a disadvantage, something bad about it'],
];

const COLOR = '(?:\\s+(?:in|with)\\s+(?:red|blue|green|yellow|pink|orange|purple))?';
const EVERY = '(?:(?:all|every|each|any|both)\\s+(?:of\\s+)?)?(?:(?:the|a|an|his|her|their|its|some)\\s+)?';
const WHERE = `${SCOPE}(?:\\s+(?:in|of|from)\\s+(?:the|this)\\s+(?:story|essay|article|book|argument))?`;
const tidy = (rest) => rest.trim().replace(/[\s,.!?]+$/, '').replace(/[\s,]+(?:please|everyone|everybody|now|for me|class|here)$/i, '').replace(new RegExp(`${COLOR}$`, 'i'), '');
const SAYS = '(?:says?|said|shouts?|shouted|asks?|asked|answers?|answered|replies|replied|whispers?|whispered|tells?|told|cries|cried|yells?|yelled|exclaims?|exclaimed|explains?|explained|adds?|added|begs?|begged|calls?|called|warns?|warned|screams?|screamed|mutters?|muttered)';

/**
 * Reads what follows "highlight". Null if it names no part of a passage.
 * @returns {{kind: string, scope: object, pick?: {index: number}, one?: boolean, who?: string, words?: string, thought?: string, like?: string}[] | null}
 */
export function readParts(rest) {
  const text = tidy(rest);
  let match = text.match(new RegExp(`^${EVERY}(?:words?|phrases?|connectors?)(?:\\s+or\\s+phrases?)?\\s+(?:(?:that|which)\\s+)?(?:shows?|showing|express(?:es)?|signals?|introduces?|give|mean|of|for)\\s+(?<name>${WORD_NAMES.map(([, names]) => names).join('|')})${WHERE}$`, 'i'))
    ?? text.match(new RegExp(`^${EVERY}(?<name>${WORD_NAMES.map(([, names]) => names).join('|')})\\s+(?:(?:signal|linking|transition)\\s+)?(?:words?|phrases?|connectors?|signals?|expressions?)${WHERE}$`, 'i'));
  if (match) return [{ kind: 'words', words: WORD_NAMES.find(([, names]) => new RegExp(`^(?:${names})$`, 'i').test(match.groups.name))[0], scope: scopeOf(match.groups) }];

  match = text.match(new RegExp(`^(?:everything|all(?:\\s+the\\s+(?:words|things))?|what(?:ever)?|(?:the\\s+)?(?:words|sentences?|lines?)(?:\\s+(?:that|which))?)\\s+(?:that\\s+)?(?<who>(?:the\\s+|her\\s+|his\\s+|their\\s+)?[\\p{L}’'-]+(?:\\s+[\\p{L}’'-]+)?)\\s+(?:is\\s+|was\\s+)?${SAYS}${WHERE}$`, 'iu'))
    ?? text.match(new RegExp(`^(?:the\\s+)?(?:words|lines|dialogue|speech|quotes?)\\s+(?:of|by|from)\\s+(?<who>\\p{Lu}[\\p{L}’'-]+)$`, 'u')) ?? text.match(new RegExp(`^(?<who>\\p{Lu}[\\p{L}-]+)[’']s\\s+(?:words|lines?|dialogue|speech|quotes?)$`, 'u'));
  if (match && !/^(?:it|that|this|text|the\s+(?:text|passage|author|writer|title|question|book|story|sentence))$/i.test(match.groups.who)) return [{ kind: 'quotes', who: match.groups.who.replace(/^(?:the|her|his|their)\s+/i, ''), said: `what ${match.groups.who} says`, scope: scopeOf(match.groups) }];

  // "The causes and the effects", "the second reason", "the advice in paragraph two"
  const known = [...NAMES, ...THOUGHTS].map(([, names]) => names).join('|');
  match = text.match(new RegExp(`^${EVERY}(?:(?<which>${ORDINAL}|\\d+(?:st|nd|rd|th))\\s+)?(?<name>${known})(?:\\s+(?:and|or)\\s+(?:the\\s+|its\\s+)?(?<second>${known}))?${WHERE}$`, 'iu'));
  if (!match) return null;
  const { which, name, second } = match.groups;
  const nameOf = (said) => { const find = (list) => list.find(([, names]) => new RegExp(`^(?:${names})$`, 'iu').test(said)); const rule = find(NAMES); if (rule) return { kind: rule[0] }; const [thought, , like] = find(THOUGHTS); return { kind: 'thought', thought, like }; };
  const pick = which && { pick: { index: /last/i.test(which) ? -1 : /^\d/.test(which) ? parseInt(which, 10) - 1 : ORDINALS.indexOf(which.toLowerCase()) } };
  return [name, second].filter(Boolean).map((said) => ({ ...nameOf(said), said: said.toLowerCase(), one: !/s$/i.test(said) || /^(?:counter|cons$|pros$)/i.test(said), scope: scopeOf(match.groups), ...pick }));
}

const QUESTION = `(?:question|number)\\s+(?:number\\s+)?(?<n>${NUMBER})`;
/** "The answer to question three", "where it says the answer to number 2". The number, or null. */
export function readAnswerWish(rest) {
  const match = tidy(rest).match(new RegExp(`^(?:where\\s+(?:it\\s+(?:says|gives)|(?:we|you)\\s+(?:can\\s+)?(?:find|see))\\s+)?(?:(?:the|a)\\s+)?(?:(?:sentence|part|line|place|words?)\\s+(?:that|which|where)\\s+(?:\\w+\\s+){0,3}?)?(?:answers?|evidence|proof|clues?)\\s*(?:sentence\\s+)?(?:(?:to|for|of)\\s+)?${QUESTION}(?:\\s+(?:in|from)\\s+the\\s+(?:text|passage|story))?$`, 'i'));
  return match && toNumber(match.groups.n);
}

const ROLES = any("(?:grand)?(?:mother|father|parents?|son|daughter|ma|pa)|mum|mom|dad|mommy|daddy|brothers?|sisters?|uncle|aunt|cousins?|twins?|farmers?|teachers?|doctors?|nurses?|friends?|neighbou?rs?|kings?|queens?|princes?|princess|wizard|witch|giant|captain|soldiers?|police(?:man|woman)?|driver|shopkeeper|baker|old\\s+(?:man|woman)|boys?|girls?|man|woman|baby|scientists?|principal|coach|students?|stranger|thief|hunter|fisherman|sailor|servant");
const PEOPLE = new RegExp(`${ROLES.source}|(?<![\\p{L}’'-])\\p{Lu}\\p{Ll}+(?:-\\p{L}\\p{Ll}+)?`, 'gu');
const HER = /^(?:she|(?:grand)?(?:mother|ma|daughter)|mum|mom|mommy|sisters?|aunt|girls?|woman|queen|princess|witch)$/i, HIM = /^(?:he|(?:grand)?(?:father|pa|son)|dad|daddy|brothers?|uncle|boys?|man|king|prince|wizard)$/i;
const NOT_NAME = /^(?:The|He|She|They|It|Then|So|But|And|At|In|On|Instead|Finally|Suddenly|When|After|Before|Her|His|My|I|That|This|There|What|One|As|By|For|From|To|With|Now|Next|Later|However|Although|Because|While|If|You|We|Your|Our|Their|Its|All|Every|Everyone|Nobody|Some|Many|Most|No|Yes)$/;
const VERB_WORDS = new RegExp(`\\b${SAYS}\\b`, 'i');
/** What is said between quotation marks, each with who says it as far as that can be told: {start, end, who: string[]}. */
export function quotesIn(text, range) {
  const found = [];
  const part = text.slice(range.start, range.end);
  for (const match of part.matchAll(/“[^“”]{2,600}”|"[^"]{2,600}"|(?<![\p{L}\p{N}])‘[^‘]{2,400}?[.,!?…]’(?!\p{L})/gu)) {
    const start = range.start + match.index, end = start + match[0].length;
    if (!/[.,!?…:;—-]["”’]$/.test(match[0]) && !VERB_WORDS.test(text.slice(Math.max(range.start, start - 40), start))) continue; // a word in quotation marks is not speech
    found.push({ start, end });
  }
  let last = '';
  found.forEach((quote, i) => {
    const before = text.slice(found[i - 1]?.end ?? range.start, quote.start), after = text.slice(quote.end, found[i + 1]?.start ?? range.end);
    const tail = after.match(/^[^.!?\n]*(?:\n(?!\n)[^.!?\n]*)*/)[0], lead = before.split(/[.!?]\s/).at(-1);
    const told = VERB_WORDS.test(tail) && !/\.["”’]$/.test(text.slice(quote.start, quote.end)) ? tail : VERB_WORDS.test(lead) && /[,:]\s*$/.test(lead) ? lead : null;
    // "He said": the person who was named last before it.
    const pronoun = told?.match(/\b(?:he|she)\b/i)?.[0].toLowerCase();
    const named = told && (/\p{Lu}\p{Ll}+/u.test(told.replace(/^\W*(?:The|He|She|They|I|It|Then|So|But|And|Her|His|My)\b/, '')) || !/\b(?:he|she|they|it|i)\b/i.test(told));
    // Who "he" is: the person named last before it, with the word in front, as in "her brother Min-jun".
    const people = pronoun ? [...text.slice(range.start, quote.start).replace(/“[^”]*”|"[^"]*"/g, (said) => ' '.repeat(said.length)).matchAll(PEOPLE)].filter(({ 0: word }) => !NOT_NAME.test(word) && !(pronoun === 'he' ? HER : HIM).test(word)) : [];
    const person = people.at(-1), title = person && people.at(-2)?.index + people.at(-2)?.[0].length + 1 === person.index ? `${people.at(-2)[0]} ` : '';
    quote.who = told === null ? (i ? last : lead) : named ? told : `${told} ${title}${person?.[0] ?? ''}`;
    last = quote.who;
  });
  return found;
}

const PASSIVE = /\b(?:is|are|was|were|be|been|being)\b/i;
const MODAL_BEFORE = /\b(?:to|and|or|can|could|will|would|should|may|might|must|not|never|often|also|always)\s+$/i;
/** From "who" or "which" up to the main verb of the sentence. */
function relativeClauses(nlp, text, range) {
  const part = text.slice(range.start, range.end).replace(/\s/g, ' '), found = [];
  for (const { terms } of nlp(part).json({ offset: true })) terms.forEach((term, i) => {
    const word = term.normal, before = terms[i - 1];
    if (!/^(?:who|which|whose|where|that)$/.test(word) || !before?.tags.some((tag) => ['Noun', 'ProperNoun', 'Pronoun'].includes(tag))) return;
    if (word === 'that' && !terms[i + 1]?.tags.some((tag) => ['Verb', 'Pronoun', 'Adverb'].includes(tag))) return;
    if (/^(?:is|are|was|were|be|so|such)$/.test(before.normal)) return;
    let end = i, verbs = 0;
    for (let n = i + 1; n < terms.length; n += 1) {
      const { tags, offset } = terms[n];
      const verb = tags.includes('Verb') && !terms[n - 1].tags.includes('Verb') && !tags.includes('Gerund') && !MODAL_BEFORE.test(part.slice(0, offset.start));
      if ((verb && ++verbs > 1) || (verbs && /^(?:when|because|if|while|although|though|until|so|but)$/.test(terms[n].normal))) break;
      end = n;
      if (/[,;.!?]/.test(terms[n].post)) break;
    }
    if (end > i) found.push({ start: range.start + term.offset.start, end: range.start + terms[end].offset.start + terms[end].text.length });
  });
  return found.map(({ start, end }) => ({ start, end: end - (text.slice(start, end).match(/[\s.,;!?]+$/)?.[0].length ?? 0) }));
}

/** What makes something happen, and what happens: {cause, effect} ranges for each pair. */
export function causesIn(text, list) {
  const pairs = [];
  list.forEach((one, i) => {
    const { start, end, words } = one, clean = (from, to) => { while (from < to && /[\s,;]/.test(text[from])) from++; while (to > from && /[\s,;.!?]/.test(text[to - 1])) to--; return { start: from, end: to }; };
    const add = (cause, effect) => { if (cause.end - cause.start > 3 && effect.end - effect.start > 3) pairs.push({ cause, effect }); };
    let match;
    if ((match = words.match(RESULT)) && list[i - 1]?.block === one.block) add(clean(list[i - 1].start, list[i - 1].end), clean(start + match[0].length, end));
    else if ((match = words.match(/^\W*(?:because|since|as)\b[^,]*,/i)) && !/^\W*(?:since\s+\d|as\s+(?:a|an|well|soon|long|you)\b)/i.test(words)) add(clean(start, start + match[0].length), clean(start + match[0].length, end));
    else if ((match = words.match(/[\s,]+(?:because|due\s+to|as\s+a\s+result\s+of)\b/i))) { const stop = words.slice(match.index + match[0].length).search(/[;]|\.\s/); add(clean(start + match.index, stop < 0 ? end : start + match.index + match[0].length + stop), clean(start, start + match.index)); }
    else if ((match = words.match(/,\s+so\s+(?!that\b)|\bso\s+(?:\p{L}+\s+){1,2}that\b/iu))) { const from = start + match.index; /that$/i.test(match[0]) ? add(clean(start, from + match[0].length - 4), clean(from + match[0].length, end)) : add(clean(start, from), clean(from + match[0].length, end)); }
    else if ((match = words.match(/\b(?:is|are|was|were)\s+caused\s+by\s+/i))) add(clean(start + match.index + match[0].length, end), clean(start, start + match.index));
    else if ((match = words.match(/(?:,\s+which)?\s+(?:causes?|caused|leads?\s+to|led\s+to|makes|made)\s+(?=\S+\s+\S)/i)) && /which|caus|lead|led/i.test(match[0])) add(clean(start, start + match.index), clean(start + match.index + match[0].length, end));
  });
  return pairs;
}

/**
 * The places of one kind in a passage. `thought` needs the AI model, so it finds nothing here.
 * @param {{start, end}[]} blocks The paragraphs to look in. @param {{start, end}[]} [page] All paragraphs of the page.
 * @returns {{places: {start: number, end: number}[], names: string[]}} `names` is what one of them is called, and several if that isn't the same with an s.
 */
export function findParts(nlp, text, blocks, { kind, who, words, pick }, page = blocks) {
  const list = blocks.flatMap((block, i) => sentences(text, block).map((range) => ({ ...range, block: i, words: text.slice(range.start, range.end).replace(/\s+/g, ' ') })));
  let places = [];
  if (kind === 'words') places = blocks.flatMap((block) => [...text.slice(block.start, block.end).matchAll(WORDS[words])].map((match) => ({ start: block.start + match.index, end: block.start + match.index + match[0].length })));
  else if (kind === 'feelings') places = blocks.flatMap((block) => [...text.slice(block.start, block.end).matchAll(FEELINGS)].map((match) => ({ start: block.start + match.index, end: block.start + match.index + match[0].length })));
  else if (kind === 'quotes') {
    places = blocks.flatMap((block) => quotesIn(text, block));
    if (who) places = places.filter((quote) => new RegExp(`(?<!\\p{L})${who.replace(/[^\p{L}\p{N} -]/gu, '.')}(?!\\p{L})`, 'iu').test(quote.who));
  } else if (kind === 'characters') {
    const seen = new Set();
    const all = [...namesIn(nlp, text, blocks, page), ...blocks.flatMap((block) => [...text.slice(block.start, block.end).matchAll(ROLES)].map((match) => ({ start: block.start + match.index, end: block.start + match.index + match[0].length })))];
    places = all.sort((a, b) => a.start - b.start).filter(({ start, end }) => { const key = text.slice(start, end).toLowerCase().replace(/\s+/g, ' '); return !seen.has(key) && seen.add(key); }); // the first time each of them comes up
  } else if (kind === 'passive') places = list.filter(({ words: said }) => PASSIVE.test(said) && nlp(said).has('(is|are|was|were|be|been|being) #Adverb? (#PastTense|#Participle)') && !/\b(?:is|are|was|were|be|been)\s+(?:\w+ly\s+|so\s+|very\s+)?(?:tired|excited|interested|bored|disappointed|worried|surprised|scared|married|used\s+to)\b(?!.*\b(?:is|are|was|were)\s+\w+ed\s+by\b)/i.test(said));
  else if (kind === 'relative') places = blocks.flatMap((block) => relativeClauses(nlp, text, block));
  else if (kind === 'causes' || kind === 'effects') places = causesIn(text, list).map((pair) => pair[kind.slice(0, -1)]);
  else if (SENTENCES[kind]) places = SENTENCES[kind](list);
  if (pick) places = places.at(pick.index) ? [places.at(pick.index)] : [];
  return { places: places.map(({ start, end }) => ({ start, end })), names: kind === 'words' ? [WORD_LABELS[words].replace(/s$/, ''), WORD_LABELS[words]] : [LABELS[kind] ?? kind].flat() };
}

/** A real paragraph, also when it has a number or begins with "Work": a few sentences, and nothing to fill in or to choose. */
export const isProse = (text) => {
  const said = text.replace(/^\s*\(?\d{1,2}\s*[.)]\s+/, '').trim(), long = said === text.trim() ? 35 : 15;
  const sentences = (said.match(/[.!?]["”’)]*(?=\s|$)/g) ?? []).length, asks = /\?["”’)]*$/.test(said); // a paragraph may end with a question, after enough sentences
  return said.split(/\s+/).length >= long && sentences >= (asks ? 4 : long > 15 ? 3 : 2) && !/_{3}|…|\.{4}|(?:\s\(?[a-e]\s?[.)]\s.*){2}/is.test(said);
};
/** Questions and blanks under a passage are not a part of it. */
export const isExercise = (text) => !isProse(text) && /^\s*\(?\d{1,2}\s*[.)]\s/.test(text) && /\?|_{3}|…|\.{4}/.test(text);

/** The first or the last few words of a place. */
export function trimToWords(text, range, { end, count }) {
  const words = [...text.slice(range.start, range.end).matchAll(/\S*[\p{L}\p{N}]\S*/gu)].map((match) => ({ start: range.start + match.index, end: range.start + match.index + match[0].length }));
  if (words.length < count) return range;
  return end === 'first' ? { start: range.start, end: words[count - 1].end } : { start: words.at(-count).start, end: range.end };
}

// ---------- Headings ----------

const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/^\s*(?:the|a|an)\s+/, '').replace(/\s+/g, ' ').trim();
/**
 * "The paragraph under better habits" is "paragraph 4".
 * @param {{title: string, paragraphs: number[]}[]} sections The headings inside the page's passage, with the paragraphs under each, counted from 1.
 */
export function nameSections(input, sections) {
  if (!sections.length || !/\b(?:sections?|part|paragraphs?|under|below|heading)\b/i.test(input)) return input;
  for (const { title, paragraphs } of [...sections].sort((a, b) => b.title.length - a.title.length)) {
    const words = plain(title).split(' ');
    if (!paragraphs.length || !words[0]) continue;
    const heading = `["“'‘]?(?:(?:the|an?)\\s+)?${words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^\\p{L}\\p{N}]+')}[?!.]?["”'’]?`;
    const link = "(?:\\s+(?:that[’']?s\\s+|that\\s+is\\s+|which\\s+is\\s+)?(?:under|underneath|below|beneath|after|about|on|called|named|titled|headed|with\\s+the\\s+(?:heading|title))\\s+|[\\s,:]+)(?:the\\s+)?(?:(?:sub)?heading\\s+|title\\s+)?";
    const pattern = new RegExp(`(?:(?:all\\s+(?:of\\s+)?)?(?:the\\s+)?(?:whole\\s+)?(?<unit>sections?|parts?|paragraphs?|text|everything)${link}|(?<inside>\\b(?:in|of|from)\\s+)(?:the\\s+)?(?=${heading}\\s+(?:section|part|paragraph)))${heading}(?:\\s+(?:section|part|paragraph))?(?=[\\s.,!?]*$|\\s+(?:in|with|and)\\b)`, 'iu');
    if (!pattern.test(input)) continue;
    const place = paragraphs.length > 1 ? `paragraphs ${paragraphs[0]} to ${paragraphs.at(-1)}` : `paragraph ${paragraphs[0]}`;
    return input.replace(pattern, (...all) => `${all.at(-1).inside ?? ''}${place}`);
  }
  return input;
}
