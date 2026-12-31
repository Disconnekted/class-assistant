// Lesson preparation: before class, the app suggests key words with easy meanings, and the main idea of each paragraph.
// The teacher ticks what is right. In class, ticked things are used instead of guessing. Kept in prep.json on this computer.

import { NUMBER, toNumber } from './numbers.mjs';

const START = '^\\W*(?:(?:okay|ok|so|and|now|then|well|right|please|let[\'’]?s|can\\s+you|could\\s+you|help\\s+me|i\\s+want\\s+to)[\\s,.]+)*';
const ONE = `(?:${NUMBER})`;
const WISH = new RegExp(`${START}(?:prepare|prep|get\\s+ready(?=\\s+(?:for\\s+)?(?:the|my|our|today[\'’]?s)?\\s*(?:next\\s+)?(?:lesson|class)\\s.*page))(?:\\s+(?:me\\s+)?(?:a|the|my|our|today[\'’]?s)?\\s*(?:next\\s+)?(?:lesson|class)(?:\\s+(?:on|for|from|with|about))?)?(?:\\s+(?:for\\s+)?(?<here>(?:this|the)\\s+(?:page|passage))|\\s+(?:for\\s+)?pages?\\s+(?<list>${ONE}(?:(?:\\s*(?:,|-|–|to|and|through|until)\\s*)+${ONE})*))?[\\s.!?]*$`, 'i');

/** "Prepare pages 6 to 8" → [6, 7, 8]; "prepare this page" → 'here'. @returns {number[] | 'here' | null} */
export function readPrepWish(text) {
  const match = text.match(WISH);
  if (!match || (!match.groups.here && !match.groups.list && !/lesson|class/i.test(text))) return null;
  return match.groups.list ? readPages(match.groups.list) : 'here';
}
/** "6-8, 10" → [6, 7, 8, 10] */
export function readPages(text) {
  const pages = [];
  for (const [, from, to] of text.matchAll(new RegExp(`(${ONE})(?:\\s*(?:-|–|to|through|until)\\s*(${ONE}))?`, 'gi'))) {
    const first = toNumber(from), last = to ? toNumber(to) : first;
    for (let page = first; page <= Math.min(last, first + 19); page += 1) if (!pages.includes(page)) pages.push(page);
  }
  return pages.slice(0, 20);
}

const flat = (text) => text.toLowerCase().replace(/\s+/g, ' ').trim();
const make = (tag, props = {}, ...children) => { const element = Object.assign(document.createElement(tag), props); element.append(...children); return element; };

/**
 * @param {{$: Function, desktop: object, say: Function, warn: Function, suggest(page): Promise<{words, ideas} | null>, meaningOf(word, page): Promise<{meaning, synonym}>,
 *   showIdea(page, text): void, pagesNamed(number): number[], nameOfPage(page): string, pdf(): string | undefined, here(): number, open(): void}} app
 */
