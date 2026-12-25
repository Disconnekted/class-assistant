// Hears how the pages should be shown: "show pages 12 and 14 together", "put page 9 next to this page", "back to one page".

import { NUMBER, toNumber } from './numbers.mjs';

const POLITE = '(?:(?:okay|ok|now|and|so|then|please|everyone|everybody|class|can\\s+(?:you|we)|could\\s+(?:you|we)|let\\s+(?:me|us)|let[\'’]?s|i\\s+want\\s+(?:you\\s+)?to|we\\s+(?:can|will|need\\s+to)|also|again)[\\s,]+)*';
const SHOW = '(?:show(?:\\s+(?:me|us|them|everyone))?|open(?:\\s+up)?|put(?:\\s+up)?|display|compare|see|view|have|bring\\s+up|look(?:ing)?(?:\\s+back)?\\s+at|place)';
const ONE = `(?:(?:the\\s+)?pages?\\s+(?:numbers?\\s+)?)?(?:${NUMBER}|(?:this|that|the\\s+(?:current|next|previous|last|same))(?:\\s+(?:page|one))?)`;
const LINK = '(?:\\s*,\\s*(?:and\\s+)?|\\s+(?:and|with|to|through|plus|next\\s+to|beside|alongside|by|against|or)\\s+(?:also\\s+)?)';
const TOGETHER = '(?:(?:both\\s+)?(?:side\\s+by\\s+side|together|next\\s+to\\s+each\\s+other|beside\\s+each\\s+other|at\\s+the\\s+same\\s+time|at\\s+once|on\\s+(?:one|the\\s+same|the)\\s+screen))';
const END = '[\\s,.!?]*(?:please|now|everyone|for\\s+(?:me|us|a\\s+(?:second|minute|moment)))?[\\s.!?]*$';
const all = (body) => new RegExp(`^\\W*${POLITE}${body}${END}`, 'i');

const SEVERAL = all(`(?<show>${SHOW}\\s+)?(?:both\\s+|the\\s+)?(?<list>pages?\\s+${ONE}(?:${LINK}${ONE})+|${ONE}(?:${LINK}${ONE})*${LINK}page\\s+${NUMBER})(?<together>\\s+${TOGETHER})?`);
const ADD = all(`(?:(?:add|keep|include)\\s+(?<first>page\\s+${NUMBER})(?:\\s+(?:too|as\\s+well|here|open|on\\s+the\\s+screen|to\\s+(?:the\\s+screen|this|these|it)|next\\s+to\\s+(?:it|this|these)))?|also\\s+${SHOW}\\s+(?<second>page\\s+${NUMBER})|${SHOW}\\s+(?<third>page\\s+${NUMBER})\\s+(?:too|as\\s+well|beside\\s+(?:it|this|these)|next\\s+to\\s+(?:it|this|these)|on\\s+the\\s+(?:right|other\\s+side)))`);
const TWO = all(`(?:${SHOW}\\s+)?(?:(?:the\\s+|these\\s+)?(?:next\\s+)?(?<count>two|2|three|3)\\s+pages(?:\\s+(?:${TOGETHER.slice(3, -1)}|at\\s+a\\s+time))?|(?:(?:the\\s+)?pages\\s+|it\\s+|them\\s+)?side\\s+by\\s+side(?:\\s+view)?)`);
const SINGLE = all(`(?:(?:go\\s+)?back\\s+to\\s+(?:one|a\\s+single|the\\s+normal|normal)\\s+(?:page|view)|(?:${SHOW}\\s+)?(?:only\\s+|just\\s+)?(?:one|a\\s+single|single)\\s+page(?:\\s+(?:at\\s+a\\s+time|view|only|again))?|(?:stop|close|end|leave)\\s+(?:the\\s+)?side\\s+by\\s+side(?:\\s+view)?)`);
const ONLY = all(`(?:(?:${SHOW}\\s+)?(?:just|only)\\s+(?<one>page\\s+${NUMBER}|this\\s+(?:page|one))|${SHOW}\\s+(?<two>page\\s+${NUMBER}|this\\s+(?:page|one))\\s+(?:only|alone|by\\s+itself|on\\s+its\\s+own))`);
const CLOSE = all(`(?:close|hide|remove|take\\s+away|put\\s+away|get\\s+rid\\s+of)\\s+(?<page>page\\s+${NUMBER}|(?:this|that|the\\s+other)\\s+page)`);
const PLAIN = all(`${SHOW}\\s+page\\s+(?<page>${NUMBER})`);

const pageOf = (text) => {
  const number = text.match(new RegExp(NUMBER, 'i'))?.[0];
  return number ? toNumber(number) : /next/i.test(text) ? 'next' : /previous|last/i.test(text) ? 'previous' : /other/i.test(text) ? 'other' : 'here';
};

/**
 * @returns {object|null} {action: 'together', pages, add?} with pages as numbers, 'here', 'next' or 'previous';
 *   {action: 'apart', page?} for one page; {action: 'apart', close} to stop showing one of them.
 */
export function readLayout(text, { spoken = false } = {}) {
  let match;
  if (spoken && /^\W*(?:the\s+|next\s+)*(?:two|three|one|a\s+single|\d)\s+pages?\W*$/i.test(text)) return null; // an answer to a question, not a wish
  if ((match = text.match(ADD))) { const { first, second, third } = match.groups; return { action: 'together', add: true, pages: [pageOf(first ?? second ?? third)] }; }
  if ((match = text.match(SEVERAL)) && (match.groups.show || match.groups.together)) {
    const pages = [];
    const parts = match.groups.list.matchAll(new RegExp(`(?<how>^|${LINK})(?<page>${ONE})`, 'gi'));
    for (const { groups: { how, page } } of parts) {
      const number = pageOf(page), from = pages.at(-1);
      if (/\b(?:to|through)\b/i.test(how) && !/next/i.test(how) && number > from) for (let n = from + 1; n < number; n += 1) pages.push(n);
      if (!pages.includes(number)) pages.push(number);
    }
    if (pages.length > 1) return { action: 'together', pages };
  }
  if ((match = text.match(TWO))) return { action: 'together', pages: /three|3/i.test(match.groups.count ?? '') ? ['here', 'next', 'after'] : ['here', 'next'] };
  if (SINGLE.test(text)) return { action: 'apart' };
  if ((match = text.match(ONLY))) return { action: 'apart', page: pageOf(match.groups.one ?? match.groups.two) };
  if ((match = text.match(CLOSE))) return { action: 'apart', close: pageOf(match.groups.page) };
  if ((match = text.match(PLAIN))) return { action: 'page', page: toNumber(match.groups.page) };
  return null;
}

/** "Underline line 2 on the left page" becomes "... on page 12" while pages 12 and 14 are side by side. */
export function nameSides(text, names) {
  if (names.length < 2) return text;
  const of = (side) => (/left|first/i.test(side) ? names[0] : /middle/i.test(side) && names.length > 2 ? names[1] : names.at(-1));
  return text
    .replace(/\b(?:the\s+)?page\s+on\s+the\s+(left|right|middle)(?:[\s-]+(?:hand\s+)?side)?\b/gi, (_, side) => `page ${of(side)}`)
    .replace(/\b(?:the\s+)?(left|right|middle)(?:[\s-]+hand)?(?:[\s-]+side)?\s+page\b/gi, (_, side) => `page ${of(side)}`)
    .replace(/\bon\s+the\s+(left|right)(?:[\s-]+(?:hand[\s-]+)?side)?(?=\s*(?:,|[.!?]?$))/gi, (_, side) => `on page ${of(side)}`);
}
