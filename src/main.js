const { app, BrowserWindow, clipboard, dialog, ipcMain, nativeImage, net, protocol, session, shell, systemPreferences, utilityProcess } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { readFileSync, writeFileSync } = require('node:fs');
const { randomUUID } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const os = require('node:os');
const { createLibrary, readSaved, writeSaved } = require('./library');
const { createLookup, isPicked, photoKey } = require('./lookup');
const { looksReal, topicFits } = require('./photo-check');
const { lookUpWord, howCommon } = require('./thesaurus');
const { syllablesOf } = require('./syllables');
const { MODEL, isReady, tidySpeech } = require('./speech-model');
const own = require('./own-voice');
const ai = require('./ai-model');
const { ROOT, carryOver, fileOf } = require('./files');
const { createUpdates } = require('./updates');

const PDF_FILTER = [{ name: 'PDF files', extensions: ['pdf'] }];
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.wasm': 'application/wasm', '.pdf': 'application/pdf', '.woff2': 'font/woff2',
};
const PAGE = 'app://main/src/renderer/index.html';

// Chromium may never move the microphone level in Windows, which every other app shares. Its own list has the name with a k.
app.commandLine.appendSwitch('disable-features', 'WebRtcAllowInputVolumeAdjustment,kWebRtcAllowInputVolumeAdjustment');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

let win = null;
let library = null;
const modelRoot = () => path.join(app.getPath('userData'), 'speech');

function serveAppFiles() {
  protocol.handle('app', async (request) => {
    const name = path.normalize(decodeURIComponent(new URL(request.url).pathname)).replace(/^[\\/]+/, '');
    if (name.split(path.sep).includes('..') || path.isAbsolute(name)) return new Response('Not found', { status: 404 });
    const file = fileOf(name);
    try {
      const response = await net.fetch(pathToFileURL(file).toString());
      const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
      return new Response(response.body, { headers: { 'content-type': type } });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

function createWindow() {
  // The window may use the microphone, and nothing else.
  const mayUse = (contents, permission, details) => contents === win?.webContents && permission === 'media'
    && !details.mediaTypes?.includes('video') && details.mediaType !== 'video';
  session.defaultSession.setPermissionRequestHandler((contents, permission, answer, details) => answer(mayUse(contents, permission, details)));
  session.defaultSession.setPermissionCheckHandler((contents, permission, _origin, details) => mayUse(contents, permission, details));

  win = new BrowserWindow({
    width: 1200, height: 880, minWidth: 760, minHeight: 520,
    title: 'Class Assistant',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), backgroundThrottling: false },
  });
  win.removeMenu();
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  win.on('leave-full-screen', () => win?.webContents.send('left-full-screen'));
  win.on('closed', () => { win = null; });
  win.loadURL(PAGE);
}

// ---------- PDFs ----------

ipcMain.handle('choose-pdf', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { filters: PDF_FILTER, properties: ['openFile', 'multiSelections'] });
  if (canceled) return [];
  return filePaths.map((file) => ({ name: path.basename(file), path: file }));
});
ipcMain.handle('read-pdf', (_event, file) => {
  if (path.extname(file).toLowerCase() !== '.pdf') throw new Error('Not a PDF');
  return fs.readFile(file);
});
ipcMain.handle('library-list', () => library.list());
ipcMain.handle('library-add', (_event, { name, bytes, classId }) => library.add(String(name), Buffer.from(bytes), classId));
ipcMain.handle('library-open', (_event, id) => library.open(id));
ipcMain.handle('library-save', (_event, { id, marks, page }) => library.save(id, { marks, page }));
ipcMain.handle('scans-read', (_event, id) => library.readScans(id));
ipcMain.handle('meanings-read', (_event, id) => library.readMeanings(id));
ipcMain.handle('meanings-write', (_event, { id, texts, vectors }) => library.writeMeanings(id, { texts, vectors }));
ipcMain.handle('scans-write', (_event, { id, scans }) => library.writeScans(id, scans));
ipcMain.handle('library-move', (_event, { id, classId }) => library.move(id, classId));
ipcMain.handle('library-remove', async (_event, { id, name }) => {
  const { response } = await dialog.showMessageBox(win, {
    type: 'question', message: `Remove “${name}” and its marks from Class Assistant?`,
    detail: 'The original file on your computer stays where it is.',
    buttons: ['Remove', 'Keep'], defaultId: 1, cancelId: 1,
  });
  if (response !== 0) return false;
  await library.remove(id);
  return true;
});
ipcMain.handle('export-pdf', async (_event, { suggestedName, bytes }) => {
  const { canceled, filePath } = await dialog.showSaveDialog(win, {
    defaultPath: path.join(app.getPath('documents'), suggestedName), filters: PDF_FILTER,
  });
  if (canceled) return null;
  await fs.writeFile(filePath, bytes);
  return path.basename(filePath);
});

