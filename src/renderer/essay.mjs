// Understands the names teachers use for the parts of an essay: "body paragraph 2", "the conclusion",
// "the topic sentences", "the hook". Each becomes a place that is found by counting.

import { NUMBER, ORDINALS, toNumber } from './numbers.mjs';

const CONCLUDES = /^\W*(?:in\s+(?:conclusion|summary|short|the\s+end|general)|to\s+(?:conclude|sum\s+up|summari[sz]e)|overall|finally|all\s+in\s+all|as\s+you\s+can\s+see|for\s+(?:all\s+)?these\s+reasons|in\s+my\s+opinion|therefore|clearly|after\s+all|both\s+(?:sides|choices|options|ways)|now\s+you)\b/i;
const CONTINUES = /^\W*(?:on\s+the\s+(?:one|other)\s+hand|first|second|third|firstly|secondly|thirdly|next|another|however|moreover|furthermore|in\s+addition|additionally|also|besides|similarly|in\s+contrast|by\s+contrast|one\s+(?:reason|advantage|benefit|problem)|some\s+(?:people|students)|other\s+(?:people|students)|others)\b/i;

/** Which paragraphs are the body and the conclusion, as places in `blocks`. The first one is the introduction. */
export function essayParts(text, blocks) {
  const last = blocks.length - 1;
  if (last < 1) return { body: last < 0 ? [] : [0], conclusion: null };
  const words = text.slice(blocks[last].start, blocks[last].end);
  const conclusion = CONCLUDES.test(words) || (last >= 2 && !CONTINUES.test(words)) ? last : null;
  return { body: blocks.map((_, i) => i).slice(1, conclusion ?? undefined), conclusion };
}

const NTH = `(?:${ORDINALS.join('|')}|last|final|\\d+(?:st|nd|rd|th))`;
const indexOf = (nth, count) => (/^(?:last|final)$/i.test(nth) ? count - 1 : /^\d/.test(nth) ? parseInt(nth, 10) - 1 : ORDINALS.indexOf(nth.toLowerCase()));
const PARAGRAPH = `(?:paragraphs?\\s+${NUMBER}(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+)${NUMBER})*|(?:${NTH})\\s+paragraph)`;
const PART = /\b(?:body|bodies|intro|introduction|introductory|opening\s+paragraph|conclusion|concluding|closing\s+(?:paragraph|sentence)|topic\s+sentences?|hook|thesis)\b/i;
const listOf = (numbers) => { const names = numbers.map((i) => i + 1); return names.length > 1 ? `paragraphs ${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : `paragraph ${names[0]}`; };

/**
 * @param {string} input What was said.
 * @param {() => {parts: object, here: number|null}} look The parts of the page, and the paragraph marked last.
 * @returns {{text: string, message?: string}} The same words with the parts counted: "the hook" is "the first sentence of paragraph 1".
 */
export function nameParts(input, look) {
  if (!PART.test(input) || /["“”]/.test(input)) return { text: input };
  const { parts: { body, conclusion }, count, here, first = 0 } = look();
  const opening = `paragraph ${first + 1}`;
  if (!count) return { text: input };
  let message;
  const missing = (what) => { message ??= `I couldn't find ${what} on this page.`; return 'paragraph 99'; };
  const bodyAt = (i) => (body[i] === undefined ? missing(body.length ? `body paragraph ${i + 1}: there ${body.length === 1 ? 'is only 1' : `are only ${body.length}`}` : 'a body paragraph') : `paragraph ${body[i] + 1}`);
  // "One and two" or "second and third", each as a body paragraph
  const several = (numbers) => { const gone = numbers.find((i) => body[i] === undefined); return gone !== undefined ? bodyAt(gone) : listOf(numbers.map((i) => body[i])); };
  const replace = (text, pattern, by) => text.replace(new RegExp(pattern, 'gi'), (...all) => by(all.at(-1)));
  let text = input.replace(/\bbody\s+(paragraph\s+)?(?:won|wan)\b/gi, 'body $1one').replace(/\bbody\s+(paragraph\s+)?(?:to|too)(?=\s*(?:[.,!?]|$))/gi, 'body $1two').replace(/\bbody\s+(paragraph\s+)?for(?=\s*(?:[.,!?]|$))/gi, 'body $1four');
  text = replace(text, `\\b(?:the\\s+)?(?<nths>${NTH}(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+)(?:the\\s+)?${NTH})*)\\s+body(?:\\s+paragraphs?)?\\b`, ({ nths }) => several(nths.match(new RegExp(NTH, 'gi')).map((nth) => indexOf(nth, body.length))));
  text = replace(text, `\\b(?:the\\s+)?body\\s+(?:paragraphs?\\s+)?(?:numbers?\\s+)?(?<ns>${NUMBER}(?:(?:\\s*,\\s*(?:and\\s+)?|\\s+and\\s+)${NUMBER})*)`, ({ ns }) => several(ns.match(new RegExp(NUMBER, 'gi')).map((n) => toNumber(n) - 1)));
  text = replace(text, '\\b(?:(?:all|each|every|both)\\s+(?:of\\s+)?)?(?:the\\s+)?body(?:\\s+paragraphs?|(?=\\s*(?:[.,!?]|$|of\\s+the\\s+essay|in\\s+(?:red|blue|green|yellow|pink|orange|purple))))(?:\\s+of\\s+the\\s+(?:essay|passage|text))?', () => (body.length ? listOf(body) : missing('a body paragraph')));
  text = replace(text, '\\b(?:the\\s+)?(?:intro(?:duction|ductory)?(?:\\s+paragraph)?|opening\\s+paragraph)\\b', () => opening);
  text = replace(text, '(?<!\\bin\\s)\\b(?:the\\s+)?(?:conclusion(?:\\s+paragraph)?|(?:concluding|closing)\\s+paragraph)\\b', () => (conclusion === null ? missing('a conclusion') : `paragraph ${conclusion + 1}`));
  text = replace(text, '\\b(?:the\\s+)?hook\\b(?:\\s+sentence)?', () => `the first sentence of ${opening}`);
  text = replace(text, '\\b(?:the\\s+)?thesis(?:\\s+(?:statement|sentence))?\\b(?:\\s+(?:of|in)\\s+paragraph\\s+\\d+)?', () => `the last sentence of ${opening}`);
  for (const [name, place] of [['topic', 'first'], ['(?:concluding|closing)', 'last']]) {
    const all = body.length ? body : [first];
    const one = here !== null && here !== undefined ? here : all[0];
    text = replace(text, `\\b(?:(?:at|in|for|on|of)\\s+)?(?:the\\s+)?(?<where>${PARAGRAPH})(?:['’]s)?[\\s,]+(?:(?:the|its)\\s+)?${name}\\s+sentence\\b`, ({ where }) => `the ${place} sentence of ${where}`);
    text = replace(text, `\\b(?:(?<each>all|each|every)\\s+(?:of\\s+)?)?(?:the\\s+)?(?:(?<nth>${NTH})\\s+)?${name}\\s+(?<many>sentences?)(?<of>\\s+(?:of|in|from|for|on)\\s+(?:the\\s+)?(?:(?<where>${PARAGRAPH})|(?:(?<every>each|every|all(?:\\s+the)?)\\s+)?(?:paragraphs?|body|essay|passage|text|page(?!\\s+${NUMBER})|(?<this>(?:this|that)\\s+paragraph))\\b))?`, ({ each, nth, many, where, every }) => {
      if (where) return `the ${place} sentence of ${where}`;
      if (nth) { const at = all[indexOf(nth, all.length)]; return at === undefined ? missing(`${all.length < 2 ? 'more than one' : `more than ${all.length}`} topic sentences`) : `the ${place} sentence of paragraph ${at + 1}`; }
      return `the ${place} sentence of ${each || every || /s$/i.test(many) ? listOf(all) : `paragraph ${one + 1}`}`;
    });
  }
  return message ? { text, message } : { text };
}

