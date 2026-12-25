// Starts the newest working version of the app: the one that came with the program, or a small update installed since.
// An update is a copy of the app's own files in userData/updates/<version>. Everything big (the toolkit, libraries and
// models) stays in the program folder, called the base. Updates cannot replace this file, so keep it small and careful.
const { app, ipcMain } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { Module } = require('node:module');

const BASE = path.join(__dirname, '..');
const TRIES = 2; // an update that never finished starting this many times is given up

/** Newer first: compares "0.10.0" with "0.9.1". */
const newer = (a, b) => { const [x, y] = [a, b].map((v) => v.split('.').map(Number)); return y[0] - x[0] || y[1] - x[1] || y[2] - x[2]; };

function start() {
  const builtIn = JSON.parse(fs.readFileSync(path.join(BASE, 'package.json'), 'utf8')).version;
  const folder = path.join(app.getPath('userData'), 'updates'), file = path.join(folder, 'state.json');
  const read = () => { try { return { tries: {}, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; } catch { return { tries: {} }; } };
  const write = (state) => { fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(`${file}.new`, JSON.stringify(state)); fs.renameSync(`${file}.new`, file); };

  const state = read();
  const installed = fs.existsSync(folder) ? fs.readdirSync(folder).filter((name) => /^\d+\.\d+\.\d+$/.test(name)) : [];
  const version = installed.filter((name) => newer(name, builtIn) < 0 && (state.tries[name] ?? 0) < TRIES).sort(newer)[0];
  const root = version ? path.join(folder, version) : BASE;

  // The app's files use the libraries in the program folder, wherever they are themselves.
  process.env.CLASS_ASSISTANT_BASE = BASE;
  process.env.NODE_PATH = path.join(BASE, 'node_modules');
  Module._initPaths();

  if (!version) { require('./main'); return; }

  let settled = false;
  const fail = (error) => {
    if (settled) return;
    settled = true;
    console.error(`Version ${version} did not start`, error);
    write({ ...read(), tries: { ...read().tries, [version]: TRIES } });
    app.relaunch();
    app.exit();
  };
  write({ ...state, tries: { ...state.tries, [version]: (state.tries[version] ?? 0) + 1 } });
  const late = setTimeout(fail, 45000, 'too slow');
  process.once('uncaughtException', fail);
  ipcMain.once('app-ready', () => { // the window says that everything loaded
    if (settled) return;
    settled = true;
    clearTimeout(late);
    process.removeListener('uncaughtException', fail);
    write({ ...read(), tries: { ...read().tries, [version]: 0 } });
  });
  app.once('before-quit', () => clearTimeout(late));
  try { require(path.join(root, 'src', 'main.js')); } catch (error) { fail(error); }
}

if (app.requestSingleInstanceLock()) start(); else app.quit();
