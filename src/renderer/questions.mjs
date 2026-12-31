// Questions about a passage. The AI model writes them; only those that the passage answers are shown to a class.

import { alike, NOT, stem, wordsOf } from './ai-check.mjs';

const about = (words, others) => words.filter((word) => others.some((other) => alike(stem(word), stem(other)))).length;

const REASON = /\b(?:because|since|so|due|therefore|thus|reasons?|results?|cause[sd]?|makes|made|helps?|that\s+is\s+why)\b/i;

/** The sentence that the answer is in. */
export function bestSentence(question, answer, sentences) {
  const asked = wordsOf(question), said = wordsOf(answer);
  const scores = sentences.map((sentence) => { const words = wordsOf(sentence); return about(said, words) * 2 + about(asked, words) + (sentence.toLowerCase().includes(answer.toLowerCase()) ? 3 : 0); });
  return scores.indexOf(Math.max(...scores));
}

/** @param {{question: string, answer: string}[]} made @param {string[]} sentences @returns {{question, answer, sentence: number}[]} */
export function checkQuestions(made, sentences) {
  const all = wordsOf(sentences.join(' ')), seen = new Set(), kept = [];
  for (const one of Array.isArray(made) ? made : []) {
    const question = String(one?.question ?? '').replace(/\s+/g, ' ').trim(), answer = String(one?.answer ?? '').replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '');
    const said = wordsOf(answer), asked = wordsOf(question);
    if (!/^\p{Lu}.*\?$/u.test(question) || question.split(' ').length > 18 || !said.length || /[_{}<>[\]]/.test(question + answer)) continue;
    if (!/\b(?:who|whose|what|where|when|why|which|how)\b/i.test(question)) continue; // yes or no is not worth asking
    if (seen.has(question.toLowerCase())) continue;
    const known = about(said, all);
    if (said.some((word) => /\d/.test(word) && !all.includes(word)) || known < said.length * 0.7) continue; // it isn't in the passage
    const whole = /\b(?:mostly|mainly) about\b|\bmain idea\b/i.test(question);
    if (!whole && about(asked, all) < Math.min(1, asked.length)) continue;
    if (about(said, asked) === said.length) continue; // the question gives the answer away
    const sentence = bestSentence(question, answer, sentences);
    if (/^why\b/i.test(question) && !REASON.test(`${sentences[sentence]} ${answer}`) && !/^to\s+\p{L}/iu.test(answer)) continue; // the passage gives no reason
    const fresh = said.filter((word) => !about([word], asked)); // "Why did he laugh quietly?" "He laughed quietly."
    if (/^(?:why|how)\b/i.test(question) && !/^how\s+(?:many|much|old|long|far|often|big|tall)\b/i.test(question) && fresh.length < 2) continue;
    if (NOT.test(answer) && !NOT.test(sentences[sentence])) continue;
    seen.add(question.toLowerCase());
    kept.push({ question, answer: answer[0].toUpperCase() + answer.slice(1), sentence });
  }
  return kept;
}

/**
 * Questions with choices. A wrong choice that the passage may say too is left out, and with fewer than two the question is.
 * @param {{question: string, answer: string, wrong: string[]}[]} made @returns {{question, answer, wrong: string[], sentence: number}[]}
 */
export function checkChoices(made, sentences) {
  const list = Array.isArray(made) ? made : [];
  return checkQuestions(list, sentences).flatMap((kept) => {
    const { wrong } = list.find((one) => String(one?.question ?? '').replace(/\s+/g, ' ').trim() === kept.question) ?? {};
    const right = wordsOf(kept.answer), asked = wordsOf(kept.question), text = sentences[kept.sentence].toLowerCase(), used = [right], all = wordsOf(sentences.join(' '));
    const good = (Array.isArray(wrong) ? wrong : []).map((one) => String(one).replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '')).filter((one) => {
      const words = wordsOf(one);
      if (!words.length || one.split(' ').length > 12 || /[_{}<>[\]]|\b(?:all|none|both|neither)\s+(?:of\b|(?:the\s+)?above)/i.test(one) || text.includes(one.toLowerCase())) return false;
      // Something else that the passage says may be a good answer too: "decide where to sleep".
      const own = words.filter((word) => !about([word], asked));
      if (!own.length || about(own, all) === own.length) return false;
      if (used.some((other) => about(words, other) === words.length || about(other, words) === other.length)) return false; // says the same, or part of it
      used.push(words);
      return true;
    }).slice(0, 3);
    return good.length < 2 ? [] : [{ ...kept, wrong: good.map((one) => one[0].toUpperCase() + one.slice(1)) }];
  });
}

/** Questions that ask for the students' own ideas. They fit every passage, so nothing can be wrong in them. */
export const OWN_IDEAS = ['What is the most important idea here? Say it in your own words.', 'Do you agree with the writer? Why, or why not?', 'What else would you like to ask the writer? Why?', 'What does this make you think of in your own life?'];
