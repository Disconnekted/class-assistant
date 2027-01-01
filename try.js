// Run: "Class Assistant.exe" try.js  with ELECTRON_RUN_AS_NODE=1, from its own folder. Writes out/NNN word.jpg and out/list.txt.
const fs = require('fs'), path = require('path');
const { createLookup } = require('./src/lookup');
const { topicFits } = require('./src/photo-check');
const words = fs.readFileSync(path.join(__dirname, process.argv[2] || 'words.txt'), 'utf8').split(/[\n,]+/).map((w) => w.trim()).filter(Boolean);
const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const slow = async (url, options) => { for (let i = 0; i < 4; i++) { await pause(350); const r = await fetch(url, options); if (r.status !== 429) return r; await pause(1000 * (Number(r.headers.get('retry-after')) || 10)); } return fetch(url, options); };
const look = createLookup(slow);
(async () => { const list = fs.createWriteStream(path.join(out, 'list.txt'), { flags: 'a' }); let n = fs.readdirSync(out).length;
  for (const word of words) { const fits = await topicFits(word); let line = `${word} | ${fits} | `;
    try { const r = await look.photo(word); if (r.picture) { const name = `${String(++n).padStart(3, '0')} ${word}.jpg`; fs.writeFileSync(path.join(out, name), Buffer.from(r.picture.split(',')[1], 'base64')); line += `${r.title} | ${r.file}`; } else line += 'NONE'; } catch (e) { line += `ERROR ${e.message}`; }
    console.log(line); list.write(line + '\n'); } list.end(); })();
