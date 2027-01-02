// Hears what to do with the board: "start a mind map about frogs", "add habitat", "add pond under habitat",
// "let me explain how volcanoes erupt", "hide the answers", "show the next one", "make it a timeline".

import { CLASSWORK, readDrawing, readKind, readTopic } from './drawing-kind.mjs';
import { readSwap } from './photo-talk.mjs';
import { isManaging, isPlan } from './talk.mjs';

const POLITE = '(?:(?:okay|ok|now|and|so|then|good|great|right|well|alright|please|yes|yeah|exactly|perfect|excellent|correct|very\\s+good|that[\'’]?s\\s+(?:right|correct|good|it)|everyone|everybody|class|can\\s+(?:you|we)|could\\s+(?:you|we)|let\\s+(?:me|us)|let[\'’]?s|i\\s+want\\s+(?:you\\s+)?to|we\\s+(?:can|will|need\\s+to)|i[\'’]?(?:ll|m\\s+going\\s+to))[\\s,.]+)*';
const all = (body, flags = 'i') => new RegExp(`^\\W*${POLITE}(?:${body})[\\s,.!?]*(?:please|now|again|for\\s+(?:me|us))?[\\s.!?]*$`, flags);
const KINDS = [
  ['timeline', /time\s*-?\s*lines?/i],
  ['compare', /comparisons?|venn(?:\s+diagram)?|\bt[\s-]chart|compare(?:\s+chart)?|two\s+columns?|side[\s-]by[\s-]side\s+chart/i],
  ['cycle', /(?:life\s+)?cycles?(?:\s+diagram)?|circle\s+diagram/i],
  ['cause', /causes?\s+and\s+effects?(?:\s+(?:chart|diagram))?|cause\s+(?:chart|diagram)/i],
  ['steps', /steps?|flow\s*-?\s*charts?|process(?:\s+diagram)?|sequence/i],
  ['map', /mind\s*-?\s*maps?|word\s+webs?|idea\s+webs?|webs?|spider\s+(?:diagram|web)|concept\s+maps?|brainstorm(?:ing)?|bubble\s+map/i], // the last one: "a cycle mind map" is a cycle
];
const KIND = KINDS.map(([, pattern]) => pattern.source).join('|');
const kindOf = (text) => KINDS.find(([, pattern]) => pattern.test(text))?.[0];
const BOARD = `(?:board|diagram|drawing|chart|visual|picture|${KIND})`;

