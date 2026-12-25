// Fetches the AI model once: a free language model and the engine that runs it on this computer without the internet.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { createGunzip } = require('node:zlib');
const tar = require('tar-stream');
const ENGINE = require('./ai-engine.json');

const MODEL = {
  name: 'gemma-4-E2B-it-Q4_K_M.gguf',
  // A fixed upload, so that the file can't change.
  url: 'https://huggingface.co/unsloth/gemma-4-E2B-it-GGUF/resolve/0314792d7f1f7e229411f620751375812bb9faf2/gemma-4-E2B-it-Q4_K_M.gguf',
  size: 3106738272,
  sha256: '740185b21d22ceb83a11c3aa62ad5842ef32c70f6096d756bbee85a1e4ec34b8',
};
const modelFile = (root) => path.join(root, MODEL.name);
const engineFolder = (root) => path.join(root, `engine-${ENGINE.version}`);
const isReady = (root) => fs.existsSync(path.join(engineFolder(root), 'complete')) && fs.existsSync(modelFile(root));

/** Unpacks an npm package. Only plain files, and only inside the folder. */
async function unpackPackage(bytes, folder) {
  const extract = tar.extract();
  extract.on('entry', (header, stream, next) => {
    const [top, ...parts] = path.posix.normalize(header.name).split('/'); // the first part is "package"
    const isSource = parts[0] === 'llama' && parts.at(-1) === 'gitRelease.bundle'; // the engine's source code, not needed
    if (header.type !== 'file' || !parts.length || top === '..' || parts.some((part) => part === '..' || /[\\:]/.test(part)) || isSource) { stream.on('end', next); stream.resume(); return; }
    const file = path.join(folder, ...parts);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    pipeline(stream, fs.createWriteStream(file)).then(() => next(), (error) => extract.destroy(error));
  });
  await pipeline(Readable.from([bytes]), createGunzip(), extract);
}

async function fetchEngine(root, fetch, report) {
  const folder = engineFolder(root);
  if (fs.existsSync(path.join(folder, 'complete'))) return;
  const files = ENGINE.files.filter(({ platform }) => !platform || platform === process.platform);
  let done = 0;
  const queue = [...files];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let one = queue.shift(); one; one = queue.shift()) {
      // Unpacked where it stays, because a virus scanner may hold new files, and then a folder can't be renamed.
      const to = path.join(folder, ...one.to.split('/')), mark = path.join(to, '.complete');
      if (!fs.existsSync(mark)) {
        const response = await fetch(one.url, {});
        if (!response.ok) throw new Error(`The engine's download was refused (${response.status}). Please try again later.`);
        const bytes = Buffer.from(await response.arrayBuffer());
        if (`sha512-${createHash('sha512').update(bytes).digest('base64')}` !== one.integrity) throw new Error('The engine arrived damaged. Please try again.');
        await unpackPackage(bytes, to);
        fs.writeFileSync(mark, '');
      }
      done += 1;
      report({ step: 'engine', part: done / files.length });
    }
  }));
  fs.writeFileSync(path.join(folder, 'complete'), ENGINE.version);
}

async function fetchModelFile(root, fetch, report, model = MODEL) {
  const file = path.join(root, model.name), part = `${file}.part`;
  if (fs.existsSync(file)) return;
  const hash = createHash('sha256');
  let have = 0;
  const count = new Transform({ transform(chunk, _encoding, next) { have += chunk.length; hash.update(chunk); report({ step: 'model', part: Math.min(1, have / model.size) }); next(null, chunk); } });
  if (fs.existsSync(part)) for await (const chunk of fs.createReadStream(part, { highWaterMark: 1 << 22 })) { hash.update(chunk); have += chunk.length; }
  if (have < model.size) {
    const response = await fetch(model.url, have ? { headers: { Range: `bytes=${have}-` } } : {});
    if (!response.ok) throw new Error(`The download was refused (${response.status}). Please try again later.`);
    // A school's web filter may answer with a page of its own.
    const length = response.headers.get('content-length');
    const whole = have > 0 && response.status !== 206 && Number(length) === model.size; // the website can't carry on, only start again
    if (whole) { fs.rmSync(part); throw new Error('The download has to start again. Press Download.'); }
    if (/text\/html/i.test(response.headers.get('content-type') ?? '') || (have && response.status !== 206) || (length && Number(length) !== model.size - have)) throw new Error('The website sent something else instead of the model. A web filter may be blocking it. Please try again later, or on another network.');
    await pipeline(Readable.fromWeb(response.body), count, fs.createWriteStream(part, { flags: 'a' }));
  }
  if (have < model.size) throw new Error('The connection dropped. Press Download to carry on from where it stopped.');
  if (hash.digest('hex') !== model.sha256) { fs.rmSync(part); throw new Error('The model arrived damaged. Press Download to fetch it again.'); }
  fs.renameSync(part, file);
}

/** Downloads and checks everything. Picks up where it stopped if the internet drops. */
async function fetchAi(root, fetch, report) {
  if (isReady(root)) return;
  fs.mkdirSync(root, { recursive: true });
  try {
    const { bavail, bsize } = fs.statfsSync(root);
    const have = fs.existsSync(`${modelFile(root)}.part`) ? fs.statSync(`${modelFile(root)}.part`).size : 0;
    if (!fs.existsSync(modelFile(root)) && bavail * bsize < MODEL.size - have + 1e9) throw new Error('The disk is too full. This needs about 4.5 GB free.');
    await fetchEngine(root, fetch, report);
    await fetchModelFile(root, fetch, report);
  } catch (error) {
    if (error.code === 'ENOSPC') throw new Error('The disk is too full. This needs about 4.5 GB free.');
    if (/^The /.test(error.message)) throw error;
    console.error(error);
    throw new Error('The connection dropped. Check the internet, then press Download to carry on from where it stopped.');
  }
}

/** Removes the engines, models and half downloads that newer ones have replaced. Only once the new ones work. */
async function tidyAi(root) {
  if (!isReady(root)) return;
  const old = fs.readdirSync(root).filter((name) => (/^engine-[\w.-]+$/.test(name) && name !== `engine-${ENGINE.version}`) || (/\.gguf(?:\.part)?$/.test(name) && name !== MODEL.name));
  for (const name of old) await fs.promises.rm(path.join(root, name), { recursive: true, force: true });
}

const enginePath = (root) => path.join(engineFolder(root), 'node_modules', 'node-llama-cpp', 'dist', 'index.js');
module.exports = { MODEL, ENGINE, isReady, fetchAi, fetchModelFile, unpackPackage, tidyAi, enginePath, modelFile };
