// Checks what the AI model says before the class sees it: a drawing may only hold what the teacher said.

import { inFigures } from './figures.mjs';

const SMALL = new Set('a an the and or but so then to of in on at for with by from up down out it its they them their he him his she her we us our you your i me my this that these those is are was were be been being has have had do does did will would can could may must very too also as if when than there here who which what all some more one 1 s t re ve ll'.split(' '));
const HARMLESS = new Set('now just again well people person everyone everybody someone get gets got go goes'.split(' ')); // may be added, but still count when "not" is checked
export const NOT = /\b(?:no|not|never|nobody|nothing|none|without|cannot|\w+n['’]t)\b/i;
export const stem = (word) => (/\d/.test(word) ? word : word.replace(/['’]s$/, '').replace(/(?:ies|ied)$/, 'y').replace(/(?:ing|(?<!e)ed|es|s|ly|(?<!e)e)$/, '').replace(/([a-z])\1$/, '$1'));
export const wordsOf = (text) => (inFigures(text.toLowerCase()).match(/[\p{L}\p{N}'’]+/gu) ?? []).filter((word) => !SMALL.has(word) && !NOT.test(word));
export const alike = (a, b) => a === b || (!/\d/.test(a + b) && a.length > 3 && b.length > 3 && a.slice(0, 5) === b.slice(0, 5));
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const tidy = (text) => capital(text.replace(/\s+/g, ' ').trim().replace(/[.;,\s]+$/, ''));

/**
 * @param {{kind: string, title: string, boxes: string[]}} answer
 * @param {string[]} said What the teacher said.
 * @returns {object|null} The same shape as `explain` makes, or null if the answer isn't good enough to show.
 */
export function checkDrawing(answer, said, { topic, chosen } = {}) {
  if (!answer || !Array.isArray(answer.boxes) || typeof answer.title !== 'string') return null;
  const heard = new Set(wordsOf([...said, topic ?? ''].join(' ')).map(stem));
  const known = (word) => { const root = stem(word); return heard.has(root) || [...heard].some((other) => alike(root, other)); };
  const supported = (text) => {
    const words = wordsOf(text);
    if (/[_{}<>[\]]/.test(text) || words.some((word) => /\d/.test(word) && !known(word))) return false; // a number that nobody said is never shown
    const strange = words.filter((word) => !HARMLESS.has(word) && !known(word)).length;
    return strange <= 1 && strange <= words.length / 2 && !turned(text, words);
  };
  // "Penguins can fly" is not what "penguins can't fly" says: the closest part of the explanation must agree about "not".
  const clauses = said.flatMap((sentence) => sentence.split(/[.!?;,]|\bbut\b/)).map((clause) => ({ not: NOT.test(clause), words: wordsOf(clause).map(stem) })).filter((clause) => clause.words.length);
  const turned = (text, words) => {
    const roots = words.map(stem);
    const shared = clauses.map((clause) => roots.filter((root) => clause.words.some((other) => alike(root, other))).length);
    const most = Math.max(0, ...shared);
    return most > 0 && !clauses.some(({ not }, i) => shared[i] === most && not === NOT.test(text));
  };
  // "Everybody feels rich and happy", when only "rich" was said.
  const frame = (word) => word.replace(/[aeiouy'’]/g, '').slice(0, 2); // "fall" and "fell", "snowy" and "snow"
  const near = (word) => /\d/.test(word) || known(word) || [...heard].some((other) => frame(other).length > 1 && frame(other) === frame(word) && other[0] === word[0]);
  const trim = (text) => text.replace(/\s+and\s+([\p{L}'’-]+)[.\s]*$/u, (whole, word) => (wordsOf(word).every(near) ? whole : ''));
  const boxes = answer.boxes.filter((text) => typeof text === 'string' && text.trim()).map(trim);
  const good = boxes.filter(supported);
  if (!good.length || good.length < boxes.length * 0.6) return null; // too much of it is made up
  let { kind } = answer;
  let sides;
  const split = good.map((text) => { const [, name, rest] = text.match(/^([^:]{1,40}):\s+(.+)$/) ?? []; return { name, rest, text }; });
  let items;
  if (kind === 'compare') {
    const isBoth = (name) => /^both$/i.test(name ?? '');
    const nameKey = (name) => wordsOf(name).map(stem).join(' ') || name.toLowerCase(); // "Toad" and "Toads" are one side
    const keys = new Map(split.filter(({ name }) => name && !isBoth(name)).map(({ name }) => [nameKey(name), tidy(name)]));
    if (keys.size !== 2 || split.some(({ name }) => !name)) return null;
    // The one that the teacher named first is on the left, so that the sides never change places while the teacher talks.
    const all = wordsOf([topic ?? '', ...said].join(' ')).map(stem);
    const [one, other] = [...keys.keys()].map((key) => key.split(' ')), shared = one.filter((part) => other.includes(part)); // "water" in "hot water" and "cold water"
    const first = (key) => { const at = all.findIndex((root) => key.split(' ').some((part) => !shared.includes(part) && alike(part, root))); return at < 0 ? all.length : at; };
    const names = [...keys.keys()].sort((a, b) => first(a) - first(b));
    sides = names.map((key) => keys.get(key));
    // The model sometimes puts a box on the wrong side, so the teacher's own sentence decides wherever it names one of the two.
    // "Families still eat well" is not about "eating out": every word that sets a name apart must be there.
    const apart = names.map((name) => { const parts = name.split(' '), own = parts.filter((part) => !shared.includes(part)); return own.length ? own : parts; });
    const phrase = names.map((name, i) => { const small = keys.get(name).toLowerCase().split(' ').at(-1); return SMALL.has(small) ? new RegExp(`\\b${apart[i].at(-1)}\\w*\\s+${small}\\b`, 'i') : null; }); // "eating out", "eat out"
    const has = (roots) => (part) => roots.some((root) => alike(part, root));
    const sure = (roots, text) => apart.map((parts, i) => (phrase[i] ? phrase[i].test(text) : parts.every(has(roots))));
    /** Which of the two some words name. `unsure` if only a part of the name is there. */
    const mentions = (roots, text) => { const all = sure(roots, text); return all.some(Boolean) ? { found: all } : { found: apart.map((parts) => parts.some(has(roots))), unsure: true }; };
    let about = -1;
    const sources = said.flatMap((sentence) => sentence.split(/(?<=[.!?;,])\s+|\s+(?=(?:but|while|whereas)\b)/i)).filter((part) => part.trim()).map((sentence) => {
      const roots = wordsOf(sentence).map(stem), { found: [first, second], unsure } = mentions(roots, sentence);
      const both = /\b(?:both|the\s+same|each\s+of\s+them)\b/i.test(sentence);
      if (first && second && !both) return { roots, about: -1, mixed: true }; // "Toads are bigger than frogs": the model says which
      const named = both || first || second;
      if (named) about = both ? 2 : Number(second);
      return { roots, about, named, unsure };
    });
    // When one of the names was never said ("eating out" for "sit down in a restaurant"), the last name said tells nothing about later sentences.
    const bothSaid = [0, 1].every((side) => sources.some(({ named, about: one, mixed }) => mixed || (named && (one === side || one === 2))));
    items = split.map(({ name, rest }) => {
      const roots = wordsOf(rest).map(stem), { found: [first, second], unsure } = mentions(roots, rest);
      const shared = sources.map((source) => roots.filter((root) => source.roots.some((other) => alike(root, other))).length);
      const source = sources[shared.indexOf(Math.max(...shared))];
      const model = isBoth(name) ? 2 : names.indexOf(nameKey(name));
      const side = source?.mixed ? model : source?.named ? (source.unsure ? model : source.about) : first !== second && !unsure ? Number(second) : model === 2 || !bothSaid || !(source?.about >= 0) ? model : source.about;
      return { text: tidy(rest), side };
    });
    if (![0, 1].every((side) => items.some((item) => item.side === side))) return null;
  } else if (kind === 'timeline') {
    items = split.map(({ name, rest, text }) => (name ? { text: tidy(rest), when: tidy(name) } : { text: tidy(text) }));
    if (!chosen && items.filter(({ when }) => when).length < items.length / 2) kind = 'steps';
  } else items = good.map((text, i) => ({ text: tidy(text), ...(kind === 'cause' && { after: i ? i - 1 : null }) }));
  const seen = new Set();
  items = items.filter(({ text, side }) => { const key = `${side}${text.toLowerCase()}`; return !seen.has(key) && seen.add(key); });
  if (kind === 'cause') items = items.map((item, i) => ({ ...item, after: i ? i - 1 : null }));
  const title = topic ? capital(topic) : supported(answer.title) ? tidy(answer.title) : '';
  return { kind, title, items, ...(sides && { sides }) };
}

/** A meaning for a student: short, and without the word itself. */
export function checkMeaning(meaning, word) {
  if (typeof meaning !== 'string') return null;
  const text = meaning.replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '');
  const count = text.split(' ').length;
  if (!text || count > 12 || /[_{}<>[\]:]/.test(text) || wordsOf(text).some((other) => stem(other) === stem(word.toLowerCase()))) return null;
  return text.charAt(0).toLowerCase() + text.slice(1);
}

/** Two things compared, which the model often takes for one topic: "whales and fish", "is like a pump", "Cats ... Dogs ... Cats ... Dogs ...". */
export function looksLikeComparison(said, topic = '') {
  if (/^(?:the\s+)?(?:differences?\s+between\s+)?(?:an?\s+|the\s+)?[\p{L}-]+(?:\s[\p{L}-]+)?\s+(?:and|versus|vs)\s+(?:an?\s+|the\s+)?[\p{L}-]+(?:\s[\p{L}-]+)?$/iu.test(topic.trim())) return true;
  const sentences = said.flatMap((sentence) => sentence.split(/(?<=[.!?])\s+/)).filter((sentence) => sentence.trim());
  if (/\bis\s+(?:just\s+|a\s+bit\s+)?like\s+(?:an?|the)\b|^\W*think\s+(?:of|about)\s+.+\s(?:like|as)\s+/i.test(sentences[0] ?? '')) return true;
  const starts = new Map();
  for (const sentence of sentences) { const [first] = wordsOf(sentence).map(stem); if (first) starts.set(first, (starts.get(first) ?? 0) + 1); }
  const twice = [...starts.values()].filter((count) => count > 1);
  return twice.length === 2 && twice[0] + twice[1] >= sentences.length * 0.75;
}