// ---------- Classes ----------

const lists = {}; // the last write of each saved list
const NAMES_OF_LISTS = { vocabulary: 'word lists', boards: 'drawings', teachers: 'saved voices', mistakes: 'saved mistakes', prep: 'lesson preparations', students: 'names of students', tests: 'test results', reviews: 'words to review' };
// Classes: [{id, name, files: [{id, name}], links: [{id, name, url}]}]
keepList('classes', []);

// Other files a class uses are copied, so that they are still there when the original moves.
const CLASS_FILES = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'hwp', 'hwpx', 'txt', 'rtf', 'odt', 'odp', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'mp3', 'm4a', 'wav', 'mp4', 'mov'];
const classFile = ({ id, name }) => {
  if (!/^[0-9a-f-]{36}$/.test(id) || path.basename(name) !== name || !CLASS_FILES.includes(path.extname(name).slice(1).toLowerCase())) throw new Error('Unknown file');
  return path.join(app.getPath('userData'), 'class-files', id, name);
};
ipcMain.handle('files-choose', async () => {
  const { canceled, filePaths } = await dialog.showOpenDialog(win, { filters: [{ name: 'Class material', extensions: CLASS_FILES }], properties: ['openFile', 'multiSelections'] });
  if (canceled) return [];
  return Promise.all(filePaths.map(async (from) => {
    const file = { id: randomUUID(), name: path.basename(from) };
    await fs.mkdir(path.dirname(classFile(file)), { recursive: true });
    await fs.copyFile(from, classFile(file));
    return file;
  }));
});
ipcMain.handle('files-open', (_event, file) => shell.openPath(classFile(file)));
ipcMain.handle('confirm', async (_event, { message, detail, yes }) => {
  const { response } = await dialog.showMessageBox(win, { type: 'question', message, detail, buttons: [yes, 'Keep'], defaultId: 1, cancelId: 1 });
  return response === 0;
});
ipcMain.handle('full-screen', (_event, on) => win?.setFullScreen(Boolean(on)));
ipcMain.handle('copy', (_event, text) => clipboard.writeText(String(text)));

// ---------- Looking things up ----------

ipcMain.handle('words-look', (_event, forms) => lookUpWord(forms));
ipcMain.handle('words-look-all', (_event, lists) => Promise.all(lists.map(lookUpWord)));
ipcMain.handle('words-common', (_event, lists) => howCommon(lists));
ipcMain.handle('words-syllables', (_event, word) => syllablesOf(word));

