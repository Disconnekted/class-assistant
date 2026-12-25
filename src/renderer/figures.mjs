// Writes the numbers in some words as figures: "nineteen fifty" is 1950, "twenty-five" 25, "one hundred" 100, "1,000" 1000.

const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const WORD = `(?:${[...ONES.slice().reverse(), ...TENS, 'hundred', 'thousand', 'million'].join('|')})`;
const RUN = new RegExp(`\\b${WORD}(?:(?:[\\s-]+|\\s+and\\s+)${WORD})*\\b`, 'gi');

function valueOf(run) {
  const parts = run.toLowerCase().split(/[\s-]+/).filter((word) => word !== 'and');
  const small = []; // numbers below 100, and the big words between them
  for (const word of parts) {
    if (/^(?:hundred|thousand|million)$/.test(word)) { small.push(word); continue; }
    const ten = TENS.indexOf(word), one = ONES.indexOf(word), before = small.at(-1);
    if (ten >= 0) small.push((ten + 2) * 10);
    else if (one > 0 && one < 10 && typeof before === 'number' && before >= 20 && before % 10 === 0) small[small.length - 1] = before + one;
    else small.push(one);
  }
  if (small.length === 2 && small.every((n) => typeof n === 'number') && small[0] >= 10 && small[0] <= 20 && small[1] >= 10) return String(small[0] * 100 + small[1]); // a year
  if (!small.some((n) => typeof n === 'string')) return small.join(' ');
  let total = 0, part = 0;
  for (const n of small) {
    if (n === 'hundred') part = (part || 1) * 100;
    else if (n === 'thousand' || n === 'million') { total += (part || 1) * (n === 'million' ? 1e6 : 1000); part = 0; } else part += n;
  }
  return String(total + part);
}

export const inFigures = (text) => text.replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/\b(\d+)(?:st|nd|rd|th|s)\b/gi, '$1').replace(RUN, (run) => (/^(?:one|thousand|hundred|million)$/i.test(run) ? run : valueOf(run)));
