// How long words fall into syllables, from src/syllables.json.gz (made by tools/syllables.mjs). Works without the internet.
const fs = require('node:fs/promises');
const { gunzipSync } = require('node:zlib');
const { fileOf } = require('./files');

let loading = null;
const load = () => (loading ??= fs.readFile(fileOf('src/syllables.json.gz')).then((packed) => Object.setPrototypeOf(JSON.parse(gunzipSync(packed)), null)).catch((error) => { loading = null; throw error; }));

/** @returns {Promise<{parts: string[], strong: number, sounds: string[]} | null>} `strong`: the part that is said loudest. `sounds`: how a voice says each part alone. */
async function syllablesOf(word) {
  const found = (await load())[String(word).toLowerCase()];
  if (!found) return null;
  const [parts, strong, sounds] = found.split(' ');
  return { parts: parts.split('-'), strong: Number(strong), sounds: sounds.split('-') };
}

module.exports = { syllablesOf };
