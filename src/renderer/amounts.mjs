// Finds the numbers in some words that say how much or how many. They are drawn larger, because they say much in little room.
// Years, dates, clock times, page numbers and names such as "World War 2" are not amounts.

const UNITS = 'percent|hours?|minutes?|seconds?|days?|weeks?|months?|years?';
const MEASURES = `${UNITS}|degrees?|met(?:re|er)s?|kilomet(?:re|er)s?|centimet(?:re|er)s?|miles?|km|kg|cm|grams?|kilos?|lit(?:re|er)s?|dollars?|won`;
const NUMBER = '\\d+(?:,\\d{3})*(?:\\.\\d+)?(?:\\s(?:hundred|thousand|million|billion))?';
const THINGS = '(?:[a-z]+\\s){0,2}(?:[a-z]{2,}s|people|children|men|women|fish|sheep|feet|teeth)';
const AMOUNT = new RegExp([
  `(?<![\\p{L}\\d.,:/$€£₩-])(?:[$€£₩]\\s?${NUMBER}|[-−]?(?:${NUMBER}\\s?(?:[-–]|to)\\s?)?${NUMBER}(?:\\s?%|\\s(?:${MEASURES})(?!\\p{L}))`,
  `${NUMBER}(?=\\s${THINGS}(?!\\p{L}))`,
  `(?:two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|a\\shundred)\\s(?:${MEASURES})(?!\\p{L}))`,
].join('|'), 'gu');

/** @returns {{start: number, end: number}[]} */
export const amountsIn = (text) => [...text.matchAll(AMOUNT)].map(({ 0: { length }, index }) => ({ start: index, end: index + length }));
