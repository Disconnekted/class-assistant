// Builds src/renderer/drawings.mjs: the drawings for the small pictures on the board, so that they look the same and modern on every Windows.
// Usage: node tools/drawings.mjs <unpacked @iconify-json/fluent-emoji-flat>
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PICTURES } from '../src/renderer/pictures.mjs';

const read = (name) => JSON.parse(readFileSync(path.join(process.argv[2], name), 'utf8'));
const { icons } = read('icons.json');
const plain = (code) => code.split('-').filter((one) => one !== 'fe0f').join('-');
const names = Object.fromEntries(Object.entries(read('chars.json')).map(([code, name]) => [plain(code), name]));
const INSTEAD = { '👪': 'busts-in-silhouette', '🧑‍🤝‍🧑': 'busts-in-silhouette' }; // not in the set
const made = {};
for (const picture of new Set(Object.values(PICTURES))) {
  const code = plain([...picture].map((sign) => sign.codePointAt(0).toString(16)).join('-'));
  const icon = icons[INSTEAD[picture] ?? names[code]];
  if (!icon) throw new Error(`No drawing for ${picture}`);
  made[picture] = icon.body;
}
writeFileSync('src/renderer/drawings.mjs', `// Fluent Emoji (flat), 32 by 32. Copyright (c) Microsoft Corporation, MIT licence: https://github.com/microsoft/fluentui-emoji/blob/main/LICENSE\n// Made by tools/drawings.mjs.\nexport const DRAWINGS = ${JSON.stringify(made)};\n`);
console.log(Object.keys(made).length, 'drawings');
