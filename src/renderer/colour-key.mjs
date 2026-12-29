// Colours with a meaning: a main idea always looks the same, in every lesson. A small key on the screen says which is which.

export const MEANINGS = {
  main: { label: 'Main idea', color: 'orange' },
  reasons: { label: 'Reasons', color: 'blue' },
  details: { label: 'Details', color: 'green' },
  examples: { label: 'Examples', color: 'pink' },
  links: { label: 'Transition words', color: 'purple' },
};

/** What a part of a passage stands for, from readParts. Null for a part without a colour of its own. */
export function meaningOfPart({ kind, words }) {
  if (kind === 'words') return ['contrast', 'cause', 'sequence', 'adding', 'example'].includes(words) ? 'links' : null;
  return { examples: 'examples', reasons: 'reasons', causes: 'reasons' }[kind] ?? null;
}

/** The entries of the key for some marks: {label, color, style}, each meaning and colour once. */
export function keyOf(marks) {
  const order = Object.keys(MEANINGS), seen = new Map();
  for (const { meaning, color, type } of marks) if (MEANINGS[meaning]) seen.set(`${meaning} ${color}`, { meaning, label: MEANINGS[meaning].label, color, style: type });
  return [...seen.values()].sort((a, b) => order.indexOf(a.meaning) - order.indexOf(b.meaning));
}
