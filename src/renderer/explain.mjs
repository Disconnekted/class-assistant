// Turns what a teacher says while explaining into a simple picture: steps, a cycle, a timeline, a comparison,
// causes and effects, or a web of ideas. It works from the words people use to join ideas ("first", "because", "but").

const OPENERS = /^(?:(?:okay|ok|so|well|now|right|alright|all right|um+|uh+|er+|and|but|also|you see|you know|as you know|basically|actually|remember|i mean|let'?s say|for example|for instance|imagine(?: that)?|look|yes|yeah|in fact|of course|of all)[\s,]+)+/i;
const ORDER = /^(?:(?:and|so)\s+)?(?:first(?:ly)?(?: of all)?|to (?:start|begin)(?: with)?|in the beginning|at first|second(?:ly)?|third(?:ly)?|fourth|fifth|next|then|and then|after (?:that|this)|afterwards?|later(?: on)?|finally|lastly|last of all|at last|at the end|in the end|eventually|step (?:one|two|three|four|five|six|\d+)|the (?:first|second|third|fourth|fifth|next|last|final) (?:step|stage|thing)(?: (?:that )?you (?:do|have to do|need to do))?(?: is(?: that| to)?)?)\b[\s,:]*/i;
const AGAIN = /\b(?:(?:starts?|begins?|happens?|goes|repeats?)\s+(?:all\s+)?(?:over\s+)?again|over and over|repeats?(?: itself)?|cycle|goes back to the (?:start|beginning)|back to the beginning)\b/i;
const WHEN = /^(?:(?:and|then|but)\s+)?(?:(?:in|by|around|about|since|until|on|at)\s+)?(?<when>(?:the\s+)?(?:early |late |mid )?(?:1[0-9]|20)\d\d(?:s)?(?:\s+(?:bc|ad))?|\d{1,4}\s+(?:bc|ad)|(?:january|february|march|april|may|june|july|august|september|october|november|december)(?:\s+\d{1,2}(?:st|nd|rd|th)?)?(?:,?\s+\d{4})?|(?:the\s+)?(?:early\s+|late\s+)?(?:morning|afternoon|evening)|(?:mid)?night|noon|lunchtime|monday|tuesday|wednesday|thursday|friday|saturday|sunday|(?:\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?::\d\d)?\s*(?:o'?clock|[ap]\.?m\.?)|(?:a|one|two|three|four|five|six|seven|eight|nine|ten|twenty|\d+)\s+(?:years?|days?|weeks?|months?|hours?|minutes?)\s+(?:later|ago)|after\s+(?:a|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(?:years?|days?|weeks?|months?|hours?|minutes?)|today|yesterday|tomorrow|long ago)\b[\s,:]*/i;
const WHEN_LAST = new RegExp(`\\s+(?:in|on|at|around)\\s+${WHEN.source.slice(WHEN.source.indexOf('(?<when>')).replace('\\b[\\s,:]*', '')}$`, 'i');
const JOINS = [
  { link: 'because', turn: true, pattern: /\s*,?\s+(?:because|since|as a result of|due to)\s+(?:of\s+)?/i },
  { link: 'so', pattern: /\s*,?\s+(?:so(?! (?:that|much|many|\w+ (?:that|and))\b)|and so|which means(?: that)?|that means(?: that)?|which (?:causes?|makes?|leads? to)|therefore|as a result|and that'?s why|that'?s why)\s*,?\s+/i },
  { link: 'so', pattern: /\s+(?:leads? to|led to|results? in|causes?|caused|brings? about)\s+/i },
];
const CAUSE_START = /^(?:(?:and|so)\s+)?(?:so|therefore|as a result|because of (?:this|that)|that'?s why|(?:this|that) (?:means|causes?d?|makes|made|leads to|led to)|which means)(?:\s+that)?\b[\s,]*/i;
const IF = /^(?:(?:and|but|so)\s+)?(?:if|when|whenever)\s+(?<cause>[^,]+?),\s*(?:then\s+)?(?<effect>.+)$/i;
const BECAUSE = /^(?:(?:and|but|so)\s+)?(?:because|since)\s+(?<cause>[^,]+?),\s*(?<effect>.+)$/i;
const CONTRAST = /\s*(?:,|;)?\s+(?:but|whereas|while|although|however|yet)\s*,?\s+/i;
const CONTRAST_START = /^(?:(?:but|and)\s+)?(?:on the other hand|however|in contrast|but|whereas|instead|by contrast|unlike)\b[\s,]*/i;
const BOTH = /^(?:(?:but|and|so)\s+)?(?:(?:they|these|the two)?\s*(?:are\s+)?both|both of them|(?:the )?two of them|(?:they|both) (?:are|have) (?:the same|similar))\b/i;
const FILLERS = /\b(?:really|very|just|basically|actually|kind of|sort of|you know|i think|i guess|a little bit|quite|of course|simply|probably|usually|always|also|even|like,)\s+/gi;
const EMPTY = /^(?:it|that|this|they|we|you|i|he|she|there|what|who|how|why|do|does|did|is|are|can|could|will|would|ok|okay|yes|no|right|good|great|look|listen|see|now|so)?[\s.!?]*$/i;

const tidy = (text) => text.replace(/\s+/g, ' ').replace(/^[\s,.;:]+|[\s,.;:!?]+$/g, '');
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const count = (text) => text.split(/\s+/).filter(Boolean).length;

/** A few words that say what a clause is about: "it slowly turns into a frog, which is great" becomes "Slowly turns into a frog". */
export function shorten(clause, most = 9, { alone = false } = {}) {
  let text = tidy(clause.replace(OPENERS, '').replace(FILLERS, ''));
  text = text.replace(/^(?:what happens is(?: that)?|the thing is(?: that)?|this is (?:when|where|because)|that is (?:when|where)|there(?:'s| is| are| was| were)|(?:you|we)(?:'ll| will)? (?:have to|need to|can|should|must|got to)|(?:you|we)(?:'ll| will)? (?:can )?(?:see|have|get|need)(?= (?:a|an|the|some|two|three|\w+s)\b)|(?:you|we)(?:'ll| will)?)\s+(?=\S+)/i, '');
  // Beside its subject, "they live near water" only needs "live near water".
  if (alone) text = text.replace(/^(?:it(?:'s| is| was| has)?|they(?:'re| are| were| have)?|he|she|this|that)\s+(?=\S+)/i, '').replace(/^(?:the|a|an|some)\s+(?=\S+\s+\S+)/i, '');
  if (count(text) > most) text = tidy(text.split(/,|\s+(?:but|and|so)\s+(?=(?:it|he|she|they|we|you|i|the)\b)|\s+(?:which|that|because|so that|in order to|where|who)\s+/i)[0]);
  if (count(text) > most) {
    const words = text.split(' ');
    // Stop before a small joining word, so that the end does not hang.
    let end = most;
    for (let i = most; i > 3; i -= 1) if (/^(?:in|on|at|to|for|with|from|by|of|and|or|into|onto|during|through|as|until|after|before)$/i.test(words[i])) { end = i; break; }
    text = words.slice(0, end).join(' ');
  }
  text = tidy(text).replace(/\s+(?:the|a|an|of|to|and|or|in|on|at|with|for|by|its|their|is|are)$/i, '');
  return EMPTY.test(text) ? '' : capital(text);
}

/** The thing a clause is about, if it is named: "cats sleep a lot" is about "cats". */
function subjectOf(nlp, clause) {
  const text = tidy(clause.replace(OPENERS, '').replace(CONTRAST_START, ''));
  const plural = text.match(/^(?:the\s+)?(?<it>\w+s)\s+(?:like|live|need|eat|have|are|can|do|don't|want|sleep|get|make|play|use|take|fly|run|come|go|work|look|help|grow)\b/i)?.groups.it;
  if (plural && !/^(?:this|his|its|was|is|has)$/i.test(plural)) return plural;
  const before = nlp(text).match('^(#Determiner|#Possessive)? [<it>#Adjective? #Noun+] (#Adverb|#Auxiliary|#Modal|#Negative|#Copula|#Verb)').groups('it')?.text() ?? '';
  return /^(?:it|they|he|she|we|you|i|this|that|these|those|people|one|ones|both|there|example)$/i.test(before) ? '' : tidy(before);
}
const same = (nlp, c, d) => { const [a, b] = [c, d].map((text) => text.replace(/^(?:the|a|an)\s+/i, '')); if (a.trim().toLowerCase().split(' ')[0] !== b.trim().toLowerCase().split(' ')[0] && a.trim().split(' ').length > 1 && b.trim().split(' ').length > 1) return false; const key = (text) => (nlp(text).nouns().toSingular().text() || text).toLowerCase().replace(/^(?:the|a|an)\s+/, '').trim(); const [x, y] = [key(a), key(b)]; return Boolean(x && y) && (x === y || x.split(' ').at(-1) === y || y.split(' ').at(-1) === x); };
const hasWord = (nlp, text, name) => { const last = (nlp(name).nouns().toSingular().text() || name).toLowerCase().split(' ').at(-1); return last.length > 1 && new RegExp(`\\b${last.replace(/[^a-z'-]/g, '').replace(/y$/, '(?:y|ie)')}(?:s|es)?\\b`, 'i').test(text); };

/** The two things in "the difference between X and Y", "compare X and Y" or "X is like Y". */
export function readPair(text) {
  const clean = tidy(text);
  const match = clean.match(/\b(?:differences?\s+between|compar(?:e|ing)|contrast(?:ing)?|similarit(?:y|ies)\s+between)\s+(?<a>.+?)\s+(?:and|with|to|versus|vs\.?)\s+(?<b>[^,.]+)$/i) ?? clean.match(/^(?<a>[\w'’ -]{2,40}?)\s+(?:versus|vs\.?)\s+(?<b>[\w'’ -]{2,40})$/i);
  if (!match || count(match.groups.a) > 5 || count(match.groups.b) > 5) return null;
  return [match.groups.a, match.groups.b].map((side) => capital(tidy(side).replace(/^(?:the|a|an)\s+/i, '')));
}

function likeness(sentence) {
  const match = tidy(sentence.replace(OPENERS, '')).match(/^(?:(?:you can |we can )?think of\s+)?(?<a>[\w'’ -]{2,40}?)\s+(?:(?:is|are)\s+(?:a (?:bit|little|lot)\s+|just\s+|kind of\s+|really\s+)*like|(?:is|are)\s+similar\s+to|(?:works?|acts?|looks?|behaves?)\s+(?:just\s+|a (?:bit|lot)\s+)?like|as (?:if it (?:is|was|were)\s+)?)\s+(?<b>[\w'’ -]{2,60})$/i);
  if (!match || /^(?:it|that|this|they|what|who|there|he|she|i|we|you)$/i.test(match.groups.a)) return null;
  return [match.groups.a, match.groups.b].map((side) => capital(tidy(side).replace(/^(?:the|a|an)\s+/i, '')));
}

/** "Dogs, on the other hand, need..." is "On the other hand, dogs need...". */
const untwist = (sentence) => sentence.replace(/^(?:(?:and|but|so)\s+)?(?<who>[^,]{2,40}),\s+(?<turn>on the other hand|however|in contrast|by contrast),\s*/i, '$<turn>, $<who> ');
/** "Electricity is like water. The wire is the pipe." shows which part stands for which. */
function analogy(sentences) {
  const pairs = [];
  for (const sentence of sentences.flatMap((whole) => (/\blike\b.*\blike\b/i.test(whole) ? whole.split(/\s*,?\s+(?:and|while)\s+(?=the\b|an?\b|\w+s\b)/i) : [whole]))) {
    const like = likeness(sentence);
    const is = pairs.length ? tidy(sentence.replace(OPENERS, '')).match(/^(?:the|a|an)\s+(?<a>[\w'’ -]{2,30}?)\s+(?:is|are)\s+(?<b>(?:the|a|an)\s+[\w'’ -]{2,40})$/i)?.groups : null;
    if (like) pairs.push(like.map((side) => shorten(side, 6)));
    else if (is) pairs.push([is.a, is.b].map((side) => capital(side.replace(/^(?:the|a|an)\s+/i, ''))));
  }
  return pairs.length ? { sides: pairs[0], items: pairs.slice(1).flatMap(([a, b], row) => [{ text: a, side: 0, row }, { text: b, side: 1, row }]), score: pairs.length > 1 ? 5 + pairs.length : 0 } : { items: [], score: 0 };
}

const split = (sentences) => sentences.flatMap((sentence) => sentence.split(/(?<=[.!?])\s+/)).map(tidy).map(untwist).filter((sentence) => sentence && !EMPTY.test(sentence));

/** Cuts "the eggs hatch, and then the tadpoles grow, and finally they leave" into its steps. */
const inOrder = (sentence) => sentence.split(/\s*,?\s+(?=(?:and\s+then|then|after\s+that|and\s+after\s+that|and\s+finally|finally|and\s+next|next)\s*,?\s+\w)/i);

function steps(sentences, sure) {
  const found = [];
  let marked = 0;
  for (const whole of sentences.flatMap(inOrder)) {
    // "It becomes a frog, and it all starts again" is still a step.
    const part = found.length ? tidy(whole.split(/\s*,?\s+and\s+/i).filter((piece) => !AGAIN.test(piece)).join(' and ')).replace(/\s+and(?:\s+then)?$|^and$/i, '') : whole;
    if (!part) continue;
    const said = part.replace(OPENERS, '').replace(/^(?:when|to|if|for)\s[^,]+,\s*(?=(?:first|the first|then|you)\b)/i, '');
    const isMarked = ORDER.test(part) || ORDER.test(said);
    marked += isMarked;
    const text = shorten(said.replace(ORDER, '').replace(/^(?:and|then)\s+/i, '').replace(ORDER, ''));
    if (!text) continue;
    // "The sun heats the sea and the water turns into vapor" is too long for one line, so its second half goes below.
    const halves = count(said.replace(ORDER, '')) > 9 ? said.replace(ORDER, '').match(/^(?<a>.+?)\s*,?\s+and\s+(?<b>(?:the|it|they|he|she|a|an|you|we)\s+.+)$/i)?.groups : null;
    const more = halves && shorten(halves.a) === text ? shorten(halves.b) : '';
    if (!isMarked && !found.length && /\b(?:there (?:are|is)|steps?|stages?|let me|imagine|going to|want to|example)\b/i.test(part)) continue; // "There are three stages" comes before the first step
    if (!isMarked && found.length && !/\b(?:and|now)\b/i.test(part.split(' ')[0]) && count(part) < 4 && !(sure && /^(?!(?:you|i|we|got|good|very|pretty|so|really|too|all|look|listen|watch|see|wait|no|not|yes|right|okay|nice|great|cool|wow|that['’]?s|do|does|can|is|are|what|who|why|how|any)\b)[\p{L}'’]+\s[\p{L}'’ ]{2,}[.!]?$/iu.test(part))) continue; // "Clouds form" is a step of a cycle, "You see?" isn't
    // A sentence without "then" or "next" says more about the step before it.
    if (!isMarked && marked > 1 && found.length) { const last = found.at(-1); if (!last.more) last.more = text; else found.push({ text }); continue; }
    found.push({ text, ...(more && { more }) });
  }
  return { items: found, score: marked >= 2 ? marked * 2 : 0 };
}

function timeline(sentences, sure) {
  const items = [];
  for (const sentence of sentences) for (const part of sentence.split(/\s*,?\s+and\s+(?=(?:then\s+)?in\s+\d{3,4}\b)/i)) {
    const said = part.replace(OPENERS, '').replace(/^(?:and|then)\s+/i, '');
    const match = said.match(WHEN), last = !match && said.match(WHEN_LAST);
    const when = (match ?? last)?.groups.when;
    const text = shorten(match ? said.slice(match[0].length) : last ? said.slice(0, last.index) : said);
    if (when && text) items.push({ text, when: capital(tidy(when)) });
    else if (text && sure && !items.at(-1)?.when) items.push({ text }); // it is to be a timeline, and this box is on the screen already
    else if (text && items.length && !items.at(-1).more) items.at(-1).more = text;
  }
  const dated = items.filter(({ when }) => when);
  return { items: sure && dated.length ? items : dated, score: dated.length >= 2 ? dated.length * 2.5 : 0 };
}

function comparison(nlp, sentences, topic) {
  let sides = readPair(topic ?? '') ?? sentences.map(readPair).find(Boolean) ?? null;
  let score = sides ? 5 : 0;
  const parts = sentences.flatMap((sentence) => { const pieces = sentence.split(CONTRAST); return pieces.map((text, i) => ({ text, against: i > 0 || CONTRAST_START.test(sentence.replace(/^(?:so|and)\s+/i, '')) })); });
  if (!sides) {
    // "Cats are independent, but dogs need attention": the two things before and after the contrast.
    for (const [i, { text, against }] of parts.entries()) {
      if (!against || !i) continue;
      const now = subjectOf(nlp, text);
      const before = parts.slice(0, i).map((part) => subjectOf(nlp, part.text)).filter((name) => name && !same(nlp, name, now));
      if (now && before.length) { sides = [capital(before.at(-1)), capital(now)]; score = 3; break; }
    }
  }
  if (!sides && sentences.some((sentence) => BOTH.test(sentence))) {
    // "City life is fast. Country life is slow. Both have good schools."
    const names = sentences.filter((sentence) => !BOTH.test(sentence)).map((sentence) => subjectOf(nlp, sentence)).filter(Boolean);
    const other = names.find((name) => !same(nlp, name, names[0]));
    if (other) { sides = [capital(names[0]), capital(other)]; score = 3; }
  }
  if (!sides) return { items: [], score: 0 };
  const items = [];
  let side = 0;
  // "City life" and "country life" are told apart by their first words, "red apples" and "pears" by their last.
  const last = sides.map((name) => name.toLowerCase().split(' ').at(-1));
  const marks = last[0] === last[1] ? sides.map((name) => name.split(' ')[0]) : sides;
  for (const { text } of parts) {
    if (readPair(text) || (count(text) <= 7 && marks.every((name) => hasWord(nlp, text, name)) && !nlp(text).verbs().found)) continue;
    const both = BOTH.test(text) || (marks.every((name) => hasWord(nlp, text, name)) && /\bboth\b/i.test(text));
    const named = marks.findIndex((name) => hasWord(nlp, subjectOf(nlp, text) || text.split(' ').slice(0, 5).join(' '), name));
    if (named >= 0) side = named;
    let words = text.replace(OPENERS, '').replace(CONTRAST_START, '');
    if (both) words = words.replace(/^.*?\bboth(?: of them)?\b\s*/i, '').replace(new RegExp(`^${sides.map((name) => name.replace(/[^\w\s]/g, '')).join('\\s+and\\s+')}\\s+`, 'i'), '');
    else words = words.replace(new RegExp(`^(?:(?:the|a|an)\\s+)?(?:\\w+\\s+)?${sides[side].replace(/[^\w\s]/g, '').split(' ').at(-1).replace(/s$/i, '')}(?:s|es)?\\s+(?=\\w)`, 'i'), '');
    const short = shorten(words, 7, { alone: true }).replace(/^(?:Are|Is|Was|Were)\s+(?=\w)/, '');
    if (short) items.push({ text: capital(short), side: both ? 2 : side });
    if (named >= 0 || both) score += 0.7;
  }
  return { items, sides, score: items.some((item) => item.side === 0) && items.some((item) => item.side === 1) ? score : 0 };
}

function causes(sentences) {
  const chain = []; // {text, after: index of its cause}
  let score = 0;
  const add = (text, cause) => {
    const short = shorten(text.replace(ORDER, ''));
    if (!short) return cause ?? null;
    const known = chain.findIndex((item) => alike(item.text, short));
    if (known >= 0) { if (cause != null && cause !== known && chain[known].after == null && !leadsTo(chain, cause, known)) chain[known].after = cause; return known; }
    chain.push({ text: short, after: cause ?? null });
    return chain.length - 1;
  };
  let last = null;
  for (const sentence of sentences) {
    const said = sentence.replace(OPENERS, '');
    if (/^\W*(?:(?:okay|so|now|and)[\s,]+)*(?:however|on the other hand|in contrast|instead)\b/i.test(sentence)) last = null; // what follows is another story
    const condition = said.match(IF) ?? said.match(BECAUSE);
    if (condition) { score += 1.6; const from = add(condition.groups.cause, null); last = add(condition.groups.effect, from); continue; }
    const starts = CAUSE_START.test(said) || /^(?:so|therefore|that'?s why)\b/i.test(sentence.replace(/^(?:and|okay|ok)[\s,]+/i, ''));
    const body = said.replace(CAUSE_START, '');
    const join = JOINS.find(({ pattern }) => pattern.test(body));
    if (join) {
      score += 2;
      const [a, ...rest] = body.split(join.pattern);
      const b = rest.join(' ');
      if (join.turn) { const cause = add(b, starts ? last : null); last = add(a, cause); } else { const from = add(a, starts ? last : null); last = add(b, from); }
    } else if (starts && last !== null) { score += 1.6; last = add(body, last); } else if (chain.length === 0 || starts) last = add(body, null);
    else { const at = add(body, null); if (at !== null) last = at; }
  }
  const linked = chain.filter(({ after }) => after != null).length;
  // "Imagine there is no rain. If it doesn't rain..." says the first cause twice.
  const isLoose = (i) => chain[i].after == null && !chain.some(({ after }) => after === i);
  for (let i = chain.length - 1; i >= 0; i -= 1) {
    if (!isLoose(i) || !keys(chain[i].text).length || !chain.some((other, j) => j !== i && !isLoose(j) && keys(chain[i].text).every((key) => keys(other.text).includes(key) || /^no/.test(key)))) continue;
    chain.splice(i, 1);
    for (const item of chain) if (item.after > i) item.after -= 1;
  }
  return { items: chain, score: linked ? score : 0 };
}
const keys = (text) => text.toLowerCase().split(/[^a-z']+/).filter((word) => (word.length > 2 || /^(?:up|no)$/.test(word)) && !/^(?:the|and|are|was|were|has|have|get|gets|not|will|can|very|more|too)$/.test(word)).map((word) => word.replace(/(?:ies|es|s|ed|ing)$/, ''));
const alike = (a, b) => { const [x, y] = [keys(a), keys(b)]; const shared = x.filter((word) => y.includes(word)).length; const differ = OPPOSITE.some((pair) => pair.some((one) => x.includes(one) !== y.includes(one))); return !differ && shared >= 2 && shared >= Math.min(x.length, y.length) * 0.75; };
const OPPOSITE = [['up', 'down'], ['mor', 'more', 'less', 'fewer'], ['high', 'low', 'higher', 'lower'], ['hot', 'cold'], ['no', 'not'], ['big', 'small'], ['ris', 'fall'], ['increas', 'decreas'], ['good', 'bad']];
const leadsTo = (chain, from, to) => { for (let at = from, i = 0; at != null && i < 50; at = chain[at].after, i += 1) if (at === to) return true; return false; };

function web(nlp, sentences, topic) {
  const items = [];
  const heads = new Set();
  for (const sentence of sentences) {
    // "Plants need water, sunlight and soil" is three ideas.
    const list = sentence.replace(OPENERS, '').match(/^(?<head>.*?\b(?:needs?|have|has|includes?|are|is|eats?|likes?|uses?|with|like|such as|see|find|buy|bring)\b)\s+(?<list>(?:[\w'’-]+(?:\s+[\w'’-]+){0,2},\s*)+(?:[\w'’-]+(?:\s+[\w'’-]+){0,2}?\s+(?:and|or)\s+|and\s+|or\s+)?[\w'’-]+(?:\s+[\w'’-]+){0,2}|[\w'’-]+(?:\s+[\w'’-]+)?\s+and\s+[\w'’-]+(?:\s+[\w'’-]+)?)$/i);
    if (list) {
      const names = list.groups.list.split(/\s*,\s*(?:and\s+|or\s+)?|\s+and\s+/i).map((name) => capital(tidy(name).replace(/^(?:the|a|an|some|lots of|and|or)\s+/i, ''))).filter((name) => name && !EMPTY.test(name));
      const head = shorten(list.groups.head.replace(/\b(?:are|is|like|such as|includes?)$/i, ''), 5, { alone: true });
      const about = topic && head && hasWord(nlp, head, topic) ? head.replace(new RegExp(`^(?:\\w+\\s+)?${topic.split(' ').at(-1).replace(/s$/i, '')}\\w*\\s*`, 'i'), '') : head;
      const verb = head.toLowerCase().split(' ').at(-1);
      const told = topic?.toLowerCase().includes(verb.replace(/s$/, ''));
      heads.add(verb);
      if (about && count(about) <= 5 && !told) { const parent = items.length; items.push({ text: capital(about) }); items.push(...names.map((text) => ({ text, under: parent }))); } else items.push(...names.map((text) => ({ text })));
      continue;
    }
    const subject = subjectOf(nlp, sentence);
    // "The setting is where it happens" says more about "setting".
    const known = subject && items.find((item) => !item.more && count(item.text) <= 3 && same(nlp, item.text, subject));
    if (known) { known.more = shorten(sentence.replace(OPENERS, '').replace(new RegExp(`^(?:the\\s+|a\\s+|an\\s+)?${subject.replace(/[^\w\s-]/g, '')}\\s+(?:(?:is|are)\\s+)?`, 'i'), ''), 8); continue; }
    const text = shorten(topic && subject && same(nlp, subject, topic) ? sentence.replace(OPENERS, '').replace(new RegExp(`^(?:the\\s+|a\\s+|an\\s+)?${subject.replace(/[^\w\s-]/g, '')}\\s+`, 'i'), '') : sentence, 7, { alone: true }).replace(/^(?:Are|Is|Was|Were)\s+(?=\w+)/, '').replace(/^(\w+)\s+(?=\w)/, (lead, verb) => (heads.has(verb.toLowerCase()) ? '' : lead));
    if (text) items.push({ text: capital(text) });
  }
  return { items, score: 1 };
}

/** What the talk is mostly about, when nobody has said. */
function guessTopic(nlp, sentences) {
  const seen = new Map();
  sentences.forEach((sentence, i) => { for (const noun of nlp(sentence).nouns().out('array')) { const name = noun.toLowerCase().replace(/^(?:the|a|an|this|that|these|some|every|each|its|their|your|our|my)\s+/, '').replace(/[.,!?]/g, ''); if (/^[a-z][a-z' -]{2,24}$/.test(name) && count(name) <= 3 && !/^(?:it|they|we|you|he|she|there|example|thing|things|people|something|way|lot|first|step|time|today|everyone)$/.test(name)) { const key = (nlp(name).nouns().toSingular().text() || name).toLowerCase(); const old = seen.get(key) ?? { name, n: 0 }; old.n += 1 + (i === 0 ? 0.6 : 0); seen.set(key, old); } } });
  const best = [...seen.values()].sort((a, b) => b.n - a.n)[0];
  return best && best.n >= 2 ? capital(best.name) : '';
}

/** "how a volcano erupts" */
export const titleFrom = (topic) => capital(tidy(topic.replace(/^(?:(?:to\s+)?(?:you|us|everyone)\s+)?(?:about|what|the\s+meaning\s+of)\s+(?=\S)/i, (lead) => (/what/i.test(lead) ? 'What ' : ''))));

/**
 * @param nlp The compromise grammar library.
 * @param {string[]} said What the teacher has said so far.
 * @param {{topic?: string, kind?: string}} [options] `kind` is set when the teacher asked for one.
 * @returns {{kind: string, title: string, items: {text, more?, when?, side?, after?, under?}[], sides?: string[]}}
 */
export function explain(nlp, said, { topic, kind } = {}) {
  const sentences = split(said);
  const made = {
    steps: steps(sentences, kind === 'cycle' || kind === 'steps'), timeline: timeline(sentences, kind === 'timeline'), compare: comparison(nlp, sentences, topic), cause: causes(sentences),
    map: web(nlp, sentences, topic ?? (guessTopic(nlp, sentences) || undefined)),
  };
  const repeats = sentences.some((sentence) => AGAIN.test(sentence)) || /\bcycle\b/i.test(topic ?? '');
  const like = analogy(sentences);
  if (like.score > made.compare.score) made.compare = { ...like, like: true };
  let best = kind && kind !== 'cycle' ? kind : null;
  if (!best) best = Object.keys(made).reduce((a, b) => (made[b].score > made[a].score ? b : a));
  if (kind === 'cycle' || (!kind && best === 'steps' && repeats)) best = 'cycle';
  let result = made[best === 'cycle' ? 'steps' : best];
  if (kind && !result.items.length) result = kind === 'timeline' || kind === 'steps' || kind === 'cycle' ? { items: sentences.map((sentence) => ({ text: shorten(sentence.replace(ORDER, '')) })).filter(({ text }) => text) } : made.map;
  const small = (side) => side.charAt(0).toLowerCase() + side.slice(1);
  const title = best === 'compare' && result.sides && (!topic || readPair(topic)) ? `${result.sides[0]} ${result.like ? 'is like' : 'and'} ${small(result.sides[1])}` : topic ? titleFrom(topic) : guessTopic(nlp, sentences);
  const items = best === 'map' ? result.items.filter(({ text }) => text.toLowerCase() !== title.toLowerCase()) : result.items;
  return { kind: best, title, items, ...(best === 'compare' && { sides: result.sides ?? ['', ''], ...(result.like && { like: true }) }) };
}