const pixelsOf = (data) => nativeImage.createFromBuffer(data).resize({ width: 96, height: 96, quality: 'good' }).toBitmap();
const lookup = createLookup((url, options) => net.fetch(url, options), { looksReal: (data) => { const pixels = pixelsOf(data); return !pixels.length || looksReal(pixels); } });
// Photos that were called wrong never come back for that word: {[word]: [file, ...]}
const refusedFile = () => path.join(app.getPath('userData'), 'wrong-photos.json');
// Those that were only changed for another one come round again, when all have been seen.
const seenPhotos = {};
fs.rm(path.join(app.getPath('userData'), 'photos.json'), { force: true }).catch(() => {}); // the list of an earlier version, which held both
let refused = null;
const refusedPhotos = () => { if (!refused) { try { refused = { ...JSON.parse(readFileSync(refusedFile(), 'utf8')) }; } catch { refused = {}; } } return refused; };
async function photoOf(topic, no, bad, large) {
  const all = refusedPhotos(), key = photoKey(topic);
  const known = Array.isArray(all[key]) ? all[key] : [];
  const keep = (files) => { all[key] = files; try { writeFileSync(refusedFile(), JSON.stringify(all)); } catch (error) { console.error(error); } };
  const list = no ? [...new Set([...known, no])].slice(-20) : known;
  if (no && !bad) {
    const seen = seenPhotos[key] = [...new Set([...(seenPhotos[key] ?? []), ...(no === '?' ? [] : [no])])];
    let found = await lookup.photo(topic, [...known, ...seen], large);
    if (no === '?' && found.file) { seen.push(found.file); found = await lookup.photo(topic, [...known, ...seen], large); }
    if (!found.picture && seen.length > 1) { seenPhotos[key] = seen.slice(-1); found = await lookup.photo(topic, [...known, ...seenPhotos[key]], large); }
    return named(found, topic);
  }
  if (no && no !== '?') keep(list); // also without a connection
  let found = await lookup.photo(topic, list, large);
  // A photo from an older version doesn't say what it is. The first one that comes is most likely the same.
  if (no === '?' && found.file) { keep([...known, found.file]); found = await lookup.photo(topic, [...known, found.file], large); }
  return named(found, topic);
}
/** Where it is from goes with the picture, so that it can be swapped later. */
function named(found, topic) {
  return found.picture ? { ...found, picture: found.picture.replace(';base64,', `;topic=${encodeURIComponent(topic)};file=${encodeURIComponent(found.file)};base64,`) } : found;
}
ipcMain.handle('lookup', (_event, topic) => lookup(String(topic)));
ipcMain.handle('photo', (_event, topic, no, bad, large) => photoOf(String(topic), no ? String(no) : '', Boolean(bad), Boolean(large)));
ipcMain.handle('photo-topic', (_event, topic) => (isPicked(String(topic)) ? 'fine' : topicFits(String(topic))));
ipcMain.handle('open-link', (_event, url) => {
  if (new URL(url).protocol === 'https:') return shell.openExternal(url);
});

// ---------- Listening ----------

let worker = null;
function speechWorker() {
  if (worker) return worker;
  const mine = utilityProcess.fork(path.join(__dirname, 'speech-worker.js'), [], { serviceName: 'Class Assistant speech' });
  worker = mine;
  if (readsAloud) mine.postMessage({ type: 'reading', on: true });
  mine.on('message', (message) => {
    if (message.type === 'sample') {
      if (!keepsVoice || message.who !== whose) return;
      try { own.keepSample(ownRoot(), new Float32Array(message.samples), message.who); } catch (error) { console.error(error); }
      reader?.postMessage({ type: 'renew' });
      win?.webContents.send('own-voice', { type: 'sample' });
      return;
    }
    if (worker === mine) win?.webContents.send('speech', message); if (message.type === 'ready') tidySpeech(modelRoot()).catch(console.error);
  });
  mine.on('exit', () => { if (worker !== mine) return; worker = null; win?.webContents.send('speech', { type: 'failed', during: 'run', message: 'The speech recogniser stopped.' }); });
  return worker;
}
ipcMain.handle('microphone-access', () => (process.platform === 'win32' ? systemPreferences.getMediaAccessStatus('microphone') : 'unknown'));
ipcMain.handle('speech-status', () => ({ ready: isReady(modelRoot()), megabytes: Math.round(MODEL.size / 1e6) }));
ipcMain.on('speech-fetch', () => speechWorker().postMessage({ type: 'fetch', root: modelRoot() }));
ipcMain.on('speech-start', () => speechWorker().postMessage({ type: 'start', root: modelRoot() }));
ipcMain.on('speech-audio', (_event, samples) => worker?.postMessage({ type: 'audio', samples }));
ipcMain.on('speech-teacher', (_event, voice) => {
  speechWorker().postMessage({ type: 'teacher', voice });
  if (whose === (voice?.id ?? null)) return;
  whose = voice?.id ?? null;
  reader?.postMessage({ type: 'renew' });
  collectVoice();
});
ipcMain.on('speech-captions', (_event, { on, anyone }) => worker?.postMessage({ type: 'captions', on, anyone }));
ipcMain.on('speech-learn', (_event, on) => speechWorker().postMessage({ type: 'learn', on }));
ipcMain.on('speech-correct', (_event, id) => worker?.postMessage({ type: 'correct', id }));
// Gives the memory back when nobody is listening. The next start loads it again.
ipcMain.on('speech-rest', () => { const old = worker; worker = null; old?.kill(); });
ipcMain.on('speech-stop', () => worker?.postMessage({ type: 'stop' }));

