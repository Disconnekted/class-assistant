// The PDFs the app keeps, each in its own folder: the untouched PDF, and the marks made on it.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');

// Another program, such as a virus scanner, can hold a file for a moment.
const patiently = async (work) => {
  for (let tries = 0; ; tries += 1) {
    try { return await work(); } catch (error) {
      if (tries === 5 || !['EBUSY', 'EPERM', 'EACCES', 'EMFILE'].includes(error.code)) throw error;
      await new Promise((resolve) => { setTimeout(resolve, 60 * 2 ** tries); });
    }
  }
};

// Written to one side first, so a crash can never leave half a file.
const replaceFile = async (file, data) => {
  const temporary = `${file}.${Math.random().toString(36).slice(2)}.tmp`;
  const handle = await fs.open(temporary, 'w');
  try { await handle.writeFile(data); await handle.sync(); } finally { await handle.close(); } // on the disk before it takes the old one's place
  await patiently(() => fs.rename(temporary, file));
};

const readText = (file) => patiently(() => fs.readFile(file, 'utf8')).catch((error) => { if (error.code === 'ENOENT') return null; throw error; });
/**
 * Reads something saved. Only a file that isn't there counts as empty: if it can't be read, this fails, so that
 * nothing is written over it. A damaged file is set aside, and the copy from the change before it is used.
 */
const readSaved = async (file, empty) => {
  const text = await readText(file);
  if (text === null) return empty;
  try { return JSON.parse(text); } catch {
    await fs.copyFile(file, `${file}.damaged`);
    const older = await readText(`${file}.bak`);
    try { return JSON.parse(older) ?? empty; } catch { return empty; }
  }
};
/** Writes something that readSaved reads, and keeps the version before it. */
const writeSaved = async (file, value) => {
  const before = await readText(file);
  let good = false;
  try { good = before !== null && Boolean(JSON.parse(before)); } catch { /* damaged: the older copy is better */ }
  if (good) await replaceFile(`${file}.bak`, before);
  await replaceFile(file, JSON.stringify(value));
};

const LOST = 'Recovered PDF.pdf'; // the PDF is there, but its name was damaged

function createLibrary(root) {
  const folderOf = (id) => {
    if (!/^[0-9a-f]{32}$/.test(id)) throw new Error('Unknown PDF');
    return path.join(root, id);
  };
  const readInfo = async (id) => { const info = await readSaved(path.join(folderOf(id), 'info.json'), null); return info && { id, ...info }; };

  let queue = Promise.resolve(); // one change at a time, in order
  const inTurn = (work) => { const result = queue.then(work); queue = result.catch(() => {}); return result; };
  const writeInfo = (id, change) => inTurn(async () => {
    const { id: _, ...info } = await readInfo(id) ?? {};
    await writeSaved(path.join(folderOf(id), 'info.json'), { ...info, ...change });
  });

  return {
    async list() {
      const ids = await fs.readdir(root).catch(() => []);
      const found = await Promise.all(ids.map(async (id) => {
        try { return await readInfo(id) ?? await fs.access(path.join(folderOf(id), 'document.pdf')).then(() => ({ id, name: LOST, opened: 0 })); } catch { return null; }
      }));
      return found.filter(Boolean).sort((a, b) => b.opened - a.opened)
        .map(({ id, name, opened, marks, classId }) => ({ id, name, opened, classId, marks: marks?.length ?? 0 }));
    },
    async add(name, bytes, classId) {
      const id = createHash('sha256').update(bytes).digest('hex').slice(0, 32);
      const file = path.join(folderOf(id), 'document.pdf');
      await fs.mkdir(folderOf(id), { recursive: true });
      await fs.access(file).catch(() => replaceFile(file, bytes));
      await writeInfo(id, { name, opened: Date.now(), ...(classId && { classId }) });
      return readInfo(id);
    },
    async open(id) {
      const bytes = await fs.readFile(path.join(folderOf(id), 'document.pdf'));
      await writeInfo(id, { opened: Date.now() });
      return { name: LOST, ...(await readInfo(id)), bytes };
    },
    save: (id, { marks, page }) => writeInfo(id, { marks, page }),
    move: (id, classId) => writeInfo(id, { classId }),
    // The words read from scanned pages, kept so that each page is only read once.
    readScans: async (id) => JSON.parse(await fs.readFile(path.join(folderOf(id), 'scans.json'), 'utf8').catch(() => '[]')),
    writeScans: (id, scans) => inTurn(() => replaceFile(path.join(folderOf(id), 'scans.json'), JSON.stringify(scans))),
    // What each sentence means, in numbers, so that a book is only worked through once.
    async readMeanings(id) {
      try {
        const bytes = await fs.readFile(path.join(folderOf(id), 'meanings.bin'));
        const start = 4 + bytes.readUInt32LE(0);
        const texts = JSON.parse(bytes.subarray(4, start).toString('utf8'));
        const vectors = new Float32Array(new Uint8Array(bytes.subarray(start)).buffer);
        return Array.isArray(texts) && vectors.length % texts.length === 0 ? { texts, vectors } : null;
      } catch { return null; }
    },
    writeMeanings: (id, { texts, vectors }) => inTurn(async () => {
      const words = Buffer.from(JSON.stringify(texts)), length = Buffer.alloc(4);
      length.writeUInt32LE(words.length);
      if (await fs.access(folderOf(id)).then(() => true, () => false)) await replaceFile(path.join(folderOf(id), 'meanings.bin'), Buffer.concat([length, words, Buffer.from(vectors.buffer, vectors.byteOffset, vectors.byteLength)]));
    }),
    remove: (id) => inTurn(() => fs.rm(folderOf(id), { recursive: true, force: true })),
    settled: () => queue,
  };
}

module.exports = { createLibrary, readSaved, writeSaved };
