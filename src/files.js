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

module.exports = { ROOT, BASE, fileOf, realFileOf };