export function createPrep({ $, desktop, say, warn, suggest, meaningOf, showIdea, pagesNamed, nameOfPage, pdf, here, open }) {
  let all = {}; // {[pdf]: {[page]: {words: [{word, forms, meaning, synonym, ok}], ideas: [{text, options, ok}]}}}
  let run = 0;
  const ready = desktop.prep.read().then((saved) => { all = saved; }).catch(() => {});
  const mine = () => all[pdf()] ?? {};
  const keep = () => desktop.prep.write(all).catch(() => warn("I couldn't save the lesson preparation."));

  function draw() {
    const pages = Object.entries(mine()).sort(([a], [b]) => a - b);
    $('prep-pages').replaceChildren(...pages.map(([page, plan]) => drawPage(Number(page), plan)));
    $('prep-help').hidden = Boolean(pages.length);
  }

  /** Draws one page again. The others stay as they are, because the teacher may be typing there. */
  function redraw(page) {
    const fresh = drawPage(page, mine()[page]), old = $('prep-pages').querySelector(`[data-page="${page}"]`);
    if (old) old.replaceWith(fresh); else $('prep-pages').insertBefore(fresh, [...$('prep-pages').children].find((one) => Number(one.dataset.page) > page) ?? null);
    $('prep-help').hidden = true;
  }

  function tick(item, label) {
    const box = make('input', { type: 'checkbox', checked: Boolean(item.ok), title: 'Use this in class' });
    box.setAttribute('aria-label', `Use ${label} in class`);
    box.onchange = () => { item.ok = box.checked; keep(); };
    return box;
  }

  function drawPage(page, plan) {
    const every = make('button', { className: 'link', textContent: 'Tick all' });
    every.onclick = () => { for (const item of [...plan.words, ...plan.ideas]) item.ok = true; keep(); draw(); };
    const gone = make('button', { className: 'link', textContent: 'Remove page' });
    gone.onclick = () => { delete all[pdf()][page]; keep(); draw(); };
    const words = plan.words.map((item) => {
      const box = tick(item, item.word);
      const field = (key, placeholder) => {
        const input = make('input', { value: item[key] ?? '', placeholder, className: key });
        input.setAttribute('aria-label', `${placeholder} of ${item.word}`);
        input.oninput = () => { item[key] = input.value.trim(); item.ok = box.checked = true; keep(); };
        return input;
      };
      const away = make('button', { textContent: '✕', title: `Leave out ${item.word}`, className: 'away' });
      away.onclick = () => { plan.words = plan.words.filter((one) => one !== item); keep(); draw(); };
      return make('li', { className: 'prep-word' }, box, make('strong', { textContent: item.word }), away, field('meaning', 'Meaning'), field('synonym', 'Synonym'));
    });
    const add = make('form', { className: 'prep-add' }, make('input', { placeholder: 'Add a word', maxLength: 40 }), make('button', { textContent: 'Add' }));
    add.onsubmit = async (event) => {
      event.preventDefault();
      const word = add.firstChild.value.trim(), book = pdf();
      if (!word || plan.words.some((one) => flat(one.word) === flat(word))) return;
      add.lastChild.disabled = true;
      const found = await meaningOf(word, page);
      all[book]?.[page]?.words.push({ word, ...found, ok: true }); // the page may have been prepared again meanwhile
      keep();
      if (pdf() === book && mine()[page]) redraw(page);
    };
    const ideas = plan.ideas.map((item, i) => {
      const text = make('button', { className: 'link idea', textContent: item.text.replace(/\s+/g, ' '), title: 'Show it on the page' });
      text.onclick = () => showIdea(page, item.text);
      const other = make('button', { textContent: 'Another sentence', hidden: item.options.length < 2 });
      other.onclick = () => { item.text = item.options[(item.options.indexOf(item.text) + 1) % item.options.length]; item.ok = true; keep(); draw(); showIdea(page, item.text); };
      return make('li', { className: 'prep-idea' }, tick(item, `the main idea of paragraph ${i + 1}`), text, other);
    });
    const section = make('section', { className: 'prep-page' },
      make('div', { className: 'prep-title' }, make('h3', { textContent: `Page ${nameOfPage(page)}` }), every, gone),
      make('h4', { textContent: 'Key words' }), make('ul', {}, ...words), add,
      ...(ideas.length ? [make('h4', { textContent: 'Main ideas' }), make('ul', {}, ...ideas)] : []));
    section.dataset.page = page;
    return section;
  }

  /** Suggests words and ideas for some pages. What was ticked before stays. */
  async function prepare(numbers) {
    await ready;
    const book = pdf(), my = ++run;
    const pages = numbers === 'here' ? [here()] : numbers.flatMap((number) => pagesNamed(number).slice(0, 1));
    open();
    draw();
    if (!pages.length) return { done: false, message: "I couldn't find those pages." };
    const empty = [];
    for (const [i, page] of pages.entries()) {
      $('prep-status').textContent = `Preparing page ${nameOfPage(page)}${pages.length > 1 ? ` (${i + 1} of ${pages.length})` : ''}…`;
      const found = await suggest(page).catch((error) => { console.error(error); return null; });
      if (my !== run || pdf() !== book) return { done: false, message: '' };
      if (!found || !(found.words.length + found.ideas.length)) { empty.push(nameOfPage(page)); continue; }
      const before = mine()[page] ?? { words: [], ideas: [] };
      const words = [...before.words.filter(({ ok }) => ok), ...found.words.filter(({ word }) => !before.words.some((old) => old.ok && flat(old.word) === flat(word)))];
      const ideas = found.ideas.map((idea) => before.ideas.find((old) => old.ok && idea.options.includes(old.text)) ?? idea);
      ideas.push(...before.ideas.filter((old) => old.ok && !ideas.includes(old)));
      (all[book] ??= {})[page] = { words, ideas };
      keep();
      redraw(page);
    }
    $('prep-status').textContent = empty.length ? `I found no passage on page ${empty.join(', ')}.` : '';
    return empty.length === pages.length ? { done: false, message: $('prep-status').textContent } : { done: true, message: 'The suggestions are ready. Tick what is right, and I use it in class.' };
  }

  $('prep-form').onsubmit = async (event) => {
    event.preventDefault();
    const text = $('prep-numbers').value, numbers = text.trim() ? readPages(text) : 'here';
    const { done, message } = await prepare(numbers);
    if (message) (done ? say : warn)(message);
  };

  return {
    prepare, draw,
    /** Stops working on pages when another PDF is opened. */
    leave() { run += 1; $('prep-status').textContent = ''; },
    /** What the teacher ticked for a word, on any page of this PDF. @param {string[]} forms the word in its forms, in small letters */
    word(forms, page) {
      const list = Object.entries(mine()).sort(([a], [b]) => (Number(b) === page) - (Number(a) === page)).flatMap(([, plan]) => plan.words);
      return list.find((item) => item.ok && [flat(item.word), ...(item.forms ?? [])].some((form) => forms.includes(form))) ?? null;
    },
    /** Every ticked word of this PDF that has a meaning, the ones on `page` first. */
    learned: (page) => Object.entries(mine()).sort(([a], [b]) => (Number(b) === page) - (Number(a) === page)).flatMap(([, plan]) => plan.words).filter(({ ok, meaning }) => ok && meaning),
    /** The ticked words of one page, with their meanings. */
    taught: (page) => (mine()[page]?.words ?? []).filter(({ ok, meaning }) => ok && meaning).map(({ word, meaning }) => ({ word, meaning })),
    words: (page) => (mine()[page]?.words ?? []).filter(({ ok }) => ok).map(({ word }) => word),
    ideas: (page) => (mine()[page]?.ideas ?? []).filter(({ ok }) => ok).map(({ text }) => text),
  };
}