const START = all(`(?:start|make|draw|create|begin|open|do|build|have|try|put\\s+up|show(?:\\s+me)?)\\s+(?:me\\s+|us\\s+)?(?:a|an|another|the|our)?\\s*(?:new\\s+|quick\\s+|little\\s+|simple\\s+)?(?:me\\s+|us\\s+)?(?:an?\\s+)?(?<kind>${KIND})(?:\\s+(?:mind\\s*-?\\s*map|map|chart|diagram|drawing))?(?:\\s+(?:about|of|on|for|with|showing|comparing|called|around)\\s+(?<topic>.+?))?`);
const WANT = /^\W*(?:(?:okay|ok|now|and|so|please)[\s,]+)*(?:(?:(?:i|we)(?:\s+(?:want|need|would\s+like)|[’']?d\s+like)|give\s+(?:me|us))\s+an?|use\s+an?(?=.*\b(?:about|for|of|on)\b))\s+(?:new\s+)?(?<kind>time\s*-?\s*line|flow\s*-?\s*chart|(?:life\s+)?cycle|comparison|venn|mind\s*-?\s*map|word\s+web|concept\s+map)(?:\s+(?:mind\s*-?\s*map|map|chart|diagram|drawing))?(?:\s+(?:about|of|on|for|showing)\s+(?<topic>.+?))?[\s.!?]*$/i;
const NAMED = all(`(?<kind>mind\\s*map|word\\s+web|timeline|flow\\s*chart|venn\\s+diagram)\\s+(?:about|of|on|for)\\s+(?<topic>.+?)`);
const BRAINSTORM = all('(?:start\\s+(?:to\\s+)?)?brainstorm(?:ing)?(?:\\s+(?:some\\s+)?(?:ideas|words)?\\s*(?:about|on|for|with|around)?\\s+(?<topic>.+?))?');
const COMPARE = all('(?:draw\\s+|show\\s+|make\\s+)?compare\\s+(?<a>.+?)\\s+(?:and|with|to)\\s+(?<b>.+?)(?:\\s+on\\s+the\\s+board)?');
const EXPLAIN = new RegExp('^\\W*(?:(?:okay|ok|now|and|so|then|well|alright|right|everyone|class|listen)[\\s,.]+)*(?:'
  + '(?:let\\s+me|i[\'’]?ll|i\\s+will|i[\'’]?m\\s+going\\s+to|i\\s+want\\s+to|i[\'’]?d\\s+like\\s+to|we[\'’]?re\\s+going\\s+to)\\s+(?:try\\s+to\\s+)?(?:explain|draw|show\\s+you(?=\\s+(?:how|why|what)\\b))(?:\\s+(?:to\\s+)?(?:you|everyone)\\b)?(?<topic>(?:\\s+(?!it\\b|this\\b|that\\b)[^.!?]+)?)?'
  + '|(?:let\\s+me\\s+(?:give|show)\\s+you\\s+|i[\'’]?ll\\s+give\\s+you\\s+|here(?:[\'’]?s|\\s+is)\\s+|take\\s+)(?:an?|another|this)\\s+(?:good\\s+|quick\\s+|simple\\s+)?example(?!\\s+(?:sentence|question|answer|essay|problem|word|of\\s+an?\\s+(?:\\w+\\s+)?sentence))(?:\\s+(?:of|about)\\s+(?<topic2>[^.!?]+))?'
  + '|(?<body>(?:for\\s+example[\\s,]+)?(?:imagine(?=(?:\\W+[\\w\'’]+){3})|picture\\s+this|think\\s+(?:of|about)\\s+it\\s+(?:like\\s+this|this\\s+way)))\\b)[\\s,.:!]*(?<rest>[^]*)$', 'i');
// What a teacher explains or shows that is no example: "let me explain the homework", "let me draw your attention to line three".
const NOT_EXAMPLE = /\b(?:your|today|name|prize|what\s+(?:we|i)\b|rules?|tests?|quiz|exam|games?|activity|instructions?|video|movie|worksheet|page|paragraph|line|sentence|question|score|grades?|schedule|again|we['’]?(?:re|ll)|you\s+(?:need|have|should|must|will|can|did|got|are|were))\b|(?<!\band\s)\bhomework\b(?!\s+and\b)|^\s*(?:it|this|that)\s+(?!is\b|means\b)\w/i;
const BACK = all('(?:go\\s+)?back\\s+to\\s+the\\s+(?:book|passage|text|pdf|reading|worksheet|story)');
const STOP = all('(?:that[\'’]?s\\s+(?:it|all|the\\s+(?:idea|example|whole\\s+(?:idea|thing|story)))|(?:does\\s+(?:that|this|it)|do\\s+(?:you|i)|did\\s+(?:that|you))\\s+(?:all\\s+)?(?:make\\s+sense|understand|get\\s+it|see)|(?:any|do\\s+you\\s+have\\s+(?:any\\s+)?)\\s*questions?(?:\\s+(?:about\\s+(?:that|this|it)|so\\s+far))?|(?:stop|finish(?:ed)?|end|done)\\s*(?:the\\s+|with\\s+the\\s+)?(?:drawing|explaining|explanation|example|diagram|brainstorm(?:ing)?|adding)?|got\\s+it|(?:i[\'’]?m|we[\'’]?re|all)\\s+(?:done|finished))');
// "Continue the mind map", "Let's add more", "I'm not finished", and, just after "That's it": "Keep going", "One more thing, ...".
const DRAWING = `(?:${BOARD}|explanation|explaining|brainstorming|example|ideas?)`;
const CONTINUE = all(`(?:(?:let\\s+me\\s+)?(?:continue|resume|keep\\s+(?:going|working|adding|on)|go\\s+on|carry\\s+on|go\\s+back\\s+to\\s+(?:adding|working|explaining|drawing))(?:\\s+(?:with|on|to|adding|drawing|making|working\\s+on))*\\s+(?:more\\s+)?(?:the|this|that|our|my|your)?\\s*(?:(?:last|same|previous)\\s+)?(?<kind>${DRAWING})(?:\\s+(?:about|of|on|for)\\s+(?<topic>[^.!?]+?))?`
  + `|(?:add|write|put|draw|explain)\\s+(?:some\\s+|a\\s+few\\s+|a\\s+bit\\s+|a\\s+little\\s+)?(?:more(?:\\s+(?:ideas?|things?|words?|boxes|branches))?|something\\s+else)(?:\\s+(?:to|on|in)\\s+(?:the|this|that|our|my)\\s+(?:last\\s+)?${BOARD})`
  + `|(?:i[\'’]?m|we[\'’]?re|(?:i|we)\\s+(?:am|are))\\s+not\\s+(?:finished|done)(?:\\s+(?:yet|with\\s+(?:the|this|that|our|my)\\s+${BOARD}))?)`);
const MORE = all(`(?:let\\s+me\\s+)?(?:continue|resume|keep\\s+(?:going|adding)|go\\s+on|carry\\s+on|(?:(?:add|explain|draw)\\s+(?:some\\s+|a\\s+few\\s+|a\\s+bit\\s+|a\\s+little\\s+)?more(?:\\s+(?:ideas?|things?|words?))?|(?:add|draw)\\s+(?:something(?:\\s+else)?|another\\s+thing))|(?:wait[\\s,.]+)?(?:there[\'’]?s|there\\s+is|i\\s+have)\\s+(?:more|(?:one|another)\\s+(?:more\\s+)?thing)|(?:oh[\\s,.]+)?i\\s+forgot(?:\\s+(?:something|one(?:\\s+thing)?))?|(?:and\\s+)?one\\s+more(?:\\s+(?:thing|idea|reason|example))?|wait)(?:\\s+(?:with\\s+)?(?:it|this|that|here))?`);
const TURN = all(`(?:make|turn|change)\\s+(?:it|this|that|the\\s+${BOARD})\\s+(?:in)?(?:to\\s+)?(?:a|an)?\\s*(?<kind>${KIND})`);
const SHOW = all(`(?:show|open|bring\\s+back|see|go\\s+back\\s+to|look\\s+at)\\s+(?:me\\s+)?(?:the|our|my)\\s+(?:last\\s+)?(?:${BOARD})`);
const CLOSE = all(`(?:close|hide|put\\s+away|leave|minimi[sz]e)\\s+(?:the|this|our|that)\\s+(?:${BOARD})|(?:go\\s+)?back\\s+to\\s+the\\s+(?:book|passage|text|pdf|reading|worksheet)`);
const DELETE = all(`(?:delete|erase|clear|remove|wipe|throw\\s+away)\\s+(?:the\\s+whole\\s+|the|this|our|that)\\s*(?:${BOARD})`);
const FULL = all(`(?:make\\s+(?:the\\s+)?(?:it|this|${BOARD})\\s+(?:bigger|full\\s+screen|larger)|full\\s+(?:screen\\s+)?(?:board|diagram))`);
const HALF = all(`make\\s+(?:the\\s+)?(?:it|this|${BOARD})\\s+smaller|(?:show\\s+)?(?:the\\s+)?(?:board|diagram)\\s+(?:next\\s+to|beside)\\s+the\\s+(?:book|passage|text|pdf|page)`);
const HIDE_ALL = all('(?:hide|cover(?:\\s+up)?)\\s+(?:all(?:\\s+of)?\\s+)?(?:everything|all|them(?:\\s+all)?|it\\s+all|(?:the|all\\s+the)\\s+(?:answers?|ideas?|words?|boxes|steps?|branches|parts?|causes?|effects?|dates?|rest))');
const SHOW_ALL = all('(?:reveal|show|uncover|open)\\s+(?:all(?:\\s+of)?\\s+)?(?:everything|all|them(?:\\s+all)?|it\\s+all|(?:the|all\\s+the)\\s+(?:answers|ideas|words|boxes|steps|branches|parts|causes|effects|dates|rest))');
const SHOW_NEXT = all('(?:(?:reveal|show|uncover|open)(?:\\s+(?:me|us))?\\s+)?(?:the\\s+)?(?:next|first)\\s*(?:one|box|step|idea|answer|part|word|branch|event|cause|effect)?|(?:reveal|uncover)(?:\\s+(?:it|one|the\\s+answer))?|show\\s+(?:(?:me|us)\\s+)?(?:it|that\\s+one|the\\s+answer|another\\s+one)');
const ONLY = all('(?:(?:only|just)\\s+(?:show|see|look\\s+at)(?:\\s+(?:me|us))?|(?:show|see|look\\s+at|keep|leave)\\s+(?:(?:me|us)\\s+)?(?:only|just)|focus\\s+(?:only\\s+)?on|zoom\\s+in\\s+(?:on|to)|bring\\s+(?:up|forward))\\s+(?:the\\s+)?(?:(?:branch|part|side|idea|box|word)\\s+(?:about\\s+|of\\s+|called\\s+)?)?(?<what>.+?)(?:\\s+(?:branch|part|side|idea|box))?');
const WHOLE = all(`(?:show|see|(?:go\\s+)?back\\s+to|look\\s+at)\\s+(?:(?:me|us)\\s+)?(?:the\\s+(?:whole|full|entire)\\s+(?:${BOARD}|map|thing)|everything|all\\s+of\\s+it|it\\s+all|all\\s+the\\s+(?:branches|ideas))|(?:the\\s+)?(?:whole|full|entire)\\s+(?:${BOARD}|map)|zoom\\s+(?:back\\s+)?out`);
const HIDE = all('(?:hide|cover(?:\\s+up)?)\\s+(?:the\\s+(?:word|box|idea|part)\\s+)?(?<what>.+?)');
const REVEAL = all('(?:reveal|show|uncover)\\s+(?:the\\s+(?:word|box|idea|part)\\s+)?(?<what>.+?)');
const REMOVE = all('(?:remove|delete|erase|take\\s+(?:away|off|out)|cross\\s+out|get\\s+rid\\s+of)\\s+(?<what>.+?)(?:\\s+(?:from|on)\\s+the\\s+\\w+(?:\\s+\\w+)?)?');
const RENAME = all('(?:change|rename)\\s+(?<what>.+?)\\s+(?:to|into)\\s+(?<to>.+?)');
const PHOTO = '(?:picture|photo|image)', TAKE = '(?:remove|delete|erase|hide|clear|lose|get\\s+rid\\s+of|take\\s+(?:away|off|down|out))';
const AWAY = "(?:\\s+(?:away|off|down|out|please|now|(?:from|off|on)\\s+the\\s+(?:board|screen|map|drawing)))*[\\s.!?]*$";
const NO_TOPIC = /^(?:in|on|at|by|with)\b|^(?:much\s+|a\s+(?:bit|little)\s+)?(?:big|small|larg|long|short|bold)\w*$|\b(?:colou?r|font|size|capitals?|letters|pages?\s+long|words\s+long)\b|\?$/i; // "Make the title bigger", "Make it about two pages long"
const TOPIC_NAME = '(?:(?:starting|main|central|middle|first|new|whole)\\s+)*(?:topic|title|subject|theme)(?:\\s+of\\s+(?:this|the|our)\\s+(?:(?:mind\\s*-?\\s*)?map|drawing|diagram|timeline|board))?';
/** "Change the topic to rivers", "The topic is rivers", "Call it rivers" */
const TOPIC = all(`(?:change|make|set|rename|switch|replace|edit|fix)\\s+(?:the\\s+|our\\s+|this\\s+)?${TOPIC_NAME}(?:\\s*(?:to(?:\\s+be)?|into|as|is|with|:|,)?\\s+(?<to>.+?))?|(?:the\\s+|our\\s+)${TOPIC_NAME}\\s+(?:is|should\\s+be|will\\s+be|is\\s+going\\s+to\\s+be)\\s+(?:now\\s+)?(?<to2>.+?)|(?:call|name|title)\\s+(?:it|(?:the|this)\\s+(?:(?:mind\\s*-?\\s*)?map|drawing|diagram|timeline))\\s+(?<to3>.+?)|(?:make|change)\\s+(?:it|this|the\\s+(?:(?:mind\\s*-?\\s*)?map|drawing|diagram|timeline))\\s+(?:to\\s+be\\s+)?about\\s+(?<to4>.+?)|(?:a|another)\\s+(?:new|different)\\s+topic`);
const SOFT = "^\\W*(?:(?:okay|ok|oh|no|wait|sorry|please|and|now|so|then|let['’]?s|(?:can|could)\\s+you|quick(?:ly)?)[\\s,.!]+)*";
const UNPICTURE = [
  new RegExp(`${SOFT}(?:${TAKE}|take)\\s+(?:(?<all>all)\\s+(?:of\\s+)?)?(?:the\\s+|that\\s+|this\\s+|those\\s+|these\\s+)?(?:last\\s+|new\\s+)?${PHOTO}(?<many>s)?${AWAY}`, 'i'),
  new RegExp(`${SOFT}(?:${TAKE}|take)\\s+(?:the\\s+|that\\s+|this\\s+)?${PHOTO}s?\\s+(?:of|for|from)\\s+(?:the\\s+|an?\\s+)?(?<what>[^.!?,]+?)${AWAY}`, 'i'),
  new RegExp(`${SOFT}(?:${TAKE}|take)\\s+(?:the\\s+|that\\s+|this\\s+)(?<what>[^.!?,]+?)(?:['’]s)?\\s+${PHOTO}s?${AWAY}`, 'i'),
];
/** "Remove the picture", "take the dragon picture away", "remove all the pictures" */
export const readUnpicture = (text) => { const match = UNPICTURE.map((pattern) => text.match(pattern)).find(Boolean); return match && { do: 'unpicture', ...((match.groups.all || match.groups.many) && { all: true }), ...(match.groups.what && { of: clean(match.groups.what) }) }; };
const PICTURE = all('(?:add|put|show|find|get|draw)\\s+(?:me\\s+|us\\s+)?(?:a|an|the|some)?\\s*(?:picture|photo|image)s?\\s+(?:of\\s+)(?<what>.+?)(?:\\s+(?:on|to|in|next\\s+to|beside|under|by)\\s+(?:the\\s+)?(?<where>.+?))?');
const ADD = all('(?:add|write|put|include|we\\s+have|another\\s+(?:one|idea)\\s+is)\\s+(?:another\\s+(?:branch|idea|word|box|step|one)[\\s,:]*|an?\\s+(?:branch|idea|box|step)\\s+(?:called|for|about|saying)\\s+|(?:the\\s+)?(?:words?|ideas?|branch(?:es)?|steps?)\\s+)?(?<what>.+?)(?:\\s+(?:under|below|beneath|to|onto|on|in|next\\s+to|for|beside|as\\s+part\\s+of|inside)\\s+(?:the\\s+)?(?<where>[^,]+?))?');
const ADD_TO = all('(?:under|for|to|next\\s+to|in|on\\s+the\\s+side\\s+of)\\s+(?:the\\s+)?(?<where>[^,]+?)[\\s,]+(?:add|write|put|we\\s+have)\\s+(?<what>.+?)');
const PASSAGE = /^(?:the\s+)?(?:(?:main|key|topic|first|second|third|last|body)\s+)?(?:reasons?|causes?|effects?|examples?|details?|ideas?|words?|sentences?|paragraphs?|introduction|conclusion|body|title|headings?|pictures?|questions?|answers?|problem|solution|vocabulary)$/i;
const PLACE = /^(?:board|(?:mind\s*)?map|list|diagram|timeline|web|chart|middle|centre|center|end|it|this|here|there|screen)$/i;
const PDF_WORDS = /\b(?:note|comment|star|asterisk|question\s+mark|tick|check\s?mark|exclamation|page|question\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)|number\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten)|paragraph|line|sentence|highlights?|underlines?|marks?|annotations?|homework|circle|synonyms?|antonyms?|opposites?|meanings?)\b/i;
const SCHOOL = /\b(?:your|you|partner|groups?|poster|desks?|bags?|phones?|pencils?|pens?|points?|minutes?|finish|tests?|quiz|every(?:one|body)|any(?:one|body)|answers?|homework|page|pages|notebook|books?)\b/i;

// "Go to habitat", "more about habitat", "now the habitat branch": the next ideas go there. "Under habitat, ponds" adds at once.
const INTO = all('(?:(?:go|come|get|move|jump|switch)\\s+(?:back\\s+|over\\s+|on\\s+)?to|back\\s+to|(?:add|write|put)(?:\\s+(?:some\\s+)?(?:more|something(?:\\s+else)?|ideas?|an?\\s+idea|another\\s+(?:one|idea|thing)))?\\s+(?:to|under|on|for|about|in)|(?:(?:say|think)\\s+)?(?:some\\s+)?more\\s+(?:about|on|for|ideas\\s+(?:about|for|on))|(?:continue|go\\s+on|keep\\s+going|carry\\s+on)\\s+(?:with|on)|under|below|next(?:\\s+is)?,?|what\\s+about|about|open)\\s+(?:the\\s+)?(?<what>.+?)(?:\\s+(?:branch|part|side|idea|box))?');
// "Now habitat": only while ideas are added.
const NOW = /^\W*(?:(?:okay|ok|and|so|good|great)[\s,.]+)*now[\s,:]+(?:the\s+)?(?<what>.+?)\W*$/i;
// After "That's it", only what can't be a question or a task for the class: no "What about food?" or "Write about food."
const AGAIN = /^\W*(?:(?:okay|ok|and|so|now|then|well|let[’']?s|please|can\s+you)[\s,.]+)*(?:(?:go|switch|move|jump)\s+(?:back\s+|over\s+|on\s+)?to|back\s+to|(?:add|put|write)\s+(?:.*\s)?(?:to|under)|(?:add\s+)?(?:some\s+)?more\s+(?:about|on|for|ideas)|continue|go\s+on|keep\s+going|carry\s+on)\b[^?]*$/i;
const BRANCH = all('(?:the\\s+)?(?<what>.+?)\\s+(?:branch|part)');
const MIDDLE = /^(?:middle|cent(?:re|er)|top|start|main\s+(?:topic|idea|branch|part)|topic|title|beginning)$/i;
const ANOTHER = all('(?:(?:let[\'’]?s\\s+)?(?:add|make|start|draw|have|do|create|we\\s+need)\\s+)?(?:(?:a|one)\\s+(?:new|more)|another|a|new)\\s+(?:main\\s+)?branch');
const ANOTHER_IDEA = all('(?:(?:add|make|write|put|have)\\s+)?(?:(?:a|one)\\s+(?:new|more)|another|a|new)\\s+(?:idea|box|word)');
const NEW_BRANCH = all('(?:(?:add|make|start|draw|create)\\s+(?:(?:a|one)\\s+(?:new|more)|another|a)\\s+(?:main\\s+)?branch\\s*(?:(?:,|:|is|called|about|for|named|saying)\\s+)?|(?:have\\s+)?(?:(?:a|one)\\s+(?:new|more)|another|a|new)\\s+(?:main\\s+)?branch\\s*(?:,|:|is|called|about|for|named|saying)\\s+)(?<what>.+?)');
const UNDER = new RegExp(`^\\W*${POLITE}(?:under|below|(?:for|in)(?=[^,]*,))\\s+(?:the\\s+)?(?<rest>.+)$`, 'i');
const BELONGS = all('(?<what>.+?)\\s+(?:(?:go(?:es)?|comes?|fits?|belongs?)\\s+under|belongs?\\s+(?:to|in|with)|(?:go(?:es)?|fits?)\\s+(?:to|in|with|on)(?=.*\\sbranch\\W*$))\\s+(?:the\\s+)?(?<where>.+?)(?:\\s+(?:branch|part))?');
const WHO = /^(?:i|you|we|they|he|she|it|this|that|these|those|what|who|which|there|be|don['’]?t|let['’]?s)\b/i; // begins a sentence, not an idea
/** "Add another branch" is often heard as "at another branch". */
const mendAdd = (text) => text.replace(/^(\W*(?:(?:okay|ok|and|so|now|then)[\s,.]+)*)(?:at|had|ad|adds?|edit|as)\s+(?=(?:another|a\s+new|one\s+more|more)\s+(?:main\s+)?(?:branch|idea|box|one)\b)/i, '$1add ');

/** Where the next ideas of a mind map go, or an idea for a branch that is named. @returns {object|null} {do: 'into', what: string | null} | {do: 'add', what, to?, top?} */
function readBranch(text, { named, isTitle, busy, finished }) {
  let match;
  if (busy && ANOTHER_IDEA.test(text)) return { do: 'listen' };
  if (ANOTHER.test(text) && (busy || /\bbranch\b/i.test(text))) return { do: 'into', what: null, fresh: true };
  if ((match = text.match(NEW_BRANCH))) return { do: 'add', what: listOf(match.groups.what), top: true };
  if (busy || AGAIN.test(text)) for (match of [text.match(BRANCH), text.match(INTO), text.match(NOW)].filter(Boolean)) {
    const what = clean(match.groups.what);
    if (named(what)) return { do: 'into', what };
    if (MIDDLE.test(what) && (busy || /\bmain\b/i.test(what))) return { do: 'into', what: null };
  }
  if ((match = (busy || finished) && text.match(BELONGS)) && named(match.groups.where) && match.groups.what.split(/\s+/).length <= 6 && !/\?\s*$/.test(text) && !WHO.test(match.groups.what) && !isTitle(match.groups.what)) return { do: 'add', what: listOf(match.groups.what), to: clean(match.groups.where) };
  // "Under habitat, ponds and lakes": the longest name that is on the map, and then the ideas.
  if ((match = (busy || finished) && text.match(UNDER)) && !/\?\s*$/.test(text)) {
    const words = match.groups.rest.split(/\s+/);
    for (let count = Math.min(5, words.length - 1); count > 0; count -= 1) {
      const where = clean(words.slice(0, count).join(' ')), rest = words.slice(count).join(' ').replace(/^(?:add|write|put|we\s+have|there\s+(?:is|are)|branch|we\s+can\s+(?:say|add|write))[\s,:]+/i, '');
      if (named(where) && rest && !WHO.test(rest) && rest.split(/\s+/).length <= 9) return { do: 'add', what: listOf(rest), to: where };
    }
  }
  return null;
}

const clean = (text) => text.trim().replace(/^["“'‘]+|["”'’.,!?\s]+$/g, '').replace(/^(?:the\s+(?:topic|word|idea)\s+)/i, '');
const listOf = (text) => clean(text).split(/\s*,\s*(?:and\s+|then\s+)?|\s+and\s+(?:also\s+)?/i).map((one) => clean(one).replace(/^(?:the|a|an|some|also|maybe)\s+(?=\S)/i, '')).filter(Boolean);

/**
 * @param {string} text
 * @param {{open: boolean, busy: boolean, has: (text: string) => boolean}} board Whether a board is on the screen, whether the
 *   teacher is explaining or brainstorming, and whether some words are on it.
 * @returns {object|null} {do: 'start' | 'explain' | 'stop' | 'turn' | 'show' | ...}
 */
export function readBoardTalk(text, { open = false, only = false, photos = false, finished = false, busy = false, map = false, spoken = false, has = () => false, named = has, isTitle = () => false, isInstruction = () => false } = {}) {
  let match;
  if (open) text = mendAdd(text);
  if (spoken && isPlan(text)) return null;
  if (busy && BACK.test(text)) return { do: open ? 'close' : 'stop' };
  if (busy && STOP.test(text)) return { do: 'stop' };
  if (open && map && !isInstruction(text) && (match = readBranch(text, { named, isTitle, busy, finished }))) return match;
  if (!busy && (match = readContinue(text, { open, finished }))) return match;
  if ((match = text.match(TURN)) && open) return { do: 'turn', kind: kindOf(match.groups.kind) };
  if ((open || busy) && (match = text.match(TOPIC))) {
    const { to, to2, to3, to4 } = match.groups, name = clean(to ?? to2 ?? to3 ?? to4 ?? '').replace(/^(?:now|please|again|first)$/i, '');
    if (!(spoken && /\b(?:your?|sentences?|paragraphs?|passage|homework|very|not|what|important|interesting|hard|easy|off|out|a\s+day)\b/i.test(name)) && !NO_TOPIC.test(name) && name.split(/\s+/).length <= 10) return { do: 'retitle', ...(name && { to: name }) };
  }
  // "Cycle" alone may be an idea for the mind map that is being made.
  if (open && !(busy && map && !/\s/.test(clean(text))) && (match = readKind(text, { explaining: busy && !map }))) return { do: 'turn', kind: match };
  if ((match = readDrawing(text))) return { do: 'explain', said: '', ...match };
  if ((match = text.match(BRAINSTORM)) && !SCHOOL.test(match.groups.topic ?? '')) return { do: 'start', kind: 'map', brainstorm: true, topic: clean(match.groups.topic ?? '') };
  if ((match = text.match(START) ?? text.match(NAMED) ?? text.match(WANT)) && !CLASSWORK.test(match.groups.topic ?? '') && !(!match.groups.topic && /\b(?:open|show|have)\b/i.test(text))) return { do: 'start', kind: kindOf(match.groups.kind), topic: clean(match.groups.topic ?? '') };
  if ((match = text.match(COMPARE)) && !SCHOOL.test(text) && [match.groups.a, match.groups.b].every((side) => side.split(/\s+/).length <= 4 && !/^(?:it|this|that|them|these|those)$/i.test(side))) return { do: 'start', kind: 'compare', topic: '', sides: [match.groups.a, match.groups.b].map((side) => clean(side).replace(/^(?:the|a|an)\s+/i, '')) };
  // "We're going to draw a mind map about frogs" is no explanation.
  if ((match = text.match(EXPLAIN)) && /\bdraw\s+(?:you\s+)?(?:an?|another|the|our)\b/i.test(text)) { const drawn = readBoardTalk(text.slice(text.search(/\bdraw\b/i)), { open, busy, map, spoken, has, named }); if (drawn?.do === 'start') return drawn; }
  if ((match = text.match(EXPLAIN)) && !(spoken && NOT_EXAMPLE.test(match.groups.topic ?? match.groups.topic2 ?? (match.groups.body ? '' : match.groups.rest.split(/[.!?]/)[0])))) {
    const { topic, topic2, body, rest } = match.groups;
    return { do: 'explain', ...readTopic((topic ?? topic2 ?? '').replace(/^\s*(?:about\s+)?/i, '').replace(/^(?:with\s+)?(?:an?|this|another|one\s+more)\s+example$/i, '').replace(/^(?:to\s+you\s+)?(?:something|(?:an)?other\s+(?:one|thing|idea)|one\s+(?:more\s+)?thing|a\s+new\s+(?:one|thing|idea))(?:\s+(?:else|new|different|now))*$/i, '')), said: body ? `${/imagine/i.test(body) ? 'Imagine ' : ''}${rest}`.trim() : rest.trim() };
  }
  if (SHOW.test(text)) return { do: 'show' };
  if (open && photos && (match = readSwap(text))) return match;
  const picture = text.match(PICTURE);
  if (picture && (open || /^\W*(?:\w+[\s,]+){0,3}?(?:add|put|draw)\b/i.test(text)) && !PDF_WORDS.test(text) && !(spoken && SCHOOL.test(text))) return { do: 'picture', of: clean(picture.groups.what), ...(picture.groups.where && !PLACE.test(picture.groups.where) && { on: clean(picture.groups.where) }) };
  if (!open) return null;
  if (photos && (match = readUnpicture(text))) return match;
  if (DELETE.test(text)) return { do: 'delete' };
  if (CLOSE.test(text)) return { do: 'close' };
  if (FULL.test(text)) return { do: 'size', full: true };
  if (HALF.test(text)) return { do: 'size', full: false };
  if (only && WHOLE.test(text)) return { do: 'whole' };
  if (HIDE_ALL.test(text)) return { do: 'hide' };
  if (SHOW_ALL.test(text)) return { do: 'reveal' };
  // "In home cooking, what was the first one? Can you tell me? That's right. Show the next one."
  const [final, ...earlier] = text.trim().split(/(?<=[.!?])\s+/).reverse();
  const before = earlier.reverse().join(' ');
  if (spoken && before && !isInstruction(before) && !readBoardTalk(before, { open, photos, busy, spoken, has }) && /\b(?:show|reveal|uncover)\b/i.test(final) && SHOW_NEXT.test(final)) return readBoardTalk(final, { open, photos, busy, spoken, has });
  if (SHOW_NEXT.test(text) && !(spoken && /^\W*(?:(?:okay|ok|so|and|now|then|the|well|alright|right|good|great)[\s,.]+)*(?:next|first)\W*$/i.test(text))) return { do: 'next', ...(/\b(?:it|that\s+one|the\s+answer)\W*(?:please|now)?\W*$/i.test(text) && { asked: true }) };
  if (PDF_WORDS.test(text)) return null;
  // "Focus on the reasons" is about the page.
  if ((match = text.match(ONLY)) && named(match.groups.what) && !(/^\W*(?:\w+[\s,]+){0,4}?(?:focus|zoom)\b/i.test(text) && PASSAGE.test(clean(match.groups.what)))) return { do: 'only', what: clean(match.groups.what) };
  if ((match = text.match(HIDE)) && has(match.groups.what)) return { do: 'hide', what: clean(match.groups.what) };
  if ((match = text.match(REVEAL)) && has(match.groups.what)) return { do: 'reveal', what: clean(match.groups.what) };
  if ((match = text.match(REMOVE)) && has(match.groups.what)) return { do: 'remove', what: clean(match.groups.what) };
  if ((match = text.match(RENAME)) && has(match.groups.what)) return { do: 'rename', what: clean(match.groups.what), to: clean(match.groups.to) };
  if ((match = text.match(ADD_TO)) && has(match.groups.where)) return { do: 'add', what: listOf(match.groups.what), to: clean(match.groups.where) };
  if ((match = text.match(ADD))) {
    const { what, where } = match.groups;
    // "Put your phones away" and "we have five minutes left" are no ideas for the board.
    if (/^(?:it|that|this|them|these|those)(?:\s+(?:down|away|back|up))?$/i.test(clean(what))) return null;
    if (spoken && (SCHOOL.test(text) || !(/\b(?:add|include|another\s+(?:one|idea)\s+is)\b/i.test(text) || (where && (/^(?:board|(?:mind\s*)?map|list|diagram|timeline|web|chart|middle|centre|center)$/i.test(clean(where)) || has(where)))))) return null;
    if (!where || PLACE.test(clean(where))) return { do: 'add', what: listOf(what) };
    if (has(where)) return { do: 'add', what: listOf(what), to: clean(where) };
    return { do: 'add', what: listOf(text.slice(text.search(/\b(?:add|write|put|include|have|is)\b/i)).replace(/^\w+\s+/, '')) };
  }
  return null;
}

/**
 * "Continue the mind map about frogs. They also eat worms." Words that name no drawing count only just after one was finished.
 * @returns {{do: 'continue', topic: string, explain: boolean, said: string} | null}
 */
export function readContinue(text, { open = false, finished = false } = {}) {
  const end = text.search(/[.!?,:]\s+\S/) + 1;
  for (const [words, said] of [[text, ''], ...(end ? [[text.slice(0, end), text.slice(end).trim()]] : [])]) {
    const match = words.match(CONTINUE);
    if (match ? (open && !/\byour\b/i.test(words)) || new RegExp(BOARD, 'i').test(words) : open && finished && MORE.test(words) && !isManaging(said) && !/^\p{Lu}\p{Ll}+\W*$/u.test(said) && !/\b(?:read|page|paragraph|line|question|book|your|you)\b/i.test(said) && !/^\W*wait\W*$/i.test(text)) {
      return { do: 'continue', topic: clean(match?.groups.topic ?? ''), explain: /\bexpla|\bexample\b/i.test(words), said };
    }
  }
  return null;
}

/** "Let me explain why rivers flood", said while another explanation is still being drawn: a new drawing. "Let me explain why", "... that", "... the next step" and "imagine..." go on. */
export const isNewExplanation = (text, { topic = '' } = {}) => /^\W*(?:(?:okay|ok|now|and|so|then|well|alright|right|everyone|class|listen|good|great)[\s,.]+)*(?:let\s+me|i[’']?ll|i\s+will|i[’']?m\s+going\s+to|i\s+want\s+to|i[’']?d\s+like\s+to|we[’']?re\s+going\s+to)\s+(?:try\s+to\s+)?(?:explain|draw|show\s+you)\b/i.test(text)
  && !/\b(?:explain|draw|show\s+you)\s+(?:(?:to\s+)?you\s+)?(?:it|this|that)\b/i.test(text)
  && !/^(?:more\b.*|further|again|why|how|what|better|(?:a|some)\s+(?:bit|little|more)\b.*|in\s+.*|with\s+.*|another\s+(?:way|reason|step|part|cause|example)\b.*|(?:the\s+)?(?:next|other|last|final|first|second|third)\s+(?:step|part|reason|one|thing|idea|cause|effect|stage|point|example)\b.*|what\s+(?:happens|comes)\s+(?:next|then|after|now)\b.*|.*\b(?:this|that|these|those)\b.*|.*\bit\b(?!\s+(?:rains|snows|gets|is)\b).*)$/i.test(topic);

/** "That's it", at the end of an explanation. */
export const isStop = (text) => /^\W*(?:(?:okay|ok|so|and|well|right|alright)[\s,.]+)*that['’]?s\s+(?:it|all)\W*$/i.test(text);

/** Which box a question is about: "under eating out, what was the second argument?" is box 1 of side 1. Null if it names none. */
export function readQuestion(text, { sides = [], items }) {
  const [, nth] = text.match(/\b(first|second|third|fourth|fifth|last)\b(?=[^.!?]*\?)/i) ?? [];
  if (!nth) return null;
  const words = (name) => name.toLowerCase().match(/\p{L}{3,}/gu) ?? [];
  const said = words(text);
  const named = sides.map((side, i) => ({ i, share: words(side).filter((word) => said.includes(word)).length })).filter(({ share }) => share).sort((a, b) => b.share - a.share);
  if (sides.length && (!named.length || named[1]?.share === named[0].share)) return null;
  const all = items.map((item, i) => i).filter((i) => !sides.length || items[i].side === named[0].i);
  return (/last/i.test(nth) ? all.at(-1) : all[['first', 'second', 'third', 'fourth', 'fifth'].indexOf(nth.toLowerCase())]) ?? null;
}

const COUNTING = /^\W*(?:first(?:ly|\s+of\s+all)?|second(?:ly)?|third(?:ly)?|next|then|also|finally|lastly|in\s+addition|another\s+(?:one|idea|thing)\s+is(?:\s+that)?)\b[\s,:]*/i;
/**
 * Whole sentences as ideas for a mind map, each made short: "First, in a game, you are the hero." gives "You are the hero".
 * @param {{read?: boolean}} [how] `read`: the words are printed on the page. Otherwise only "First, ..." and the like are ideas, because teachers also just talk.
 */
export function sentenceIdeas(text, { read = false } = {}) {
  const sentences = text.split(/(?<=[.!?])\s+/).filter((sentence) => /\p{L}/u.test(sentence) && !/\?\W*$/.test(sentence));
  if (!read && (sentences.length !== 1 || !/^\W*(?:(?:first|second|third|fourth)(?:ly)?,|another\s+(?:one|idea|thing)\s+is)/i.test(text) || isManaging(text) || text.split(/\s+/).length > 16 || /^\W*\w+,\s+(?:talk|think|look|ask|read|draw|make|find|choose|check|get|go|take|put|sit|stand|raise|work|discuss|share|tell|show|come|try|start|stop|circle|underline|highlight)\b|\b(?:i|i[’']ll|your|students?|everyone|everybody|partner|teacher|page|book|question|turn|open|write|listen|homework|let[’']?s|please|we)\b/i.test(text))) return null;
  const ideas = sentences.map((sentence) => {
    let words = clean(sentence).replace(COUNTING, '').replace(/^(?:(?:in|on|at|with|for|during|after|before|when|if|because\s+of)\s[^,]{2,40}|for\s+example|however|so|and|but),\s*/i, '');
    const cut = words.search(/,\s|\s+(?:because|so\s+that|which|although|while|and\s+(?:you|they|we|it|he|she|i)|but)\s/i);
    if (cut > 0 && words.slice(0, cut).split(/\s+/).length >= 3 && words.split(/\s+/).length > 7) words = words.slice(0, cut);
    return clean(words);
  }).filter((words) => { const count = words.split(/\s+/).length; return count >= 2 && count <= 14; });
  return ideas.length ? ideas.slice(0, 5) : null;
}

/** While brainstorming, a short answer that the teacher repeats, such as "Good, they eat insects." Null for other talk. */
export function readIdea(text) {
  if (isManaging(text) || /^\W*(?:exactly|really|correct|interesting|(?:that|it)(?:['’]s|\s+is)\s+(?:so\s+|very\s+)?(?:funny|right|true|good|great|correct|interesting|wrong|nice))\W*$/i.test(text)) return null;
  const idea = clean(text.replace(/^\W*(?:(?:okay|ok|good|great|yes|yeah|right|nice|excellent|very good|well done|perfect|and|so|also|maybe|um+|uh+|that'?s right|good (?:idea|job|one)|anything else|what else)[\s,.!?]+)+/i, ''));
  // "Good, Minsu." A capital letter after praise is a name.
  if (idea !== clean(text) && /^\p{Lu}[\p{Ll}]+$/u.test(idea) && /[,\s]\s*\p{Lu}\p{Ll}+\W*$/u.test(text) && !/[.!?]\s*\p{Lu}\p{Ll}+\W*$/u.test(text)) return null;
  const words = idea.split(/\s+/).length;
  if (!idea || words > 6 || /\b(?:sit|stop|down|listen|quiet|everyone|job|please|look|page|book|turn|open|your|you)\b/i.test(idea) || /\?\s*$/.test(text) || /^(?:okay|ok|good|great|yes|yeah|yep|no|right|nice|excellent|very good|well done|perfect|thank(?:s| you)|what else|anything else|anyone|who|what|where|when|why|how|raise|sit|stop|listen|look|wait|quiet|shh|come on|one more|more|next|i|you|we|let'?s|please|be|don'?t|do|can|could|is|are|does|hello|hi|bye|sorry|again|hmm+|any(?:body|one)|some(?:body|one)|good (?:job|idea|one))\b/i.test(idea)) return null;
  const short = idea.replace(/^(?:they|it|he|she)(?:['’](?:re|s|ve)\s+|\s+)(?:is\s+|are\s+|has\s+|have\s+)?(?=\S)/i, '');
  const list = listOf(short);
  return list.every((one) => one.split(/\s+/).length <= 2) ? list : [short];
}
