// Meanings, synonyms and opposites, from WordNet. Works without the internet.
const fs = require('node:fs/promises');
const { gunzipSync } = require('node:zlib');
const { fileOf } = require('./files');

const PARTS = { n: 'noun', v: 'verb', a: 'adjective', r: 'adverb' };
let loading = null;
const load = () => (loading ??= fs.readFile(fileOf('src/models/words.json.gz')).then((packed) => {
  const data = JSON.parse(gunzipSync(packed));
  for (const list of Object.values(data)) Object.setPrototypeOf(list, null); // so that "constructor" is only a word
  return data;
}));

/**
 * @param {string[]} forms The word, and its simpler forms: "leapt", "leap".
 * @returns {Promise<{word, part, meaning, same: string[], near: string[], opposite: string[], common: number}[]>} Everyday meanings first.
 */
async function lookUpWord(forms) {
  const { words, senses, common } = await load();
  const known = [...new Set(forms.map((form) => form.toLowerCase()))].filter((form) => words[form]);
  const sorted = (list) => [...new Set(list)].filter((other) => !known.includes(other.toLowerCase())).sort((a, b) => (common[b.toLowerCase()] ?? 0) - (common[a.toLowerCase()] ?? 0));
  return known.flatMap((word) => words[word].map((id) => {
    const [part, meaning, same, near, opposite] = senses[id];
    return { word, part: PARTS[part], meaning, same: sorted(same), near: sorted(near), opposite: sorted(opposite) };
  }));
}

/** How often each word turns up in ordinary writing. 0 means rare; null means not a dictionary word, such as a name. */
async function howCommon(lists) {
  const { words, common } = await load();
  return lists.map((forms) => (forms.some((form) => words[form]) ? Math.max(...forms.map((form) => common[form] ?? 0)) : null));
}

module.exports = { lookUpWord, howCommon };
