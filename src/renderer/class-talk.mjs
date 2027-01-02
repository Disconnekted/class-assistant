// A teacher talks to a class, not to a computer: "Alright everyone, let's go ahead and draw a mind map about frogs together."
// What is said around an instruction is taken off, and other ways to say the same thing become the one that the rest of the app knows.
// This only happens to words that nothing else understands as they are.

import { isManaging, isPlan } from './talk.mjs';
import { NUMBER, ORDINAL } from './numbers.mjs';

const CALLED = '(?:every(?:one|body)|class|you\\s+guys|guys|folks|friends|kids|children|students|team|boys\\s+and\\s+girls|ladies\\s+and\\s+gentlemen|you\\s+all|all\\s+of\\s+you)';
// Said before an instruction, and nothing to do by itself.
const FILLED = `(?:oops|whoops|sorry|wait(?:\\s+a\\s+(?:second|minute|moment))?|hang\\s+on|hold\\s+on|okay|ok|alright|all\\s+right|right|so|and|but|now|well|then|um+|uh+|oh|hmm+|yes|yeah|yep|good|great|perfect|nice|excellent|wonderful|awesome|cool|exactly|correct|please|maybe|actually|basically|again|also|today|here|hey|hi|hello|listen|look|ready|thanks|thank\\s+you|(?:very\\s+)?good\\s+(?:job|work|answer|idea|morning|afternoon)|(?:very|really)\\s+(?:good|nice)|(?:great|nice|amazing)\\s+(?:job|work|answer|idea)|well\\s+done|good\\s+for\\s+you|that['’]?s\\s+(?:right|correct|good|great)|${CALLED}|let['’]?s\\s+see(?=\\s*[,.…!])|you\\s+know(?:\\s+what)?|i\\s+(?:think|guess|know|mean)|how\\s+about\\s+this|here\\s+we\\s+go|moving\\s+on|first(?:ly|\\s+of\\s+all)?|to\\s+(?:start|begin)(?:\\s+with)?|next(?:\\s+up)?|finally|lastly|last(?:\\s+of\\s+all)?|after\\s+that|for\\s+now|this\\s+time|at\\s+this\\s+point|real\\s+quick|(?:really\\s+)?quickly|together|as\\s+a\\s+class|before\\s+(?:we|i)\\s+(?:start|begin|read|go\\s+on|move\\s+on|continue|finish|do\\s+(?:that|this))(?:\\s+(?:reading|the\\s+(?:passage|text|reading|lesson)|it))?)`;
const LITTLE = '(?:(?:just|all|also|now|first|please|quickly|maybe|try\\s+(?:to|and)|(?:really\\s+)?quickly|really|actually|together|go\\s+ahead\\s+and|go\\s+on\\s+and|start\\s+(?:off\\s+)?by|begin\\s+by|take\\s+(?:a|some)\\s+(?:minute|moment|second|time)\\s+(?:to|and)|have\\s+a\\s+(?:go|try)\\s+at|see\\s+if\\s+we\\s+can|help\\s+me(?:\\s+to)?|get\\s+to|practi[cs]e|work\\s+on|move\\s+on\\s+(?:and|to)(?=\\s+\\w+ing\\b))\\s+)*';
/** An invitation: what comes next is done by all, or by the teacher. */
const INVITES = `(?:i(?:\\s+want|\\s+need|\\s+would\\s+like|['’]?d\\s+(?:like|love))\\s+(?:us|for\\s+us)(?:\\s+all)?\\s+to|let['’]?s|let\\s+us|let\\s+me|lets|go\\s+(?:ahead|on)\\s+and|(?:why|how)\\s+(?:don['’]?t|about)\\s+(?:we|i|you)|shall\\s+we|should\\s+we|(?:can|could|may|might)\\s+(?:we|i)|i\\s+(?:wonder|was\\s+wondering)\\s+if\\s+we\\s+(?:can|could)|(?:we|i)(?:['’]?(?:re|m)|\\s+(?:are|am))?\\s*(?:going\\s+to|gonna|about\\s+to)|(?:we|i)(?:['’]?ll|\\s+(?:will|can|could|should|must|might|need\\s+to|have\\s+to|want\\s+to|ought\\s+to|get\\s+to|would\\s+like\\s+to))|(?:we|i)['’]?(?:ve\\s+got\\s+to|d\\s+(?:like|love|better)(?:\\s+to)?)|(?:now\\s+)?(?:it['’]?s|it\\s+is|is\\s+it|this\\s+is)\\s+(?:now\\s+)?(?:time|a\\s+good\\s+time)\\s+for(?=\\s+(?:an?|our|the|some)\\b)|time\\s+for(?=\\s+(?:an?|our|the|some)\\b)|(?:now\\s+)?(?:it['’]?s|it\\s+is|is\\s+it|this\\s+is)\\s+(?:now\\s+)?(?:time|a\\s+good\\s+time)\\s+(?:(?:for\\s+(?:us|me|everyone|you))\\s+)?to|time\\s+(?:(?:for\\s+us|for\\s+me)\\s+)?to|(?:what|the\\s+(?:first|next|last)\\s+thing(?:\\s+that)?)\\s+(?:we|i)(?:['’]?(?:re|m|ll)|\\s+(?:are|am|will))?\\s*(?:going\\s+to|gonna|want\\s+to|need\\s+to|have\\s+to|['’]?d\\s+like\\s+to)?\\s*do(?:\\s+(?:next|now|first|today))?\\s+is(?:\\s+to)?|(?:the\\s+)?(?:first|next|last)\\s+(?:thing|step|job)\\s+is(?:\\s+to)?|how\\s+about|what\\s+about|what\\s+if\\s+we)`;
/** The same to the students. What they should do themselves (read, write, answer) is left to them. */
const ASKS = `(?:(?:can|could|would|will)\\s+(?:you|some(?:one|body)|any(?:one|body)|${CALLED})(?:\\s+(?:all|guys))?|i(?:['’]?d\\s+like|\\s+(?:want|need|would\\s+like))\\s+(?:you|${CALLED})(?:\\s+(?:all|guys))?\\s+to|(?:what|the\\s+(?:first|next)\\s+thing)\\s+i(?:['’]?d\\s+like|\\s+(?:want|need|would\\s+like))\\s+(?:you|${CALLED})(?:\\s+(?:all|guys))?\\s+to\\s+do(?:\\s+(?:next|now|first))?\\s+is(?:\\s+to)?|you(?:\\s+(?:all|guys))?(?:['’]?re\\s+going\\s+to|\\s+(?:are\\s+going\\s+to|can|could|should|need\\s+to|have\\s+to|may|must|might\\s+want\\s+to)))`; // "Remember to mark the characters" is a task for them
const lead = (body) => new RegExp(`^\\W*(?:${body})(?:[\\s,.!:;…-]+|$)`, 'i');
const FILL = lead(FILLED), INVITE = lead(INVITES), ASK = lead(ASKS), SMALL = new RegExp(`^${LITTLE}`, 'i');
const TO_CLASS = new RegExp(`\\b(?:you|some(?:one|body)|any(?:one|body)|${CALLED})\\b`, 'i');

