// What the book itself prints before a passage: questions to talk about, and its key words with their meanings.

const WARM = /^(?:\p{Lu}\s+|\d+\s+)?(?:warm[\s-]?up|before\s+(?:you\s+)?read(?:ing)?|pre[\s-]?reading|think\s+(?:about\s+it|and\s+talk|ahead|first)|let['’]?s\s+(?:talk|think)|get\s+ready|lead[\s-]?in|getting\s+started)\b/iu;
const ITEM = /^(?:\(?\d{1,2}\s*[.)]\s*|\d{1,2}\s+(?=\p{Lu})|[•●○▪■◆▶✓–-]\s*)/u, CHOICE = /^\(?[a-eA-E①-⑤]\s*[.)]\s*\S/;

/** Whether a page is there to get ready for the passage after it. */
const AFTER = /^(?:\p{Lu}\s+|\d+\s+)?(?:after\s+(?:you\s+)?read(?:ing)?|(?:reading\s+)?comprehension|review|wrap[\s-]?up)\b/iu; // belongs to the passage before
export const isBefore = (text) => !text.split('\n').some((line) => AFTER.test(line.trim())) && text.split('\n').some((line) => WARM.test(line.trim()) || /^(?:\p{Lu}\s+)?(?:key\s+words?|vocabulary|words\s+to\s+know|new\s+words|word\s+(?:list|bank|box))\b/iu.test(line.trim()));

/** The questions about the students themselves, as they are printed. Questions with choices are an exercise, and stay out. */
export function printedQuestions(text) {
  const found = [];
  for (const block of text.split(/\n\s*\n/)) {
    const lines = block.split('\n').map((line) => line.trim()).filter(Boolean), items = [];
    for (const line of lines) if (!items.length || ITEM.test(line) || CHOICE.test(line) || WARM.test(items.at(-1)) || /[.?!:]$/.test(items.at(-1))) items.push(line); else items[items.length - 1] += ` ${line}`;
    items.forEach((item, i) => {
      const ask = item.replace(ITEM, '').replace(/\s*_{2,}.*$/, '').replace(/\s+/g, ' ').trim();
      const own = ITEM.test(item) || items.slice(0, i).some((line) => WARM.test(line)) || WARM.test(text.slice(0, text.indexOf(block)).split('\n').filter((line) => line.trim()).at(-1) ?? '');
      if (own && /^\p{Lu}.*\?$/u.test(ask) && /\byou(?:r)?\b/i.test(ask) && ask.split(' ').length <= 32 && !/\b(?:passage|paragraph|essay|text|writer|author|sentence)\b/i.test(ask) && !CHOICE.test(items[i + 1] ?? '')) found.push(ask);
    });
  }
  return [...new Set(found)].slice(0, 6);
}

const KIND = '(?:n|v|adj|adv|a|ad|prep|conj|phr|noun|verb|adjective|adverb|phrase|phrasal\\s+verb)';
const ROW = new RegExp(`^(?:\\d{1,2}\\s*[.)]\\s*)?(?<word>\\p{L}[\\p{L}'’ -]{1,28}?)\\s*(?:[([]\\s*(?<one>${KIND})\\.?\\s*[)\\]]|\\s(?<two>${KIND})\\.)\\s*[:–—-]?\\s*(?<meaning>\\p{L}.{3,})$`, 'iu');
/** The words that the page explains, such as "hero (n) the person in a story ...". @returns {{word: string, meaning: string, noun: boolean}[]} none unless there are at least two */
export function printedWords(text) {
  const found = [];
  let open = false; // a long meaning may go on in the next line
  for (const line of text.split('\n').map((one) => one.trim())) {
    const { word, meaning, one, two } = line.match(ROW)?.groups ?? {};
    if (word && !/_{2,}|\uFFFD/.test(meaning)) { found.push({ word: word.toLowerCase(), meaning: meaning.replace(/\s+/g, ' '), noun: /^n(?:oun)?$/i.test(one ?? two) }); open = true; } else if (open && line && /^\p{Ll}/u.test(line) && !/[.!?]$/.test(found.at(-1).meaning)) found.at(-1).meaning += ` ${line}`; else open = false;
  }
  const words = found.filter(({ word, meaning }, i) => meaning.split(' ').length <= 30 && found.findIndex((other) => other.word === word) === i).map((one) => ({ ...one, meaning: one.meaning.replace(/\.$/, '') }));
  return words.length > 1 ? words : [];
}

/** The things that a title names: "Dogs or Cats?" is about dogs, and about cats. */
export function thingsIn(title) {
  return title.split(/\s+(?:or|and|vs\.?|versus|&)\s+|[?!:,;–—]/i).map((part) => part.replace(/^\s*(?:the|a|an|my|our|your)\s+/i, '').trim()).filter((part) => part && part.split(/\s+/).length <= 2 && !/^(?:why|how|what|when|where|who|should|is|are|do|does|can)\b/i.test(part));
}

/** A stretch of the sentence that a word is in, with the word apart. Null if the passage doesn't have it. */
export function wordInPassage(word, sentences, around = 5) {
  const stem = word.toLowerCase().replace(/(?:ie|y|e)$/, ''), pattern = new RegExp(`(?<!\\p{L})${stem.replace(/[^\p{L} '-]/gu, '')}\\p{Ll}{0,4}(?!\\p{L})`, 'iu');
  for (const sentence of sentences) {
    const match = stem.length > 2 && sentence.match(pattern);
    if (!match) continue;
    const before = sentence.slice(0, match.index).split(/\s+/), after = sentence.slice(match.index + match[0].length).split(/\s+/);
    return { before: `${before.length > around + 1 ? '… ' : ''}${before.slice(-around - 1).join(' ')}`, word: match[0], sentence, after: `${after.slice(0, around + 1).join(' ')}${after.length > around + 1 ? ' …' : ''}` };
  }
  return null;
}
