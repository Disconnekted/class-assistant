// Numbers as people say them.
const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SMALL = `(?:(?:${TENS.join('|')})(?:[\\s-](?:${ONES.slice(1, 10).join('|')}))?|${ONES.slice(1).reverse().join('|')})`;
export const NUMBER = `(?:\\d+|(?:(?:a|${ONES.slice(1, 10).join('|')})\\s)?hundred(?:\\s(?:and\\s)?${SMALL})?|${SMALL})\\b`;
export const ORDINALS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];
export const ORDINAL = `(?:${ORDINALS.join('|')}|last)`;

export function toNumber(text) {
  if (/^\d+$/.test(text)) return Number(text);
  let total = 0;
  for (const word of text.toLowerCase().split(/[\s-]+/)) {
    if (word === 'hundred') total = (total || 1) * 100;
    else if (ONES.includes(word)) total += ONES.indexOf(word);
    else if (TENS.includes(word)) total += (TENS.indexOf(word) + 2) * 10;
  }
  return total;
}