// Said after it. "Show pages 2 and 3 together" and the words of a note stay whole.
const TAIL = new RegExp(`(?:[\\s,.]+(?:(?:all\\s+)?together|with\\s+me|as\\s+a\\s+(?:class|group|team)|shall\\s+we|okay|ok|alright|all\\s+right|right|yeah|yes|please|now|right\\s+now|first|next|today|for\\s+(?:me|us|you|now|everyone|everybody|the\\s+class)|if\\s+(?:you\\s+can|we\\s+can|that['’]?s\\s+okay)|(?:real|really)\\s+quick(?:ly)?|quickly|(?:one\\s+)?more\\s+time|to\\s+(?:start|begin|finish)(?:\\s+with)?|on\\s+the\\s+(?:screen|board|tv)|up\\s+(?:here|there)|here|then|too|before\\s+(?:we|i)\\s+(?:start|begin|read|go\\s+on|move\\s+on|continue|finish)(?:\\s+(?:reading|the\\s+(?:passage|text|reading|lesson)|it))?|so\\s+(?:(?:that\\s+)?(?:everyone|everybody|we(?:\\s+all)?|you(?:\\s+all)?)\\s+can\\s+see(?:\\s+it)?)|${CALLED}))+[\\s.!?…]*$`, 'i');
const AFTER_COMMA = new RegExp(`[,.]${TAIL.source}`, 'i');
const HANGING = /(?:^|\s)(?:for|of|to|like|about|the|an?|our|my|your|their|this|that|these|those|some|word|words|and|or|in|on|with|from|is|are|called|means?|\p{L}+ing)[\s,]*$/iu;
const GROUP = /\b(?:class|friends|kids|children|students|team|group|gentlemen|girls)\b|^\s+right\b/i;
const SOFT = /\b(?:together|first|next|then|today|now|here|there|too|quickly)\b/i;
const ABOUT_DOING = /\b(?:about|how|why|topic|add|sentence|where|when)\b.*\b(?:\p{L}+ing|\p{L}+ed|works?|lives?|plays?|stay|come|stick|grow|help|eat|we|they|people|should|can|is|are|was|were|do|does|look)\b/iu;
const KEEP_TAIL = /\bpages\b|\b(?:note|comment|says?|saying)\b|["“”]|\b(?:highlight|underlin|circl|cross|strike)/i;
/** "Draw a mind map about frogs together, okay?" → "Draw a mind map about frogs" */
export function withoutTail(text) {
  if (KEEP_TAIL.test(text)) return text;
  for (let from = 0; from < 2; from += 1) { // first all of it, then only what stands after a comma
    const rest = text.replace(from ? AFTER_COMMA : TAIL, ''), off = text.slice(rest.length);
    if (!rest || rest === text) continue;
    // "A soccer team", "how ants work together", "how people lived then", "another word for friends": these words say something.
    if (HANGING.test(rest) || (!/^\s*[,.]/.test(off) && (GROUP.test(off) || (ABOUT_DOING.test(rest) && SOFT.test(off))))) continue;
    return from ? withoutTail(rest) : rest;
  }
  return text;
}

const DOING = { drawing: 'draw', making: 'make', starting: 'start', doing: 'do', highlighting: 'highlight', underlining: 'underline', circling: 'circle', marking: 'mark', numbering: 'number', looking: 'look', going: 'go', moving: 'move', turning: 'turn', opening: 'open', closing: 'close', checking: 'check', reviewing: 'review', asking: 'ask', picking: 'pick', choosing: 'choose', showing: 'show', hiding: 'hide', covering: 'cover', writing: 'write', adding: 'add', putting: 'put', comparing: 'compare', finding: 'find', breaking: 'break', focusing: 'focus', zooming: 'zoom', setting: 'set', giving: 'give', warming: 'warm', crossing: 'cross', deleting: 'delete', erasing: 'erase', removing: 'remove', taking: 'take', creating: 'create', building: 'build', continuing: 'continue', changing: 'change', getting: 'get', splitting: 'split', dividing: 'divide', quizzing: 'quiz', testing: 'test', listening: 'listen', hearing: 'hear', preparing: 'prepare', explaining: 'explain', summarizing: 'summarize', summarising: 'summarise', trying: 'try', using: 'use' };
const MADE = { made: 'make', drew: 'draw', did: 'do', started: 'start', looked: 'look', went: 'go', compared: 'compare', underlined: 'underline', highlighted: 'highlight' }; // "What if we made a mind map?"
const toOrder = (text) => text.replace(/^([a-z]+ing)\b/i, (word) => DOING[word.toLowerCase()] ?? word).replace(/^(?:made|drew|did|started|looked|went|compared|underlined|highlighted)\b/i, (word) => MADE[word.toLowerCase()]);

// ---------- Other words for the same thing ----------

const THE = '(?:the|this|that|our|these|those)', A = '(?:an?|another|the|our|some)', QUICK = '(?:(?:quick|little|short|nice|big|simple|fun|new|good)\\s+)*';
const LOOK = `(?:(?:take|have)\\s+(?:an?\\s+)?(?:(?:quick|closer|good|careful|little|another|proper)\\s+)*look\\s+(?:at|over)|look\\s+(?:(?:more\\s+)?closely|carefully|over|again)\\s+at|look\\s+at|check\\s+out)`;
const ATTEND = `(?:(?:take|have)\\s+a\\s+(?:much\\s+)?(?:closer|careful|good)\\s+look\\s+at|look\\s+(?:more\\s+)?(?:closely|carefully)\\s+at|look\\s+closer\\s+at|(?:turn|draw|bring|move|direct|shift)\\s+(?:your|our|everyone['’]?s)\\s+(?:attention|eyes|focus)\\s+(?:over\\s+)?to|pay\\s+(?:close\\s+)?attention\\s+to|zoom\\s+in\\s+on|concentrate\\s+on|keep\\s+(?:your|our)\\s+eyes\\s+on|(?:put|keep)\\s+(?:the\\s+|our\\s+|your\\s+)?focus\\s+on)`;
const PARAGRAPH = `(?:(?:the\\s+)?(?:${ORDINAL}|next)\\s+(?:body\\s+)?paragraph|(?:the\\s+|this\\s+)?(?:body\\s+)?paragraph(?:\\s+(?:number\\s+)?${NUMBER})?|(?:the\\s+)?(?:introduction|conclusion|title|topic\\s+sentence))`;
const MAP = '(?:mind\\s*-?\\s*map|word\\s+web|concept\\s+map|idea\\s+web|web|brainstorm)';
const KINDS = `(?:${MAP}|time\\s*-?\\s*line|flow\\s*-?\\s*chart|(?:life\\s+)?cycle(?:\\s+diagram)?|venn\\s+diagram|comparison|cause\\s+and\\s+effect(?:\\s+(?:chart|diagram))?|diagram|chart)`;
const ABOUT = '(?:about|on|of|for|around|showing|to\\s+(?:show|explain)|with(?:\\s+the\\s+topic(?:\\s+of)?)?)';
const WORDS = `(?:(?:key|new|vocabulary|vocab)\\s+)?(?:words?|vocabulary|vocab)`;
const LAST = "(?:last\\s+(?:week|lesson|class|time)|yesterday|(?:the\\s+)?(?:previous|last)\\s+(?:lesson|class)|before)";
const ONE_WORD = "(?:the\\s+word\\s+)?[\"“‘']?(?<w>[\\p{L}'’-]+(?:\\s+(?!(?:in|on|from|mean|means)\\b)[\\p{L}'’-]+)?)[\"”’']?";
const AT = '(?<at>\\s+(?:in|from|on)\\s+(?:the\\s+)?(?:\\w+\\s+)?(?:paragraph|sentence|line|page)\\b.*)?';
const all = (body) => new RegExp(`^(?:${body})[\\s.!?…]*$`, 'iu');
const UNSEEN = /\b(?:good|bad|great|best|better|perfect|strong|weak|correct|right|wrong|answers?|essays?|sentences?|paragraphs?|texts?|stor(?:y|ies)|introduction|conclusion|topics?|titles?|words?|letters?|summary|examples?|notes?|ideas?|yours|mine|ours|every(?:one|body|thing)|life|love|fear|\p{L}+(?:ness|tion|ment|ship|ity|dom))\b/iu; // "What does a good answer look like?"
const SAME = [
  // Pages and places
  [all(`(?:${LOOK}|see|head\\s+(?:over\\s+|on\\s+)?to|get\\s+to|flip\\s+(?:over\\s+)?to|continue\\s+(?:on|to|with)|carry\\s+on\\s+(?:with|on)|start\\s+(?:on|from|with|at)|work\\s+on|be\\s+on|do|begin\\s+(?:on|with|at)|(?:go|move|jump|skip|come)\\s+(?:back\\s+|over\\s+|on\\s+|ahead\\s+)?(?:on)?to)\\s+(?:the\\s+)?page\\s+(?:number\\s+)?(?<n>${NUMBER})(?:\\s+of\\s+(?:the|our|your)\\s+book)?`), ({ n }) => `Go to page ${n}`],
  [all(`(?:(?:go|move|turn|flip|head|continue|carry|skip|keep\\s+going|look)\\s+(?:(?:over|on|ahead)\\s+)*(?:on)?(?:to|at|with)|on\\s*to|${LOOK}|see)\\s+(?:the\\s+)?(?<way>next|previous|last)\\s+page|(?:go|flip|turn)\\s+(?:over\\s+)?(?:to\\s+)?the\\s+page(?<over>)|turn\\s+the\\s+page(?:\\s+over)?`), ({ way }) => (way && !/next/i.test(way) ? 'Previous page' : 'Next page')],
  [all(`(?:go|flip|turn|come|head)\\s+back\\s+(?:a|one)\\s+page`), () => 'Previous page'],
  [all(`(?:go|come|get|head|turn)\\s+back\\s+to\\s+where\\s+we\\s+(?:were|left\\s+off|stopped)(?:\\s+before)?|pick\\s+up\\s+where\\s+we\\s+left\\s+off`), () => 'Go back'],
  [all(`(?:${LOOK}|see|put|open|have|compare)\\s+(?:both\\s+)?pages?\\s+(?<a>${NUMBER})\\s+(?:and|with|next\\s+to|beside)\\s+(?:page\\s+)?(?<b>${NUMBER})(?:\\s+(?:side\\s+by\\s+side|next\\s+to\\s+each\\s+other|(?:at\\s+)?the\\s+same\\s+time|at\\s+once|together))?`), ({ a, b }) => `Show pages ${a} and ${b} together`],
  [all(`${ATTEND}\\s+(?:just\\s+|only\\s+)?(?<p>${PARAGRAPH})`), ({ p }) => `Focus on ${p}`],
  [all(`(?:${LOOK}|see|show(?:\\s+(?:me|us|them|everyone))?|go\\s+back\\s+to)\\s+(?:the\\s+(?:whole|full|entire)\\s+(?:page|thing|text|passage)|everything)(?:\\s+again)?`), () => 'Show the whole page'],
  [all(`(?:make|get)\\s+(?:${THE}\\s+)?(?:it|this|that|page|text|words|letters)\\s+(?:a\\s+(?:bit|little)\\s+|much\\s+|even\\s+)?(?<way>bigger|larger|smaller)(?:\\s+so\\s+.*)?`), ({ way }) => (/small/i.test(way) ? 'Zoom out' : 'Zoom in')],
  [all(`zoom\\s+(?:right\\s+|a\\s+(?:bit|little)\\s+)?(?<way>in|out)(?:\\s+(?:a\\s+(?:bit|little)|there|more))*`), ({ way }) => `Zoom ${way}`],
  [all(`scroll\\s+(?:a\\s+(?:bit|little)\\s+)?(?<way>up|down)(?:\\s+(?:a\\s+(?:bit|little)|more))*`), ({ way }) => `Scroll ${way}`],
  [all(`(?:find|go\\s+(?:back\\s+)?to|get\\s+back\\s+to|see|show(?:\\s+(?:me|us))?)\\s+${THE}\\s+(?<p>passage|reading|text)`), ({ p }) => `Find the ${p}`],
  // Marks
  [all(`(?:find|look\\s+for|see|spot|see\\s+if\\s+we\\s+can\\s+find|identify|pick\\s+out|point\\s+out)\\s+(?<w>(?:all\\s+)?(?:the|any|some|every)\\s+(?:(?:transition|linking|signal|key|action)\\s+words?|topic\\s+sentences?|main\\s+ideas?|supporting\\s+details?|verbs|nouns|adjectives|adverbs|reasons|examples|evidence|thesis(?:\\s+statement)?)${'(?:\\s+(?:in|of|on|from)\\s+.{3,40}?)?'})(?:,?\\s+and\\s+(?<do>highlight|underline|circle|mark)\\s+(?:it|them|those)(?<how>\\s+in\\s+\\w+)?)`), ({ w, do: act, how = '' }) => `${/mark/i.test(act) ? 'highlight' : act} ${w.replace(/\b(?:any|some)\b/i, 'the')}${how}`, { before: true }],
  [all(`(?:undo|take\\s+back|reverse)\\s+(?:that|it|this|the\\s+last\\s+(?:one|thing|bit|step))(?:\\s+(?:last\\s+)?(?:one|bit|step|mistake))?|take\\s+(?:that|it|this)(?:\\s+(?:last\\s+)?(?:one|bit))?\\s+back|go\\s+back\\s+(?:a|one)\\s+step`), () => 'Undo', { firm: true }],
  [all(`(?:put|bring)\\s+(?:that|it|this)\\s+back(?:\\s+again)?|redo(?:\\s+(?:that|it|this))?`), () => 'Redo', { firm: true }],
  [all(`(?:get\\s+rid\\s+of|clear|clean\\s+up|wipe(?:\\s+off)?|erase|remove|delete|take\\s+off)\\s+(?:all\\s+(?:of\\s+)?)?(?:the|these|those|our|my)\\s+(?<k>highlights?|highlighting|underlines|underlining|marks|notes|circles)(?:\\s+(?:on|from)\\s+(?:the|this)\\s+page)?`), ({ k }) => `Delete all the ${k.replace(/ing$/i, 's').replace(/highlight$/i, 'highlights')}`],
  [all(`(?:put|write|add|get)\\s+(?:some\\s+|the\\s+)?(?:numbers?|line\\s+numbers)\\s+(?:on|next\\s+to|beside|by|for)\\s+(?:each|every|all\\s+(?:of\\s+)?the|the)\\s+(?<k>paragraph|line)s?|number\\s+(?:each\\s+of\\s+the|all\\s+of\\s+the|these|our)\\s+(?<k2>paragraph|line)s?`), ({ k, k2 }) => `Number the ${(k ?? k2).toLowerCase()}s`],
  [all(`(?:write|put|add|get|jot|note)\\s+(?:down\\s+)?(?:the\\s+|a\\s+)?(?:main\\s+(?:ideas?|points?)|short\\s+summary)\\s+(?:down\\s+)?(?:for|of|next\\s+to|beside|by|from)\\s+(?<p>(?:each|every|all\\s+the|all\\s+of\\s+the|the)\\s+paragraphs?|${PARAGRAPH})`), ({ p }) => `Write the main idea next to ${/^(?:all|the\s+paragraphs)/i.test(p) ? 'each paragraph' : p}`, { invited: true }],
  // Words
  [all(`(?:(?:find|think\\s+of|come\\s+up\\s+with|get|look\\s+(?:at|for)|give\\s+(?:me|us|them)|write(?:\\s+down)?|add|see|hear|what(?:['’]?s|\\s+is|\\s+are))\\s+)?(?:an?|another|some|a\\s+few|the|any)?\\s*(?:(?:good|better|other|different|similar|easier|simpler)\\s+)*(?:synonyms?|words?|way\\s+(?:to|of)\\s+(?:say|saying))\\s+(?:for|of|like|to|similar\\s+to|that\\s+means?(?:\\s+the\\s+same\\s+(?:thing\\s+)?as)?)?\\s*${ONE_WORD}${AT}`), ({ w, at = '' }, text) => (!/^(?:for|of|to|like|that|it|this)\b/i.test(w) && /synonym|another\s+word|(?:other|different|similar|better|easier|simpler)\s+(?:words?|way)|way\s+(?:to|of)/i.test(text) ? `Synonym for ${w}${at}` : ''), { before: /^(?:find|think|come|write|add|get)\b/i }],
  [all(`how\\s+else\\s+(?:can|could|do|would)\\s+(?:we|you|i)\\s+say\\s+${ONE_WORD}${AT}|what\\s+else\\s+(?:can|could)\\s+(?:we|you)\\s+say\\s+(?:for|instead\\s+of)\\s+${ONE_WORD.replace('?<w>', '?<w2>')}`), ({ w, w2, at = '' }) => `Synonym for ${w ?? w2}${at}`],
  [all(`(?:(?:find|think\\s+of|come\\s+up\\s+with|get|look\\s+(?:at|for)|give\\s+(?:me|us|them)|write(?:\\s+down)?|add|see|what(?:['’]?s|\\s+is))\\s+)?(?:an?|the|another|some)?\\s*(?:opposites?|antonyms?)\\s+(?:of|for|to)\\s+${ONE_WORD}${AT}`), ({ w, at = '' }) => `Opposite of ${w}${at}`, { before: /^(?:find|think|come|write|add|get)\b/i }],
  [all(`(?:find\\s+out|see|check|look\\s+up|learn|remember|go\\s+over|talk\\s+about|figure\\s+out|look\\s+at)\\s+(?:what\\s+${ONE_WORD}\\s+means?|${THE}\\s+meaning\\s+of\\s+${ONE_WORD.replace('?<w>', '?<w2>')})(?:\\s+(?:here|in\\s+this\\s+(?:sentence|paragraph|passage)))?`), ({ w, w2 }) => `What does ${w ?? w2} mean?`],
  [all(`(?:break|split|cut|divide)\\s+(?:${THE}\\s+(?:(?:long|big|hard|difficult|tricky)\\s+)*word\\s+(?:up\\s+|down\\s+)?|down\\s+|up\\s+)?[\\s,:]*${ONE_WORD.replace('(?:the\\s+word\\s+)?', '').replace('(?:\\s+(?!(?:in|on|from|mean|means)\\b)[\\p{L}\'’-]+)?', '')}(?:\\s+(?:up|down))?(?:\\s+in(?:to)?\\s+(?:(?:its|the|small|smaller|little)\\s+)*(?:parts?|pieces?|syllables?|chunks?))?`), ({ w }, text) => (/^(?:it|that|this|everyone|them|us|into|word|up|down|the|time)$/i.test(w) || !/\b(?:up|down|into|in\s+\w+)\b/i.test(text) ? '' : `Break up ${w}`)],
  [all(`(?:break|split)\\s+${THE}\\s+(?:(?:long|big|hard|difficult|tricky)\\s+)*word\\s+(?:up|down)[\\s,:]+${ONE_WORD}|(?:say|sound\\s+out|pronounce|practi[cs]e\\s+saying)\\s+${ONE_WORD.replace('?<w>', '?<w2>')}\\s+(?:slowly|syllable\\s+by\\s+syllable|piece\\s+by\\s+piece|in\\s+(?:parts|syllables))`), ({ w, w2 }) => (/^(?:it|that|this)$/i.test(w ?? w2) ? '' : `Break up ${w ?? w2}`)],
  [all(`(?:find|see|learn|look\\s+up)\\s+(?:some\\s+|a\\s+bit\\s+|a\\s+little\\s+)?(?:more\\s+)?(?:information|info|facts|something|more|out\\s+more)\\s+(?:about|on)\\s+(?<t>.+?)(?:\\s+online|\\s+on\\s+the\\s+internet)?`), ({ t }) => (/\b(?:you|your|him|her|them|us|me|his|their|paragraph|page|passage|chapter|lesson|characters?|author|writer|narrator|stor(?:y|ies)|boy|girl|later|next|tomorrow|this|that|it)\b/i.test(t) ? '' : `Look up ${t}`)],
  [all(`(?:${LOOK}|see|find|get|show(?:\\s+(?:me|us|them|everyone|you))?|put\\s+up|pull\\s+up|bring\\s+up|have)\\s+(?:${A}\\s+)?${QUICK}(?:pictures?|photos?|images?)\\s+of\\s+(?<t>.+?)`), ({ t }) => (/^(?:it|that|this|them|your|my)\b/i.test(t) ? '' : `Show a picture of ${t}`)],
  [all('(?:see|show\\s+(?:me|us|them|you)|find\\s+out|look\\s+at)\\s+what\\s+(?<t>.+?)\\s+(?:looks?|look)\\s+like|what\\s+(?:does|do)\\s+(?<t2>.+?)\\s+look\\s+like'), ({ t, t2 }) => (/^(?:it|that|this|these|those|they|he|she|you|we|the|your|my|his|her|our|their|\p{Lu}\p{Ll}+)(?=\s|$)/u.test(t ?? t2) || UNSEEN.test(t ?? t2) ? '' : `Show a picture of ${t ?? t2}`)],
  // Drawings. "Let's talk about how..." is an explanation, "let's talk about your homework" is not.
  [all(`(?:draw|make|create|do|have|start(?:\\s+with)?|get\\s+started\\s+(?:with|on)|go\\s+with|build|put\\s+together|work\\s+on|come\\s+up\\s+with|set\\s+up|sketch(?:\\s+out)?|design|try|use|get|open|begin|see|show)\\s+(?:${A}\\s+)?${QUICK}(?<k>${KINDS})(?:\\s+(?:together|here|as\\s+a\\s+class|on\\s+the\\s+(?:board|screen)|up))*(?:\\s+${ABOUT}\\s+(?<t>.+?))?`), ({ k, t }, text) => (/^(?:diagram|chart)$/i.test(k) || (/^(?:see|show|open|get|have|use)\b/i.test(text) && !t) ? '' : `Draw a ${k.replace(/^brainstorm$/i, 'mind map')}${t ? ` about ${t}` : ''}`)],
  [all(`(?:draw|put|map|write|get|note|jot)\\s+(?:out\\s+|down\\s+)?(?:some\\s+(?:of\\s+)?|all\\s+(?:of\\s+)?)?(?:our|your|the|some|a\\s+few|any)?\\s*(?:ideas?|thoughts|words)\\s+(?:down\\s+|together\\s+|up\\s+|on\\s+the\\s+(?:board|screen)\\s+)*(?:about|on|for|around)\\s+(?<t>.+?)|map\\s+out\\s+(?<t2>.+?)`), ({ t, t2 }) => (/\b(?:paragraph|passage|board|page|notebook|paper|your|you|it|that)\b/i.test(t ?? t2) ? '' : `Brainstorm about ${t ?? t2}`)],
  [all(`(?:do|have|start|get\\s+into)\\s+(?:some|a|a\\s+bit\\s+of|a\\s+little)?\\s*${QUICK}brainstorm(?:ing)?(?:\\s+session)?(?:\\s+(?:about|on|for|around)\\s+(?<t>.+?))?|(?:come\\s+up\\s+with|think\\s+of|collect|gather|share|brainstorm)\\s+(?:some|a\\s+few|as\\s+many|lots\\s+of|more|our|all\\s+(?:of\\s+)?our|all\\s+the)?\\s*(?:ideas?|words?|things)(?:\\s+as\\s+(?:we|you)\\s+can)?(?:\\s+(?:that\\s+)?(?:we|you)\\s+(?:can\\s+think\\s+of|know))?(?:\\s+(?:about|on|for|around|related\\s+to|connected\\s+to)\\s+(?<t2>.+?))`), ({ t, t2 }) => (/\b(?:your|you|paragraph|it|that|this)\b/i.test(t ?? t2 ?? '') ? '' : `Brainstorm${t ?? t2 ? ` about ${t ?? t2}` : ''}`)],
  [all(`(?:compare|see|look\\s+at|talk\\s+about|explain|go\\s+over|think\\s+about)\\s+(?:the\\s+)?(?:difference|differences|similarities(?:\\s+and\\s+differences)?|differences\\s+and\\s+similarities)\\s+between\\s+(?<t>.+?\\s+and\\s+.+?)|(?:compare|contrast)(?:\\s+and\\s+contrast)?\\s+(?<t2>.+?\\s+(?:and|with|to)\\s+.+?)`), ({ t, t2 }, text) => (/\b(?:your|answers?|notes?|partner|paragraphs?|pages?)\b/i.test(text) ? '' : t ? `Let me explain the difference between ${t}` : `Compare ${t2}`), { before: /^compare\s+and|^contrast/i }],
  [all(`(?:walk|take|talk|lead|guide)\\s+(?:you|us|everyone|them)\\s+through\\s+(?<t>.+?)|(?:talk\\s+about|look\\s+at|go\\s+(?:over|through)|think\\s+about|show\\s+(?:you|us|everyone)|learn\\s+(?:about)?|explain(?:\\s+to\\s+(?:you|everyone))?)\\s+(?<t2>(?:how|why)\\s+(?!(?:about|to\\s+(?:answer|write)|many|much|long|we|you|i|this|that|it|the\\s+(?:author|writer|narrator))\\b).+?|the\\s+(?:life\\s+cycle|history|water\\s+cycle|steps|stages|causes?|process)\\s+(?:of|to|in|for)\\s+.+?)`), ({ t, t2 }, text) => (/\b(?:he|she|him|her|they|them|we|i|you|every(?:one|body)|any(?:one|body)|some(?:one|body)|characters?|stor(?:y|ies)|boys?|girls?|mother|father|author|writer|narrator|ends?|ended|your|homework|answers?|questions?|page|paragraph|passage|worksheet|test|quiz|rules|this|that|it|these|lesson|activity|instructions)\b/i.test(t ?? t2) ? '' : `Let me explain ${t ?? t2}`)],
  [all(`(?:continue|go\\s+back\\s+to|get\\s+back\\s+to|come\\s+back\\s+to|keep\\s+(?:going|working)\\s+(?:with|on)|carry\\s+on\\s+with|return\\s+to|finish)\\s+(?:the|our|that|this)\\s+(?<k>${KINDS}|drawing)`), ({ k }) => `Continue the ${k}`, { before: true }],
  [all(`(?:say|think\\s+of|talk|hear|add)\\s+(?:about\\s+)?(?:some|a\\s+(?:little|bit)|a\\s+few)?\\s*(?:bit\\s+)?more\\s+(?:things\\s+|ideas\\s+)?(?:about|on|for)\\s+(?<t>.+?)`), ({ t }) => `More about ${t}`],
  [all(`(?:change|swap|switch|turn|make)\\s+(?:it|this|that|the\\s+(?:drawing|diagram|${KINDS}))\\s+(?:in)?to\\s+(?:an?\\s+)?${QUICK}(?<k>${KINDS})|(?:try|do|see|use|show)\\s+(?:it|this|that)\\s+(?:as|like)\\s+(?:an?\\s+)?(?<k2>${KINDS})(?:\\s+instead)?|(?:do|try|use|have|make)\\s+(?:an?\\s+)?(?<k3>${KINDS})\\s+instead`), ({ k, k2, k3 }) => `Make it a ${k ?? k2 ?? k3}`],
  [all(`(?:put\\s+away|close|finish\\s+with|leave|hide|put)\\s+(?:the|our|this|that)\\s+(?<k>${KINDS}|drawing|board)(?:\\s+(?:for\\s+(?:now|a\\s+(?:minute|moment))|away))*`), () => 'Close the board'],
  // Activities
  [all(`(?:(?:do|have|try|take|start|play|give\\s+(?:you|them|everyone))\\s+)?(?:an?|the|our|another)?\\s*${QUICK}(?:${WORDS}|word)\\s+(?:quiz|game|test|check)|(?:quiz|test)\\s+(?:you(?:\\s+(?:all|guys))?|ourselves|yourselves|everyone|them|us|the\\s+class)\\s+(?:on|with)\\s+(?:(?:all|some)\\s+(?:of\\s+)?)?(?:the|these|those|our|today['’]?s|some)?\\s*${WORDS}|(?:(?:have|do|start|try|take)\\s+)?(?:an?|the|another)\\s+${QUICK}quiz(?:\\s+(?:on|about|with)\\s+(?:(?:the|these|those|our|today['’]?s)\\s+)?${WORDS})?|see\\s+(?:if|how\\s+(?:well|many))\\s+(?:you|we|everyone)\\s+(?:can\\s+)?(?:remember|know|knows|remembers)\\s+(?:of\\s+)?(?:the|these|those|our)\\s+${WORDS}`), () => 'Quiz them on the words'],
  [all(`(?:go\\s+(?:back\\s+)?over|review|look\\s+(?:back\\s+)?at|revisit|practi[cs]e|remember|see\\s+(?:if|what)\\s+(?:we|you)\\s+remember(?:\\s+from)?|go\\s+through|refresh)\\s+(?:(?:some\\s+(?:of\\s+)?|all\\s+(?:of\\s+)?)?(?:the|our|those)\\s+)?(?:${WORDS}\\s+(?:(?:that\\s+)?(?:from|we\\s+(?:learned|learnt|had|did|studied|saw)(?:\\s+in)?)\\s+)?(?<l>${LAST})|(?<l2>last\\s+(?:week|lesson|class|time)|yesterday)['’]?s?\\s+${WORDS})|(?:do|have)\\s+(?:an?\\s+)?${QUICK}(?:word|vocabulary|vocab)\\s+review`), ({ l, l2 }) => { const when = l ?? l2 ?? 'before'; return /week|yesterday|lesson|class|time/i.test(when) ? `Let's review the words from ${/time/i.test(when) ? 'last lesson' : when}` : "Let's review old words"; }],
  [all(`(?:(?:pick|choose|select|call\\s+on|get|find|have|ask)\\s+(?:(?:someone|somebody)(?:\\s+(?:else|new))?|an?\\s+(?:(?:new|lucky|random|different)\\s+)?(?:student|volunteer|person|name)|another\\s+(?:student|volunteer|person)|one\\s+of\\s+you|the\\s+next\\s+(?:student|person))(?:\\s+(?:to\\s+(?:answer|read|speak|go|start|try|help|share|tell|come|do|explain).*|next|at\\s+random))?|see\\s+(?:who(?:['’]?s|\\s+is|\\s+goes|\\s+will\\s+go)\\s+(?:next|first|up(?:\\s+next)?|going\\s+(?:next|first|to\\s+(?:answer|go|read|try).*)|turn\\s+it\\s+is)|whose\\s+turn\\s+(?:it\\s+is|is\\s+it))|hear\\s+from\\s+(?:someone|somebody)(?:\\s+(?:else|new))?)`), () => 'Pick a student'],
  [all(`(?:(?:get|split|break|divide|go|put|sort|move)\\s+(?:(?:everyone|everybody|you(?:\\s+(?:all|guys))?|them|us|the\\s+class|yourselves|ourselves)\\s+)?(?:up\\s+)?in(?:to)?|(?:make|form|create|do)|work\\s+in)\\s+(?:some\\s+)?(?:(?<p>pairs|partners)|(?:small\\s+|little\\s+)?(?<g>groups?|teams?)\\s+of\\s+(?<n>${NUMBER})|(?<m>${NUMBER})\\s+(?:small\\s+|equal\\s+)?(?:groups|teams))`), ({ p, n, m }) => (p ? 'Make pairs' : n ? `Make groups of ${n}` : `Make ${m} groups`)],
  [all(`(?:have|let|get)\\s+(?:everyone|everybody|the\\s+(?:whole\\s+)?class|all\\s+of\\s+(?:you|us))\\s+(?:to\\s+)?answer(?:\\s+(?:this|that|a|the|another|some|it)(?:\\s+(?:one|questions?))?)?(?:\\s+(?:together|at\\s+once|at\\s+the\\s+same\\s+time))?|(?:all\\s+)?answer\\s+(?:(?:this|that|a|the|one|another)\\s+(?:one|question)\\s+|it\\s+)?(?:(?:all\\s+)?together|at\\s+once|at\\s+the\\s+same\\s+time|as\\s+a\\s+class)|(?:do|try|have)\\s+(?:a|one|another)\\s+(?:question|one)\\s+(?:(?:for|with)\\s+)?(?:everyone|everybody|the\\s+whole\\s+class|all\\s+of\\s+(?:you|us))`), () => 'Everybody answers'],
  [all(`(?:(?:have|do|try|see|get|look\\s+at|answer|ask(?:\\s+(?:you|them|everyone|the\\s+class|us))?|give\\s+(?:you|them|everyone|us))\\s+)(?:an?|some|another|a\\s+few|a\\s+couple\\s+of|two|three)\\s+(?:(?:quick|short|comprehension|reading)\\s+)*(?:(?<l>easier|simpler|harder|more\\s+difficult|tougher)\\s+)?questions?(?:\\s+(?:about|on|for|from)\\s+(?<w>(?:the\\s+|this\\s+)?(?:passage|text|story|page|reading|article|(?:\\w+\\s+)?paragraph(?:\\s+${NUMBER})?|introduction|conclusion)))?`), ({ l, w }, text) => (!l && !w && !/comprehension|reading/i.test(text) ? '' : `Ask ${l ? `${/easi|simp/i.test(l) ? 'an easier' : 'a harder'} question` : 'a question'}${w ? ` about ${w}` : ''}`)],
  [all(`(?:go\\s+(?:over|through)|check|look\\s+at|see|correct|mark|do|review)\\s+(?:all\\s+)?(?:the|our|these|those)\\s+(?:right\\s+|correct\\s+)?answers(?:\\s+(?:for|to|on|of)\\s+(?:the|this|these)\\s+(?:questions|page|exercise|worksheet))?(?:\\s+(?:together|one\\s+by\\s+one))?|see\\s+(?:how\\s+(?:we|you|everyone)\\s+did|if\\s+(?:we|you|everyone)\\s+got\\s+(?:them|it|these|the\\s+answers)\\s+right)`), () => "Let's check the answers"],
  [all(`(?:see|find\\s+out|reveal|check|hear|look\\s+at|show\\s+(?:you|us|everyone|them|me))\\s+(?:(?:if\\s+(?:you|we|they)(?:['’]?re|\\s+(?:are|were))\\s+right)|what\\s+the\\s+(?:right\\s+|correct\\s+)?answer\\s+is|the\\s+(?:right\\s+|correct\\s+)?answer)`), () => 'Show the answer'],
  [all(`(?:go|move|jump|skip|carry)\\s+(?:on|over|along|ahead)?\\s*(?:on)?to\\s+(?:the\\s+)?next\\s+(?<k>question|word|one|student|person)|(?:try|do|see|have|look\\s+at)\\s+(?:the\\s+next|another|one\\s+more)\\s+(?<k2>question|word|one)|(?:on\\s*to)\\s+the\\s+next\\s+(?<k3>question|word|one)`), ({ k, k2, k3 }) => `Next ${k ?? k2 ?? k3}`, { before: true }],
  // Before and after reading
  [all(`(?:do|have|start(?:\\s+(?:off\\s+)?with)?|begin(?:\\s+with)?|try|get)\\s+(?:an?|the|our|some)?\\s*${QUICK}warm(?:ing)?[\\s-]?up(?:\\s+(?:activity|first|questions?|exercise))?|get\\s+(?:ourselves\\s+|everyone\\s+|you\\s+(?:all\\s+)?|yourselves\\s+)?warmed\\s+up|warm\\s+(?:ourselves\\s+|you\\s+(?:all\\s+)?)?up(?:\\s+(?:first|a\\s+(?:bit|little)|for\\s+(?:the|this)\\s+(?:passage|reading|text|lesson)))?`), () => 'Warm up'],
  [all(`(?:get\\s+(?:into|started\\s+(?:on|with))|dive\\s+into|jump\\s+into|start(?:\\s+(?:with|on))?|begin(?:\\s+with)?|move\\s+on\\s+to|go\\s+to|have\\s+a\\s+read\\s+of)\\s+(?:reading\\s+)?(?:the|our|this|today['’]?s)\\s+(?:reading\\s+)?(?:passage|reading|text|story|article)|start\\s+reading|(?:read|get\\s+reading)`), (_, text) => (/^read\W*$/i.test(text) ? 'Now read' : 'Start reading the passage'), { warm: true }],
  [all(`(?:see|check|find\\s+out|look\\s+(?:back\\s+)?at)\\s+(?:how\\s+(?:good|close|right)\\s+our\\s+(?:guesses|predictions)\\s+were|how\\s+(?:we|you)\\s+did\\s+with\\s+(?:our|the|your)\\s+(?:guesses|predictions)|(?:if|whether)\\s+(?:our|your)\\s+(?:guesses|predictions)\\s+(?:were|are)\\s+(?:right|correct|true)|what\\s+we\\s+guessed|(?:our|your|the)\\s+(?:guesses|predictions))`), () => 'Check our guesses'],
  [all(`(?:look\\s+(?:back\\s+)?at|see|remember|go\\s+back\\s+(?:to|over))\\s+(?:all\\s+)?(?:(?:our|your|the)\\s+ideas\\s+from\\s+(?:before|earlier|the\\s+(?:start|beginning|warm[\\s-]?up))|what\\s+we\\s+(?:said|thought)\\s+(?:before|earlier|at\\s+the\\s+(?:start|beginning)))`), () => 'Look back at our ideas'],
  // Time, screen and the rest
  [all(`(?:take|spend|use|have|do|you(?:['’]?ve\\s+got|\\s+have|['’]?ll\\s+have|\\s+get)|give\\s+(?:you(?:\\s+(?:all|guys))?|everyone|them|yourselves))\\s+(?:about\\s+|around\\s+|just\\s+|another\\s+)?(?<t>(?:${NUMBER}|an?|a\\s+couple\\s+of|a\\s+few|thirty|forty[\\s-]five|fifteen|sixty|ninety)(?:\\s+and\\s+a\\s+half)?\\s+(?:minutes?|seconds?)|half\\s+a\\s+minute)(?:\\s+(?:to|for|on|and|with|reading|writing|thinking|talking|working)\\b.*)?`), ({ t }) => (/^a\s+(?:few|minute|second)|^(?:one|1)\s+second/i.test(t) ? '' : `Give them ${t}`), { one: true }],
  [all(`(?:put|set|start|have|get)\\s+(?:up\\s+)?(?:${t_()}\\s+on\\s+the\\s+(?:clock|timer|board|screen)|(?:an?|the)\\s+(?:timer|countdown|clock)\\s+(?:for|to|of|with|at)\\s+${t_('t2')})`), ({ t, t2 }) => `Give them ${t ?? t2}`],
  [all(`(?:turn|switch|put)\\s+(?:the\\s+)?(?:captions|subtitles)\\s+(?:back\\s+)?(?<w>on|off)|(?:use|have|see)\\s+(?:the\\s+)?(?:captions|subtitles)`), ({ w = 'on' }) => `Turn ${w} the captions`],
  [all(`(?:cover|hide|black\\s+out|blank)\\s+(?:up\\s+)?(?:the|this)\\s+screen(?:\\s+(?:up|for\\s+(?:a\\s+)?(?:now|second|minute|moment|bit)))*`), () => 'Hide the screen'],
  [all(`(?:cover|hide|take\\s+away)\\s+(?:up\\s+)?(?:all\\s+(?:of\\s+)?)?(?:the|our|my)\\s+(?<k>marks|highlights|highlighting|underlines|notes|answers)(?:\\s+(?:up|for\\s+(?:a\\s+)?(?:now|second|minute|moment|bit)))*(?:\\s+and\\s+see\\s+.*)?`), ({ k }) => `Hide the ${k}`],
  [all(`(?:listen\\s+to|hear|have\\s+(?:it|the\\s+(?:computer|app))\\s+read(?:\\s+(?:us|out))?)\\s+(?<p>${PARAGRAPH})(?:\\s+(?:aloud|out\\s+loud|read\\s+aloud))?`), ({ p }) => `Read ${p} aloud`],
  [all(`(?:get|prepare|prep)\\s+(?:things\\s+|everything\\s+)?(?:ready\\s+)?(?:for\\s+)?(?:this|the)\\s+(?<k>page|passage)(?:\\s+ready)?`), ({ k }) => `Prepare this ${k}`],
];
function t_(name = 't') { return `(?<${name}>(?:${NUMBER}|an?|a\\s+couple\\s+of|thirty|forty[\\s-]five|fifteen|sixty|ninety)(?:\\s+and\\s+a\\s+half)?\\s+(?:minutes?|seconds?)|half\\s+a\\s+minute)`; }

// ---------- Putting it together ----------

// What students do themselves, when it is said to them: "Everyone, read paragraph two", "I want you to write the main idea".
const THEIRS = /^(?:read|write|answer|ask|tell|say|think|talk|discuss|work|share|pick|choose|find|repeat|copy|listen|look|make|form|get|go|move|put|take|open|close|check|review|practi[cs]e|stop|start|begin|finish|continue|explain|describe|show|help|try|use|come|stand|sit)\b/i;
// The app can do these for the class, also when they are said to the students.
const DONE_FOR_THEM = /^(?:highlight|underline|circle|cross\s+out|mark|number|draw|brainstorm|compare|go\s+(?:back\s+)?to|turn\s+(?:back\s+)?to\s+page|open\s+(?:the|our)|look\s+up|zoom|scroll|focus|show\s+(?:pages?|a\s+(?:picture|photo)|the\s+(?:answer|page))|make\s+(?:a|an)\s+(?:mind|time|flow|word)|start\s+a|hide|undo|delete|erase|find\s+(?:the|a|an)|look\s+(?:at|for|closely|carefully)|look\s+(?:it|that)\s+up|look\s+back\s+at\s+our|pick\s+a\s+student|review\s+.*\bwords|check\s+our\s+guesses|(?:stop|start|pause)\s+(?:the|a)\s+(?:timer|stopwatch)|close\s+the\s+(?:board|(?:mind\s*)?map)|show\s+(?:only|everything)|make\s+(?:groups|pairs|\w+\s+groups)|take\s+a|have\s+a|turn\s+your|pay)\b/i;
const READ = /^read\b(?!.*\b(?:aloud|out\s+loud|to\s+(?:us|them|everyone|the\s+(?:class|students)))\b)/i; // "Let's read paragraph two" is for the class, too
const TOO_LITTLE = /^(?:stop|wait|continue|resume|pause|go|go\s+on|next|back|again|show|hide|close|open|start|begin|finish|read|undo)?(?:\s+(?:it|that|this|them|there|now|one))?\W*$/i;
const SEEING = /\b(?:we|i|you|they)(?:\s+(?:all|guys|both))?(?:\s+(?:can|could|will|might|may)|['’]ll)\s+(?:(?:all|now|also|already|even|clearly|really)\s+)*see\b|\b(?:can|could)\s+(?:you|every(?:one|body)|any(?:one|body))(?:\s+(?:all|guys))?\s+see\b|\blet\s+me\s+see\b/i; // "We can see a boat" tells what is there
// Said about what is possible, and not to begin with it: "We can cut it into pieces."
const WEAK = /^\W*(?:we|i|you)(?:\s+(?:all|guys))?(?:\s+(?:can|could|should|must|might|may|need\s+to|have\s+to|get\s+to|want\s+to|ought\s+to)|['’]ve\s+got\s+to)\b/i, WILL = /^\W*(?:we|i|you)(?:\s+(?:will|am|are)|['’](?:ll|re|m))\b/i;
const PAST = /^\W*(?:(?:i|we|you|they|he|she)\s+(?:just\s+|already\s+)?(?:\w+ed|did|made|drew|had|went)|(?:did|when|if|because|while|who|whose|where|which|don['’]?t|do\s+not|never|no\s+one|nobody)\b)/i;

/** The steps from what was said to the bare instruction: [{text, asked}], each with less around it. */
function peeled(said) {
  const steps = [];
  let text = said.trim(), asked = false, invited = false, how = null; // how: 'weak', 'will' or 'firm'
  for (let i = 0; i < 12; i += 1) {
    const before = text;
    if (INVITE.test(text) || ASK.test(text)) how = how === 'weak' || WEAK.test(text) ? 'weak' : how === 'will' || WILL.test(text) ? 'will' : 'firm';
    if (INVITE.test(text)) { text = text.replace(INVITE, ''); invited = true; } else if (ASK.test(text)) { text = text.replace(ASK, ''); asked = true; } else if (FILL.test(text)) { const part = text.match(FILL)[0]; if (TO_CLASS.test(part)) asked ||= !invited; text = text.replace(FILL, ''); } else if (SMALL.test(text) && text.match(SMALL)[0]) { if (/\bahead\b/i.test(text.match(SMALL)[0])) invited = true; text = text.replace(SMALL, ''); }
    if (text === before || !text.trim()) break;
    steps.push({ text: toOrder(text), asked: asked && !invited, invited, how });
  }
  return steps;
}

/** The same thing in the words that the app knows. `first`: only what would be taken for something else as it is. */
function otherwise(steps, knows, first = false) {
  for (const { text, asked, invited, how } of [...steps].reverse()) if (how !== 'weak') for (const plain of new Set([withoutTail(text).trim(), text.replace(/[\s.,!?…]+$/, '').trim()])) {
    if (asked && THEIRS.test(plain) && !DONE_FOR_THEM.test(plain) && !/^(?:get|split|break|make|form|take|have|spend|use)\b|^answer\b.*\b(?:together|at\s+once|same\s+time)$/i.test(plain)) continue;
    for (const [pattern, make, { one = false, before = false, firm = false, invited: only = false } = {}] of SAME) {
      if (first && !(before === true || (before && before.test(plain)))) continue;
      if ((firm && how === 'will') || (only && !invited)) continue;
      const match = plain.match(pattern);
      if (!match || (one && steps.length < 2 && !/^(?:you|take)\b/i.test(plain))) continue;
      const words = make(match.groups ?? {}, plain);
      if (words && knows(words)) return words;
    }
  }
  return null;
}

/**
 * What one sentence asks for, in words that the app knows. Null if it asks for nothing.
 * @param {(text: string) => boolean} knows
 */
function sentence(said, knows, { same = true, firm = false } = {}) {
  if (said.length > 240 || isPlan(said) || PAST.test(said) || SEEING.test(said)) return null;
  const steps = [{ text: said.trim(), asked: false }, ...peeled(said)];
  const sooner = same && otherwise(steps, knows, true);
  if (sooner) return sooner;
  for (const [i, { text, asked, how }] of steps.entries()) if (!firm || how !== 'weak') for (const words of new Set([withoutTail(text), text])) {
    const plain = words.trim();
    if (!plain || (i && (TOO_LITTLE.test(plain) || READ.test(plain) || (asked && THEIRS.test(plain) && !DONE_FOR_THEM.test(plain)) || (how === 'will' && /^put\b.*\bback\b/i.test(plain))))) continue;
    if ((i || plain !== said.trim()) && knows(plain)) return plain;
  }
  return same ? otherwise(steps, knows) : null;
}

/**
 * The instructions in what was said to the class, in order, or null if it is understood as it is, or is no instruction at all.
 * @param {string} said
 * @param {(text: string) => boolean} knows Whether some words are something to do, as they are.
 * @param {{same?: boolean, firm?: boolean}} [options] `firm`: "we can" and "you have to" belong to what is explained. `same: false`: only what stands around the instruction is taken off, for when an idea or an explanation is being said.
 * @returns {string[] | null}
 */
export function plainly(said, knows, options) {
  const text = said.trim();
  if (!text || /^["“]/.test(text)) return null;
  if (knows(text)) {
    const other = options?.same !== false && !isPlan(text) && !PAST.test(text) && !SEEING.test(text) && otherwise([{ text, asked: false }, ...peeled(text)], knows, true);
    if (other) return other === text ? null : [other];
    const less = withoutTail(text); return less !== text && /\btogether\b|[,.]\s*(?:okay|ok|alright|shall\s+we|right|please|now|everyone|class|guys)\W*$|^\s*(?:now|please|for\s+you)\W*$/i.test(text.slice(less.length)) && knows(less) ? [less] : null;
  }
  const whole = sentence(text, knows, options);
  if (whole) return [whole];
  // "Great job. Now let's draw a mind map about frogs."
  const parts = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (parts.length < 2 || parts.length > 8) return null;
  const found = parts.map((part) => (part.split(/\s+/).length < (knows(part) && !TOO_LITTLE.test(part) ? 2 : 3) || isManaging(part) ? null : knows(part) && !isPlan(part) ? part : sentence(part, knows, options))).filter(Boolean);
  return found.length ? found : null;
}