// ---------- Reading aloud with the teacher's own voice ----------

const ownRoot = () => path.join(app.getPath('userData'), 'own-voice');
let reader = null, keepsVoice = false, readsAloud = false, whose = null; // `whose`: the id of the teacher that is listened to
/** The seconds that may be used: only of the teacher that is chosen. */
const ownSeconds = () => own.seconds(ownRoot(), whose);
const collectVoice = () => worker?.postMessage({ type: 'sample', have: keepsVoice ? ownSeconds() : null });
function voiceWorker() {
  if (reader) return reader;
  const mine = reader = utilityProcess.fork(path.join(__dirname, 'own-voice-worker.js'), [], { serviceName: 'Class Assistant voice' });
  mine.on('message', (message) => { if (reader === mine) win?.webContents.send('own-voice', message); });
  mine.on('exit', () => { if (reader === mine) { reader = null; win?.webContents.send('own-voice', { type: 'stopped' }); } });
  return reader;
}
const restVoice = () => { const old = reader; reader = null; old?.kill(); };
ipcMain.handle('own-voice-status', () => ({ ready: isReady(ownRoot(), own.VOICE), megabytes: Math.round(own.VOICE.size / 1e6), seconds: ownSeconds() }));
ipcMain.on('own-voice-fetch', () => voiceWorker().postMessage({ type: 'fetch', root: ownRoot() }));
ipcMain.on('own-voice-say', (_event, { id, text }) => voiceWorker().postMessage({ type: 'say', root: ownRoot(), id, text: String(text) }));
ipcMain.on('own-voice-hush', () => reader?.postMessage({ type: 'hush' }));
ipcMain.on('own-voice-rest', restVoice);
/** Whether the clearest seconds of the teacher's voice may be kept. */
ipcMain.on('own-voice-keep', (_event, on) => { keepsVoice = Boolean(on); collectVoice(); });
/** Deletes the recording. With `who`, only if it is of this teacher, and a new teacher may be recorded. */
ipcMain.handle('own-voice-forget', (_event, who) => {
  if (who && own.ownerOf(ownRoot()) !== who) return;
  if (!who) { keepsVoice = false; collectVoice(); }
  reader?.postMessage({ type: 'hush' });
  reader?.postMessage({ type: 'renew' });
  own.forget(ownRoot());
});
ipcMain.on('speech-reading', (_event, on) => { readsAloud = Boolean(on); worker?.postMessage({ type: 'reading', on: readsAloud }); });

// ---------- The AI model, for drawings and simple meanings ----------

const aiRoot = () => path.join(app.getPath('userData'), 'ai');
let thinker = null;
function aiWorker() {
  if (thinker) return thinker;
  const file = path.join(__dirname, 'ai-worker.js');
  // On Linux, Electron's own memory limits stop the model, so there the tests start it with plain Node.
  const node = !app.isPackaged && process.env.CLASS_ASSISTANT_NODE;
  if (node) { const child = require('node:child_process').fork(file, [], { execPath: node }); child.postMessage = (message) => child.send(message); thinker = child; }
  else thinker = utilityProcess.fork(file, [], { serviceName: 'Class Assistant AI' });
  const mine = thinker;
  mine.on('message', (message) => { if (thinker === mine) win?.webContents.send('ai', message); if (message.type === 'loaded') ai.tidyAi(aiRoot()).catch(console.error); });
  mine.on('exit', () => { if (thinker === mine) { thinker = null; win?.webContents.send('ai', { type: 'stopped' }); } });
  return thinker;
}
const GIGABYTE = 2 ** 30;
ipcMain.handle('ai-status', () => ({ ready: ai.isReady(aiRoot()), possible: os.totalmem() > 11 * GIGABYTE, gigabytes: Math.round(ai.MODEL.size / 1e8) / 10 }));
ipcMain.on('ai-fetch', () => aiWorker().postMessage({ type: 'fetch', root: aiRoot() }));
ipcMain.on('ai-load', async (_event, { processor }) => { await leaving; aiWorker().postMessage({ type: 'load', root: aiRoot(), processor: Boolean(processor) }); });
let leaving = null; // the old one must give the graphics card back before a new one starts
ipcMain.on('ai-rest', () => { const old = thinker; thinker = null; if (!old) return; leaving = Promise.race([new Promise((resolve) => { old.once('exit', resolve); }), new Promise((resolve) => { setTimeout(resolve, 5000); })]); old.kill(); }); // on purpose, so the window is not told that it stopped
ipcMain.on('ai-stop', () => thinker?.kill());
ipcMain.on('ai-ask', (_event, { id, job, ask }) => { if (thinker && ['explain', 'meaning', 'questions', 'choices', 'find', 'gist', 'warmup', 'guess'].includes(job)) thinker.postMessage({ type: 'ask', id, job, ask }); else win?.webContents.send('ai', { type: 'answer', id, answer: null }); });
ipcMain.on('ai-cancel', (_event, id) => thinker?.postMessage({ type: 'cancel', id }));

