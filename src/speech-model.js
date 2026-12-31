// Fetches a speech model once: a free one that then runs on this computer without the internet. The recogniser is here, the reading voice in own-voice.js.
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const bunzip = require('unbzip2-stream');
const tar = require('tar-stream');

const NAME = 'sherpa-onnx-nemo-parakeet-tdt-0.6b-v2-int8';
const SHARED = {
  'decoder.int8.onnx': '4d097bae3bac5c96018d5293ba39f1b657296102b142affda40378f38b020f41',
  'joiner.int8.onnx': '77a29f3e5ac7d37074e0af465391b80f314015d5b97f0f90c6c7767f1d56f428',
  'tokens.txt': 'ec182b70dd42113aff6c5372c75cac58c952443eb22322f57bbd7f53977d497d',
};
const MODEL = {
  name: NAME,
  url: `https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${NAME}.tar.bz2`,
  what: 'speech recogniser', space: '1.2 GB',
  size: 482424263, // only for showing progress; the publisher may pack the same files again
  // The versions that were tested with this app: file name to SHA-256. The publisher replaced the first with the
  // second on 2026-12-25 under the same address. Compare a new one with these before adding it.
  versions: [
    { ...SHARED, 'encoder.int8.onnx': '92a10bd9c23936ea0566c29f963bc57c2a5df4261b6a8921c39abea66557ca8b' },
    { ...SHARED, 'encoder.int8.onnx': '322ac1c128de1cdd1b4cf562059483858552c1f308e3f897ef240b223aeac27e', 'encoder.int8.weights': '483e3c45b49d75c5b98663d4b0b34d6b3106a71b2eeb49438553fea47d172cc8' },
  ],
};

const folderOf = (root, model = MODEL) => path.join(root, model.name);
const isReady = (root, model) => fs.existsSync(path.join(folderOf(root, model), 'complete'));

async function download(fetch, file, report, model) {
  const mark = `${file}.tag`; // which upload the part belongs to, so that two different ones are never joined
  let have = fs.existsSync(file) && fs.existsSync(mark) ? fs.statSync(file).size : 0;
  let response = await fetch(model.url, have ? { headers: { Range: `bytes=${have}-`, 'If-Range': fs.readFileSync(mark, 'utf8') } } : {});
  if (response.status === 416) { have = 0; response = await fetch(model.url, {}); }
  if (!response.ok) throw new Error(`The download was refused (${response.status}). Please try again later.`);
  if (response.status !== 206) have = 0; // the server started again from the beginning
  const size = have + (Number(response.headers.get('content-length')) || model.size - have);
  const tag = response.headers.get('etag');
  if (tag) fs.writeFileSync(mark, tag); else fs.rmSync(mark, { force: true });
  await pipeline(response.body, new Transform({
    transform(chunk, _encoding, done) { have += chunk.length; report({ step: 'download', part: Math.min(1, have / size) }); done(null, chunk); },
  }), fs.createWriteStream(file, { flags: have ? 'a' : 'w' }));
  if (have < size) throw new Error('The connection dropped. Press Download to carry on from where it stopped.');
}

/** Unpacks the files that are needed and returns their fingerprints: name to SHA-256. */
async function unpack(archive, folder, report, model = MODEL) {
  const wanted = new Set(model.versions.flatMap(Object.keys));
  const size = fs.statSync(archive).size, prints = {};
  let read = 0;
  const extract = tar.extract();
  extract.on('entry', (header, stream, next) => {
    const name = path.posix.basename(header.name);
    if (header.type !== 'file' || !wanted.has(name)) { stream.on('end', next); stream.resume(); return; }
    const hash = createHash('sha256');
    pipeline(stream, new Transform({ transform(chunk, _encoding, done) { hash.update(chunk); done(null, chunk); } }), fs.createWriteStream(path.join(folder, name)))
      .then(() => { prints[name] = hash.digest('hex'); next(); }, (error) => extract.destroy(error));
  });
  await pipeline(fs.createReadStream(archive), new Transform({
    transform(chunk, _encoding, done) { read += chunk.length; report({ step: 'unpack', part: read / size }); done(null, chunk); },
  }), bunzip(), extract);
  return prints;
}

const isKnown = (prints, model = MODEL) => model.versions.some((version) => Object.keys(version).length === Object.keys(prints).length && Object.entries(version).every(([name, print]) => prints[name] === print));

/** Downloads, checks and unpacks the model. Picks up where it stopped if the internet drops. */
async function fetchModel(root, fetch, report, model = MODEL) {
  if (isReady(root, model)) return;
  const FULL = `The disk is full. This needs about ${model.space} free while it sets up.`;
  const folder = folderOf(root, model), archive = `${folder}.part`;
  const clear = () => { for (const old of [archive, `${archive}.tag`]) fs.rmSync(old, { force: true }); };
  fs.mkdirSync(folder, { recursive: true });
  try { await download(fetch, archive, report, model); } catch (error) {
    if (error.code === 'ENOSPC') throw new Error(FULL);
    if (/^The /.test(error.message)) throw error;
    throw new Error('The connection dropped. Check the internet, then press Download to carry on from where it stopped.');
  }
  let prints;
  try { prints = await unpack(archive, folder, report, model); } catch (error) {
    fs.rmSync(folder, { recursive: true, force: true });
    if (error.code === 'ENOSPC') throw new Error(FULL);
    clear();
    throw new Error('The file arrived damaged. Press Download to fetch it again.');
  }
  clear();
  if (!isKnown(prints, model)) {
    fs.rmSync(folder, { recursive: true, force: true });
    throw new Error(`The ${model.what} on the publisher's website has changed, so it wasn't installed. Your internet is fine. Class Assistant needs an update for this.`);
  }
  fs.writeFileSync(path.join(folder, 'complete'), JSON.stringify(prints));
}

/** Removes the speech models and half downloads that a newer one has replaced. Only once the new one works. */
async function tidySpeech(root) {
  if (!isReady(root)) return;
  for (const name of fs.readdirSync(root).filter((one) => /^sherpa-onnx-[\w.-]+$/.test(one) && one !== MODEL.name)) await fs.promises.rm(path.join(root, name), { recursive: true, force: true });
}

module.exports = { MODEL, folderOf, isReady, fetchModel, tidySpeech, unpack, isKnown };
