// Finds the app's files. After a small update, the changed ones are in the update and the rest in the program folder.
const fs = require('node:fs');
const path = require('node:path');
const { Module } = require('node:module');

const ROOT = path.join(__dirname, '..');
const BASE = process.env.CLASS_ASSISTANT_BASE || ROOT;

// The speech process starts on its own, so it too has to be told where the libraries are.
if (BASE !== ROOT) {
  process.env.NODE_PATH = path.join(BASE, 'node_modules');
  Module._initPaths();
}

/** @param name Such as "src/models/voice.onnx". */
function fileOf(name) {
  const file = path.join(ROOT, name);
  return fs.existsSync(file) ? file : path.join(BASE, name);
}
/** The same, for code that can't read inside the program's archive. */
const realFileOf = (name) => fileOf(name).replace(`app.asar${path.sep}`, `app.asar.unpacked${path.sep}`);

/** Takes in files that were put in "carry-over" beside the program, such as an AI model downloaded before. Never over the app's own. */
function carryOver(from, to, names = ['ai', 'boards.json']) {
  const take = (old, own) => { if (fs.existsSync(old) && !fs.existsSync(own)) fs.renameSync(old, own); };
  for (const name of names) {
    const [old, own] = [path.join(from, name), path.join(to, name)];
    try {
      take(old, own);
      if (name !== 'ai' || !fs.existsSync(old)) continue;
      // A download that was broken off left a folder: only what is missing or not finished there is taken in.
      for (const part of fs.readdirSync(old)) {
        const isWhole = (folder) => fs.existsSync(path.join(folder, part, 'complete'));
        if (part.startsWith('engine-') && isWhole(old) && !isWhole(own)) fs.rmSync(path.join(own, part), { recursive: true, force: true });
        take(path.join(old, part), path.join(own, part));
      }
      if (!fs.readdirSync(old).length) fs.rmdirSync(old);
    } catch (error) { console.error(`Could not take in ${name}`, error); }
  }
  try { if (fs.existsSync(from) && !fs.readdirSync(from).length) fs.rmdirSync(from); } catch { /* it may be open somewhere */ }
}

module.exports = { carryOver, ROOT, BASE, fileOf, realFileOf };