// The teachers whose voices the app has learned: {chosen: id or null, list: [{id, name, voice}]}. Kept only on this computer.
keepList('teachers', { chosen: null, list: [] });

// Homework and other tasks: [{id, text, due: 'YYYY-MM-DD' or null, said?, from?, done}]
keepList('tasks', []);

// Words from vocabulary lists: [{id, name, classId, words: [{word, part, korean, english}]}]
keepList('vocabulary', []);

// Mind maps and other drawings on the board: [{id, pdf, title, kind, items, sides?, said?}]
keepList('boards', []);

// What the teacher prepared for lessons: {[pdf]: {[page]: {words, ideas}}}
keepList('prep', {});

// Names for picking a student and making groups: {[class]: {names, away}}
keepList('students', {});

// Lines the app got wrong, marked by the teacher: [{id, time, said, did, pages, pdf, made, before, wanted, version}]
keepList('mistakes', []);

// The words that each class has met, for later lessons: {[class]: {[word]: {word, meaning, days, step, due}}}
keepList('reviews', {});

// What the teacher tried from the list "To test": {[test]: {state, version, time, note?, heard?}}
keepList('tests', {});
ipcMain.handle('app-version', () => JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version);

function keepList(name, empty) {
  const file = () => path.join(app.getPath('userData'), `${name}.json`);
  let unreadable = false; // then nothing may be written over it
  lists[name] = Promise.resolve();
  let reading = Promise.resolve();
  const read = async () => {
    try { return await readSaved(file(), empty); } catch (error) {
      unreadable = true;
      dialog.showMessageBox(win, { type: 'warning', message: `Your ${NAMES_OF_LISTS[name] ?? name} could not be read`, detail: `Nothing is lost, but changes to them can't be kept now. Another program may be using the file. Please close Class Assistant and open it again.\n\n${error.message}` });
      return empty;
    }
  };
  ipcMain.handle(`${name}-read`, () => (reading = read()));
  ipcMain.handle(`${name}-write`, (_event, value) => (lists[name] = lists[name].catch(() => {}).then(() => reading).then(() => {
    if (unreadable) throw new Error(`${name} could not be read, so it is not written over`);
    return writeSaved(file(), value);
  })));
}
const settled = () => Promise.allSettled([library?.settled(), ...Object.values(lists)]);

// ---------- Updates ----------

let updates = null;
ipcMain.handle('updates-check', () => updates.check());
ipcMain.handle('updates-install', async () => {
  try { await updates.install(); } catch (error) { return { problem: error.message }; }
  await settled();
  app.relaunch();
  app.quit();
  return {};
});

// ---------- Starting and stopping ----------

// boot.js has made sure that this is the only copy running.
app.on('second-instance', () => { if (win?.isMinimized()) win.restore(); win?.focus(); });
app.whenReady().then(() => {
  if (app.isPackaged) carryOver(path.join(path.dirname(app.getPath('exe')), 'carry-over'), app.getPath('userData'));
  library = createLibrary(path.join(app.getPath('userData'), 'library'));
  updates = createUpdates({
    version: JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version,
    folder: path.join(app.getPath('userData'), 'updates'),
    fetch: (url, options) => net.fetch(url, options), feed: app.isPackaged ? undefined : process.env.CLASS_ASSISTANT_FEED,
  });
  updates.tidy().catch(() => {});
  serveAppFiles();
  createWindow();
});
app.on('quit', () => { thinker?.kill(); reader?.kill(); });
app.on('window-all-closed', async () => {
  await settled();
  app.quit();
});
