// The PDFs the app keeps, each in its own folder: the untouched PDF, and the marks made on it.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');

// Written to one side first, so a crash can never leave half a file.
const replaceFile = async (file, data) => {
  const temporary = `${file}.${Math.random().toString(36).slice(2)}.tmp`;
  await fs.writeFile(temporary, data);
  await fs.rename(temporary, file);
};

function createLibrary(root) {
  const folderOf = (id) => {
    if (!/^[0-9a-f]{32}$/.test(id)) throw new Error('Unknown PDF');
    return path.join(root, id);
  };
  const readInfo = async (id) => ({ id, ...JSON.parse(await fs.readFile(path.join(folderOf(id), 'info.json'), 'utf8')) });

  let queue = Promise.resolve(); // one change at a time, in order
  const inTurn = (work) => { const result = queue.then(work); queue = result.catch(() => {}); return result; };
  const writeInfo = (id, change) => inTurn(async () => {
    const { id: _, ...info } = await readInfo(id).catch(() => ({ id }));
    await replaceFile(path.join(folderOf(id), 'info.json'), JSON.stringify({ ...info, ...change }));
  });

  return {
    async list() {
      const ids = await fs.readdir(root).catch(() => []);
      const found = await Promise.all(ids.map((id) => readInfo(id).catch(() => null)));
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
      return { ...(await readInfo(id)), bytes };
    },
    save: (id, { marks, page }) => writeInfo(id, { marks, page }),
    move: (id, classId) => writeInfo(id, { classId }),
    // The words read from scanned pages, kept so that each page is only read once.
    readScans: async (id) => JSON.parse(await fs.readFile(path.join(folderOf(id), 'scans.json'), 'utf8').catch(() => '[]')),
    writeScans: (id, scans) => inTurn(() => replaceFile(path.join(folderOf(id), 'scans.json'), JSON.stringify(scans))),
    remove: (id) => inTurn(() => fs.rm(folderOf(id), { recursive: true, force: true })),
    settled: () => queue,
  };
}

module.exports = { createLibrary, replaceFile };
