// Reads vocabulary lists such as "1 research [명] 연구, 조사 a detailed study of something", so that
// the words in a class's own lists are explained the way the list explains them.

const HANGUL = '[\\uac00-\\ud7a3]';
const PART = { 명: 'noun', 동: 'verb', 형: 'adjective', 부: 'adverb', 전: 'preposition', 접: 'conjunction', 대: 'pronoun', 구: 'phrase' };
const START = `(?:^|\\s)\\d{1,3}\\.?\\s+[A-Za-z][A-Za-z'’~/(). -]{1,45}?\\s+(?:\\[${HANGUL}{1,3}\\]\\s*)?~?(?:[AB]\\s?)?${HANGUL}`;

/** @returns {{word, part, korean, english}[]} Empty unless the text really is a list. */
export function readVocabulary(text) {
  const flat = text.replace(/\s+/g, ' ');
  if (!new RegExp(HANGUL).test(flat)) return [];
  const starts = [...flat.matchAll(new RegExp(`(?=(${START}))`, 'g'))].map((match) => match.index);
  const found = [];
  starts.forEach((from, i) => {
    const row = flat.slice(from, starts[i + 1] ?? from + 400).trim().replace(/\s+(?:Unit|Voca|Lesson|No\.)\s.*$/, '');
    const match = row.match(new RegExp(`^\\d{1,3}\\.?\\s+([A-Za-z][A-Za-z'’~/(). -]{1,45}?)\\s+(?:\\[(${HANGUL}{1,3})\\]\\s*)?((?:~|[AB]\\s?)?${HANGUL}[^a-z]*?)(?:\\s+([a-z(].*))?$`));
    if (!match) return;
    // A Korean word cut at the end of a line carries on after a space, or after the English.
    const late = (match[4] ?? '').match(new RegExp(`^(.*?)\\s*(${HANGUL}[^a-z]*)\\s*(.*)$`));
    const korean = late ? `${match[3]}${late[2]}` : match[3];
    const english = late ? `${late[1]} ${late[3]}` : match[4] ?? '';
    found.push({ word: match[1].trim(), part: PART[match[2]?.[0]] ?? '', korean: korean.trim().replace(/[\s,;]+$/, ''), english: english.replace(/\s+/g, ' ').trim() });
  });
  return found.length >= 5 ? found : [];
}