const THERE = `(?:(?:at|in|from|on|of)\\s+)?(?:the\\s+)?(?<where>${PARAGRAPH})`;
const WHOLE = /^(?:absolutely\s+)?(?:everything|(?:all|the\s+whole)(?:\s+(?:of\s+)?(?:it|that|this|thing|paragraph|text|words))?)(?:\s+(?:in|inside|of)(?:\s+(?:it|that|there))?)?$/i;
const LATER = /\b(?:highlight\w*|underlin\w*|circle|cross|remove|delete|undo|erase|go|turn|open|show|make|write|add|put|look|find|read|tell|give|start|stop|what|who|why|how|please|now|next|again|also|too|here|thanks?|thank|well|okay|ok|class|everyone|everybody|guys|quickly|slowly|carefully|instead|only|first|start|page)\b/i;
const ONLY_COLOR = /^(?:(?:in|with|light|dark|bright)\s+)*(?:yellow|green|blue|pink|orange|red|purple|black|gr[ae]y|brown)$/i;
/**
 * "Underline (at) the second paragraph the transition words" is "underline the transition words in the second paragraph",
 * and "in the third paragraph, highlight everything" is "highlight the third paragraph".
 */
export function placeLast(text) {
  const unit = `(?:the\\s+)?(?:(?:${NTH}|${NUMBER})\\s+(?:${NUMBER}\\s+)?)?(?:lines?|sentences?|paragraphs?)\\b`;
  // Only a few words, said in the same breath: never a second instruction, a page, a colour or "also".
  let moved = text.replace(new RegExp(`\\b(?<verb>highlight|underline|circle)s?\\s+${THERE}(?:['’]s)?[\\s,:]+(?!(?:and|to|through|until|or|but|then|that|this|it|which|where|when|about|because|is|was|has|of|from|at|for|with|by|as|if|on|in)\\b|${unit})(?<what>[^\\s.!?;][^.!?;]*?)(?<end>[\\s.!?]*)$`, 'i'), (all, ...rest) => {
    const { verb, where, what, end } = rest.at(-1);
    if (what.split(/\s+/).length > 6 || LATER.test(what) || ONLY_COLOR.test(what)) return all;
    return `${verb} ${what} in ${/^paragraph/i.test(where) ? '' : 'the '}${where}${end}`;
  });
  moved = moved.replace(new RegExp(`^${THERE}[\\s,.:]+(?=(?:highlight|underline|circle)\\b.*\\bin\\s+(?:the\\s+)?\\k<where>[\\s.!?]*$)`, 'i'), '');
  moved = moved.replace(new RegExp(`\\b(?<verb>highlight|underline|circle)s?\\s+(?<what>\\S.*?)\\s+(?:in|of)\\s+(?:the\\s+)?(?<where>${PARAGRAPH})(?<end>[\\s.!?]*)$`, 'i'), (all, ...rest) => { const { verb, what, where, end } = rest.at(-1); return WHOLE.test(what.trim()) ? `${verb} ${where}${end}` : all; });
  return moved.replace(new RegExp(`^(?<lead>.*?)${THERE}[\\s,.:]+(?:(?:and|please|can\\s+you|let['’]?s|now)\\s+)*(?<verb>highlight|underline|circle)s?\\s+(?<what>[^.!?]+?)(?<end>[\\s.!?]*)$`, 'i'), (all, ...rest) => { const { lead, where, verb, what, end } = rest.at(-1); return WHOLE.test(what.trim()) ? `${lead}${verb} ${where}${end}` : all; });
}
