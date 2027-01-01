// Classes, each with its own PDFs, other files and links. Also the start screen.

const $ = (id) => document.getElementById(id);
const { desktop } = window;
const make = (name, properties = {}, ...children) => { const element = Object.assign(document.createElement(name), properties); element.append(...children); return element; };
const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/**
 * @param app {openPdf(id), warmUp(id), remember(change)}
 * A class is {id, name, files: [{id, name}], links: [{id, name, url}]}.
 */
export async function createClasses(app) {
  let classes = await desktop.classes.read();
  let shown = localStorage.getItem('class') ?? '';
  if (shown && !classes.some(({ id }) => id === shown)) shown = '';
  const find = (id) => classes.find((c) => c.id === id) ?? null;

  function write(next) { classes = next; desktop.classes.write(classes); draw(); }
  function keep(next, what) {
    const before = classes;
    write(next);
    app.remember({ what, undo: () => write(before), redo: () => write(next) });
  }
  const update = (id, change) => classes.map((c) => (c.id === id ? { ...c, ...change } : c));

  function choose(id) {
    shown = id;
    localStorage.setItem('class', id);
    draw();
  }

  async function draw() {
    const pdfs = await desktop.library.list();
    const known = (id) => (find(id) ? id : '');
    const count = (id) => pdfs.filter((pdf) => known(pdf.classId) === id).length;
    $('classes').replaceChildren(...[{ id: '', name: 'All PDFs' }, ...classes].map(({ id, name }) => {
      const button = make('button', { type: 'button', onclick: () => choose(id) }, name, make('span', { className: 'count', textContent: id ? count(id) : pdfs.length }));
      button.setAttribute('aria-current', id === shown);
      return button;
    }));
    const here = find(shown);
    $('class-name').textContent = here?.name ?? 'All PDFs';
    $('class-buttons').hidden = $('material').hidden = !here;
    for (const key of Object.keys(localStorage)) if (key.startsWith('cover ') && !pdfs.some(({ id }) => key === `cover ${id}`)) localStorage.removeItem(key);
    const listed = here ? pdfs.filter((pdf) => pdf.classId === here.id) : pdfs;
    $('no-pdfs').hidden = listed.length > 0;
    $('no-pdfs').textContent = here ? 'No PDFs in this class yet. Open one, or drop files here.' : 'Open a PDF, or drop files here.';
    $('sample').hidden = pdfs.length > 0;
    $('library').replaceChildren(...listed.map((pdf, i) => pdfCard(pdf, here, known(pdf.classId), i === 0)));
    if (here) {
      $('files').replaceChildren(...here.files.map((file) => row(file.name, () => desktop.files.open(file), () => keep(update(here.id, { files: here.files.filter((f) => f.id !== file.id) }), `removing ${file.name}`))),
        ...here.links.map((link) => row(link.name, () => desktop.openLink(link.url), () => keep(update(here.id, { links: here.links.filter((l) => l.id !== link.id) }), `removing ${link.name}`), link.url)));
    }
  }

  function row(name, open, remove, detail) {
    const entry = make('button', { className: 'entry', type: 'button', onclick: open }, name);
    if (detail) entry.append(make('span', { className: 'detail', textContent: detail }));
    const button = make('button', { type: 'button', textContent: 'Remove', onclick: remove });
    button.setAttribute('aria-label', `Remove ${name}`);
    return make('li', {}, entry, button);
  }

  /** The page where a PDF was left, as app.mjs kept it. */
  function coverOf(id) { try { return JSON.parse(localStorage.getItem(`cover ${id}`)) ?? {}; } catch { return {}; } }

  /** A PDF as a card. The one that was open last is large, because a lesson mostly goes on where the last one stopped. */
  function pdfCard({ id, name, opened, marks, classId }, here, itsClass, newest) {
    const { page, of, image } = coverOf(id);
    const date = new Date(opened).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
    const where = page ? `${newest ? 'Where you stopped: page' : 'Page'} ${page} of ${of}` : `Opened ${date}`;
    const detail = [where, marks ? plural(marks, 'mark') : '', !here && itsClass ? find(itsClass).name : ''].filter(Boolean).join(' · ');
    const entry = make('button', { className: 'entry', type: 'button', title: name, onclick: () => app.openPdf(id) },
      make('span', { className: 'cover' }, ...(image ? [make('img', { src: image, alt: '' })] : [])), name.replace(/\.pdf$/i, ''), make('span', { className: 'detail', textContent: detail }));
    const remove = make('button', { type: 'button', textContent: 'Remove', onclick: async () => { if (await desktop.library.remove({ id, name })) draw(); } });
    remove.setAttribute('aria-label', `Remove ${name}`);
    const manage = make('div', { className: 'manage' }, remove);
    if (classes.length) {
      const move = make('select', { onchange: () => movePdf(id, itsClass, move.value) }, new Option('No class', ''), ...classes.map((c) => new Option(c.name, c.id)));
      move.value = itsClass;
      move.setAttribute('aria-label', `Class for ${name}`);
      remove.before(move);
    }
    const item = make('li', { className: newest ? 'newest' : '' }, entry);
    if (newest) item.append(make('div', { className: 'go' }, make('button', { type: 'button', textContent: 'Carry on', onclick: () => app.openPdf(id) }), make('button', { type: 'button', textContent: 'Warm up first', onclick: () => app.warmUp(id) })));
    item.append(manage);
    return item;
  }
  function movePdf(id, from, to) {
    const put = async (classId) => { await desktop.library.move({ id, classId }); draw(); };
    put(to);
    app.remember({ what: 'moving a PDF', undo: () => put(from), redo: () => put(to) });
  }

  // Making and naming a class, and adding a link, use the same small window.
  function askFor({ title, label, value = '', button, second }) {
    $('ask-title').textContent = title;
    $('ask-label').firstChild.textContent = label;
    $('ask-value').value = value;
    $('ask-second').hidden = !second;
    $('ask-second').firstChild.textContent = second ?? '';
    $('ask-second-value').value = '';
    $('ask-done').textContent = button;
    $('ask-window').showModal();
    $('ask-value').select();
    return new Promise((resolve) => {
      let answer = null;
      $('ask-form').onsubmit = (event) => { event.preventDefault(); answer = [$('ask-value').value.trim(), $('ask-second-value').value.trim()]; $('ask-window').close(); };
      $('ask-window').onclose = () => resolve(answer?.[0] ? answer : null);
    });
  }
  $('ask-cancel').onclick = () => $('ask-window').close();
  $('new-class').onclick = async () => {
    const answer = await askFor({ title: 'New class', label: 'Name', button: 'Make class' });
    if (!answer) return;
    const added = { id: crypto.randomUUID(), name: answer[0], files: [], links: [] };
    keep([...classes, added], `making ${added.name}`);
    choose(added.id);
  };
  $('rename-class').onclick = async () => {
    const answer = await askFor({ title: 'Rename class', label: 'Name', value: find(shown).name, button: 'Rename' });
    if (answer) keep(update(shown, { name: answer[0] }), 'renaming a class');
  };
  $('delete-class').onclick = async () => {
    const { id, name } = find(shown);
    if (!await desktop.confirm({ message: `Delete the class “${name}”?`, detail: 'Its PDFs stay under All PDFs. Its list of other files and links goes away.', yes: 'Delete class' })) return;
    keep(classes.filter((c) => c.id !== id), `deleting ${name}`);
    choose('');
  };
  $('add-file').onclick = async () => {
    const files = await desktop.files.choose();
    if (files.length) keep(update(shown, { files: [...find(shown).files, ...files] }), 'adding files');
  };
  $('add-link').onclick = async () => {
    const answer = await askFor({ title: 'Add a link', label: 'Web address', second: 'Name (optional)', button: 'Add link' });
    if (!answer) return;
    let url;
    try { url = new URL(/^https?:\/\//i.test(answer[0]) ? answer[0].replace(/^http:/i, 'https:') : `https://${answer[0]}`); } catch { return; }
    keep(update(shown, { links: [...find(shown).links, { id: crypto.randomUUID(), name: answer[1] || url.hostname.replace(/^www\./, ''), url: url.href }] }), 'adding a link');
  };

  draw();
  return {
    draw,
    nameOf: (id) => find(id)?.name ?? '',
    get shown() { return shown; },
  };
}
