// The "Mistake" button on each line that was heard. What was said, what was done and the page are kept on this computer
// (mistakes.json), so that the mistake can be put right later. Nothing is sent anywhere.

const BEFORE = 3; // how many lines from just before go with a mistake: many instructions lean on the last one
const LINES = 200;

/** All mistakes as plain text, to paste somewhere. */
export function mistakesAsText(list) {
  const time = (when) => new Date(when).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const did = (line) => line.did || 'Nothing';
  return list.map((mistake, index) => [
    `${index + 1}. ${time(mistake.time)}, ${mistake.pages.length > 1 ? 'pages' : 'page'} ${mistake.pages.join(' and ')} of ${mistake.pdf} (version ${mistake.version})`,
    ...mistake.before.map((line) => `   Before: “${line.said}” (${did(line)})`),
    `   Heard: “${mistake.said}”`,
    `   Did: ${did(mistake)}`,
    ...mistake.made.map((mark) => `   Made: ${mark.type} on page ${mark.page}${mark.text ? `, “${mark.text}”` : ''}`),
    ...(mistake.wanted ? [`   Wanted: ${mistake.wanted}`] : []),
  ].join('\n')).join('\n\n');
}

/** @param {{desktop: object, $: Function, say: Function}} parts */
export function createMistakes({ desktop, $, say }) {
  const lines = []; // everything heard since the app opened: {id, time, said, did, pages, pdf, made, finished}
  let list = [];
  let version = '';
  const ready = Promise.all([
    desktop.mistakes.read().then((saved) => { list = saved; tell(); }).catch(() => {}),
    desktop.version().then((number) => { version = number; }).catch(() => {}),
  ]);

  // Told here and not under the page: a message there would take away "Show another".
  function tell(problem = '') {
    $('mistakes').hidden = !list.length && !problem;
    $('mistakes-count').textContent = problem || (list.length === 1 ? '1 mistake saved on this PC.' : `${list.length} mistakes saved on this PC.`);
    $('mistakes-copy').hidden = $('mistakes-remove').hidden = !list.length;
  }
  /** Saves a new list. The old one stays if that fails. */
  async function keep(next) {
    const old = list;
    list = next;
    try { await desktop.mistakes.write(next); tell(); return true; } catch { if (list === next) list = old; tell("I couldn't save that mistake."); return false; }
  }
  const edit = (id, change) => (list.some((mistake) => mistake.id === id) ? keep(list.map((mistake) => (mistake.id === id ? { ...mistake, ...change } : mistake))) : null);

  $('mistakes-copy').onclick = async () => { await desktop.copy(mistakesAsText(list)); say('Copied the mistakes. You can paste them into a message.'); };
  $('mistakes-remove').onclick = async () => {
    if (!await desktop.confirm({ message: list.length === 1 ? 'Remove the saved mistake?' : `Remove all ${list.length} saved mistakes?`, detail: 'Your marks and PDFs stay as they are.', yes: 'Remove' })) return;
    if (await keep([])) for (const button of document.querySelectorAll('#heard-list .mistake[aria-pressed="true"]')) release(button);
  };
  function release(button) {
    button.setAttribute('aria-pressed', 'false');
    button.parentElement.querySelector('.wanted')?.remove();
  }

  function wantedBox(line) {
    const box = document.createElement('input');
    box.className = 'wanted';
    box.placeholder = 'What did you want? (optional)';
    box.setAttribute('aria-label', 'What did you want?');
    let timer;
    const note = () => { clearTimeout(timer); if (box.isConnected) edit(line.id, { wanted: box.value.trim() }); };
    box.oninput = () => { clearTimeout(timer); timer = setTimeout(note, 300); };
    box.onchange = note;
    box.onkeydown = (event) => { if (event.key === 'Enter') box.blur(); };
    return box;
  }

  /** Puts the button on a line. The line is an object that is filled in while the instruction is carried out. */
  function add(item, line) {
    lines.push(line);
    if (lines.length > LINES) lines.shift();
    const button = document.createElement('button');
    button.className = 'mistake';
    button.textContent = 'Mistake';
    button.title = 'Save this as a mistake, so that it can be fixed';
    button.setAttribute('aria-pressed', 'false');
    button.onclick = async () => {
      await ready;
      if (button.getAttribute('aria-pressed') === 'true') {
        release(button);
        keep(list.filter((mistake) => mistake.id !== line.id));
        return;
      }
      button.setAttribute('aria-pressed', 'true');
      const box = wantedBox(line);
      item.append(box);
      box.focus();
      const at = lines.indexOf(line);
      const before = at < 0 ? [] : lines.slice(Math.max(0, at - BEFORE), at).map(({ said, did }) => ({ said, did }));
      const { finished, ...facts } = line;
      if (!await keep([...list, { ...facts, before, wanted: '', version }])) { release(button); return; }
      if (finished) { await finished; if (line.did !== facts.did) edit(line.id, { did: line.did, made: line.made }); } // it was still being carried out
    };
    item.insertBefore(button, item.lastChild);
  }

  return { add };
}
