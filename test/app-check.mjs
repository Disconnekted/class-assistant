// Opens the real app and uses it as a person would. Usage: npm run test:app
import { _electron } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

export const root = path.join(import.meta.dirname, '..');
export const out = path.join(tmpdir(), 'class-assistant-check');
export const errors = [];

/** Presses a button that stands in the "More" menu. */
export async function pressMore(page, selector) {
  if (!await page.locator(selector).isVisible()) await page.click('#show-more');
  await page.click(selector);
}

export async function launch({ profile, extra = [], executablePath } = {}) {
  const args = [...(process.platform === 'linux' && process.getuid() === 0 ? ['--no-sandbox', '--disable-gpu'] : []), `--user-data-dir=${profile}`, ...extra];
  const app = await _electron.launch(executablePath ? { executablePath, args } : { args: [...args, root] });
  const page = await app.firstWindow();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.waitForSelector('#welcome');
  await page.waitForFunction(() => document.querySelector('#classes').children.length);
  return {
    app, page,
    message: () => page.textContent('#message'),
    shot: (name) => page.screenshot({ path: path.join(out, `${name}.png`) }),
    count: (selector) => page.locator(selector).count(),
    async say(text, expected) {
      await page.evaluate(() => { document.querySelector('#message').textContent = ''; });
      await page.fill('#command', text);
      await page.press('#command', 'Enter');
      await page.waitForFunction(() => document.querySelector('#message').textContent, null, { timeout: 15000 });
      await page.waitForTimeout(450);
      const got = await page.textContent('#message');
      console.log(`> ${text}\n  ${got}`);
      if (expected) assert.match(got, expected);
    },
    async ready() { await page.waitForFunction(() => /^(Ready|This PDF is made)/.test(document.querySelector('#message').textContent), null, { timeout: 30000 }); },
    async openFile(file) {
      await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, file);
      if (await page.locator('#welcome-open').isVisible()) await page.click('#welcome-open'); else await pressMore(page, '#open');
      await page.waitForFunction((name) => document.querySelector('#file-name').textContent === name, path.basename(file), { timeout: 15000 });
      await this.ready();
      await page.waitForTimeout(500);
    },
    async saveAs(file) {
      await app.evaluate(({ dialog }, f) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: f }); }, file);
      await pressMore(page, '#save');
      await page.waitForFunction(() => document.querySelector('#message').textContent.startsWith('Saved as'), null, { timeout: 15000 });
    },
    /** The marks saved for the PDF opened last. */
    async marks() {
      const library = path.join(profile, 'library');
      const infos = readdirSync(library, { recursive: true }).filter((file) => String(file).endsWith('info.json')).map((file) => path.join(library, file));
      const newest = infos.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
      return JSON.parse(readFileSync(newest, 'utf8')).marks ?? [];
    },
    /** As if the speech recogniser had written these words. */
    async hear(text, teacher = true) {
      await app.evaluate(({ BrowserWindow }, message) => BrowserWindow.getAllWindows()[0].webContents.send('speech', message), { type: 'heard', id: Date.now(), text, teacher });
      // The answer is ready when the line about these words is no longer changing.
      let answer = null;
      for (let same = 0; same < 4;) { await page.waitForTimeout(120); const now = await page.evaluate((said) => { const item = document.querySelector('#heard-list li'); return item?.firstChild.textContent === said ? item.lastChild.textContent : null; }, text); same = now === answer && now !== null ? same + 1 : 0; answer = now; }
      return answer;
    },
    async drag(from, to, steps = 8) { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps }); await page.mouse.up(); await page.waitForTimeout(100); },
  };
}

const printPage = (app, html, file) => app.evaluate(async ({ BrowserWindow }, [page, to]) => {
  const hidden = new BrowserWindow({ show: false });
  await hidden.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(page)}`);
  process.getBuiltinModule('node:fs').writeFileSync(to, await hidden.webContents.printToPDF({}));
  hidden.destroy();
}, [html, file]);

export const printFile = (app, from, to) => app.evaluate(async ({ BrowserWindow }, [source, file]) => {
  const hidden = new BrowserWindow({ show: false });
  await hidden.loadFile(source);
  process.getBuiltinModule('node:fs').writeFileSync(file, await hidden.webContents.printToPDF({ preferCSSPageSize: true }));
  hidden.destroy();
}, [from, to]);

/** Prints the question sheet, and then a PDF that is only a picture of it. */
async function makeSheets(app, folder) {
  const files = ['Questions.pdf', 'Scan.pdf'].map((name) => path.join(folder, name));
  await app.evaluate(async ({ BrowserWindow }, [source, sheet, scan]) => {
    const fs = process.getBuiltinModule('node:fs');
    const hidden = new BrowserWindow({ show: false, width: 816, height: 1056, webPreferences: { offscreen: true } });
    const print = async (file) => fs.writeFileSync(file, await hidden.webContents.printToPDF({ preferCSSPageSize: true }));
    await hidden.loadFile(source);
    await print(sheet);
    await hidden.webContents.insertCSS('body{margin:96px!important}');
    hidden.webContents.setZoomFactor(1);
    await new Promise((resolve) => setTimeout(resolve, 500));
    const picture = (await hidden.webContents.capturePage()).toDataURL();
    await hidden.loadURL(`data:text/html,${encodeURIComponent('<style>@page{size:Letter;margin:0}body{margin:0}img{width:8.5in;height:10.9in;display:block}</style><img>')}`);
    await hidden.webContents.executeJavaScript(`new Promise((done) => { const i = document.querySelector('img'); i.onload = done; i.src = ${JSON.stringify(picture)}; })`);
    await print(scan);
    hidden.destroy();
  }, [path.join(root, 'tools', 'questions.html'), ...files]);
  return files;
}

if (process.argv[1] === import.meta.filename) {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const profile = path.join(out, 'profile');
  let t = await launch({ profile });
  const { page } = t;
  await t.shot('1-home');
  await page.click('#sample');
  await t.ready();
  await t.say("Everyone highlight the sentence 'The frog leapt above the water'", /^Highlighted on page 1\.$/); // the same sentence is on page 2, which isn't shown
  assert.equal(await t.count('polygon'), 1);
  await page.click('#undo');
  await t.say('highlight water', /Highlighted on page 1\. Those words appear 2 times/);
  await page.click('#next');
  assert.match(await t.message(), /number 2 of 2, on page 1/);
  await page.click('#undo');
  assert.equal(await t.count('polygon'), 0);
  await page.click('#redo');
  assert.equal(await t.count('polygon'), 1);
  await t.say('go back to page 1', /Went to page 1/);
  await t.say('highlight a dragonfly turned away just in thyme in blue', /closest match/);
  await t.say('underline the first sentence of the third paragraph', /Underlined on page 1/);
  assert.ok(await t.count('polyline.underline') >= 1);
  await t.say('Write a note next to amphibians that says, lives on land and in water', /Note added on page 1/);
  await t.say('highlight every metamorphosis in the whole book in pink', /2 places/);
  await t.say('highlight the volcano erupted', /couldn't find/);
  await t.say('go to page 9', /couldn't find page 9/);

  // Acting on a guess, and choosing another place
  await t.say('underline the part about how frogs breathe', /Underlined the closest match/);
  assert.equal(await page.locator('#next').isVisible(), true);
  await page.click('#next');
  assert.match(await t.message(), /number 2 of/);
  await t.say('undo', /Undid the underline/);

  // Passages
  await t.say('go to page 1');
  await page.waitForTimeout(700);
  await t.say('underline the verbs in the second paragraph', /Underlined \d+ verbs/);
  await t.say('make them green', /Made it green/);
  await t.say('highlight a word that means jumped', /Highlighted “leapt” for “jumped”/);
  await t.say('A synonym for damp is moist', /Wrote “= moist” by “damp” on page 1/);
  await t.say('A synonym for damp is moist', /already there/);
  await t.say('What does amphibians mean?', /amphibians?: /);
  assert.ok(await t.count('#word-senses .part') > 0);
  await t.shot('2-passages');
  await page.click('#word-close');
  await t.say('The main idea of the third paragraph is that frogs live in water and on land', /Wrote the main idea on page 1/);
  await t.say('highlight the main idea of the first paragraph', /Highlighted/);
  await t.say('underline the next sentence', /Underlined on page 1/);
  await t.say('circle the word dragonfly', /Circled/);
  await t.say('highlight the title', /Highlighted on page 1/);

  await t.say('Look at paragraph two', /Here, on page 1/);
  assert.ok(await t.count('.found') > 0);
  await t.say('Amphibians is a noun', /Wrote “noun” by “amphibians”/);
  await t.say('Cross out the word insects', /Crossed out/);
  await t.say('highlight from frogs are to in water', /Highlighted/);
  await t.say('put a star next to paragraph three', /Put ★/);

  // Deleting asks first, and can be undone
  const all = await t.count('polygon:not(.found)');
  await page.fill('#command', 'delete all my highlights in the whole book');
  await page.press('#command', 'Enter');
  await page.waitForSelector('#ask:not([hidden])');
  assert.match(await page.textContent('#ask-text'), /Delete \d+ highlights in the whole book\?/);
  assert.equal(await t.count('polygon:not(.found)'), all);
  await page.click('#yes');
  assert.equal(await t.count('polygon:not(.found)'), 0);
  await page.click('#undo');
  assert.equal(await t.count('polygon:not(.found)'), all);

  await t.say('underline the transition words', /Underlined \d+ transition words/);
  await t.say('Underline the main ideas', /Underlined \d+ main ideas/);
  await t.say('highlight the supporting details', /Highlighted \d+ supporting details/);
  await t.say('highlight the main idea and supporting details in paragraph one', /1 main idea and \d+ supporting details/);
  await t.shot('3-ideas');
  await t.say('Synonym for damp', /Wrote “= moist, .+” by “damp”/);
  await t.say('Opposite of small', /Wrote “≠ large” by “small”/);

  // Deleting and undoing by typing
  const askFor = async (text) => { await t.page.fill('#command', text); await t.page.press('#command', 'Enter'); await t.page.waitForSelector('#ask:not([hidden])'); };
  const onPage = () => t.count('.mark:not(.found), polygon:not(.found)');
  await t.say('underline the title');
  const shown = await onPage();
  await askFor('Delete all annotations');
  assert.match(await t.page.textContent('#ask-text'), /^Delete \d+ marks on this page\? The other \d+ in this book will stay\./);
  await t.say('no', /Kept/);
  await askFor('Delete all annotations in the whole book');
  assert.match(await t.page.textContent('#ask-text'), /^Delete \d+ marks in the whole book\?/);
  assert.equal(await onPage(), shown);
  await t.say('no', /Kept/);
  await askFor('Delete all annotations in the whole book');
  await t.say('yes', /^Deleted \d+ marks/);
  assert.equal(await onPage(), 0);
  await t.say('delete everything', /no marks/);
  await t.say('undo', /^Undid deleting \d+ marks/);
  assert.equal(await onPage(), shown);
  await askFor('delete the underline on the title');
  await t.say('undo', /Nothing was deleted/);
  await t.say('undo that', /^Undid/);

  // Find, and the list of marks
  await page.keyboard.press('Control+f');
  await page.fill('#find-text', 'frog');
  assert.match(await page.textContent('#find-count'), /1 of \d+/);
  await page.keyboard.press('Escape');
  assert.equal(await t.count('.found'), 0);
  await pressMore(page, '#show-marks');
  assert.ok(await t.count('#marks-list li') > 5);
  await page.click('#marks-close');
  await page.click('#class-view');
  await page.waitForTimeout(700);
  await t.shot('2-class-view');
  assert.equal(await page.locator('header').isVisible(), false);
  await page.click('#class-leave');
  await page.waitForTimeout(600);
  await t.say('highlight the part about cooking pasta', /couldn't find anything about/);
  await t.say('Finish page 12 for Friday', /Added to your tasks: Finish page 12\. Due/);
  assert.equal(await page.textContent('#show-tasks'), 'Tasks (1)');

  await page.click('#undo');
  assert.equal(await page.textContent('#show-tasks'), 'Tasks');
  await page.click('#redo');

  // By hand, on page 1
  await t.say('go to page 1');
  await page.waitForTimeout(700);
  for (let i = 0; i < 4; i++) await page.click('#zoom-out'); // so that the whole page fits
  await page.waitForTimeout(500);
  const box = await page.locator('.page').first().boundingBox();
  const at = (x, y) => [box.x + box.width * x, box.y + box.height * y];
  const before = await t.count('polygon');
  await page.click('[data-tool="highlight"]');
  await t.drag(at(0.2, 0.225), at(0.6, 0.225));
  assert.ok(await t.count('polygon') > before, 'highlighter by hand');
  const drawn = await t.count('polyline');
  await page.click('[data-tool="pen"]');
  await t.drag(at(0.3, 0.6), at(0.5, 0.65));
  assert.equal(await t.count('polyline'), drawn + 1);
  await page.click('[data-tool="note"]');
  await page.mouse.click(...at(0.2, 0.7));
  await page.keyboard.type('Check this with a partner before the lesson on Friday');
  await page.click('[data-tool="move"]');
  const notes = await t.count('text');
  assert.ok(notes >= 3);
  await t.drag(at(0.25, 0.705), at(0.35, 0.8));
  await t.shot('2-marks');
  await page.click('[data-tool="eraser"]');
  await page.mouse.click(...at(0.4, 0.625));
  assert.equal(await t.count('polyline'), drawn, 'eraser');
  await page.click('#undo');
  assert.equal(await t.count('polyline'), drawn + 1);
  await t.saveAs(path.join(out, 'saved.pdf'));
  const kept = [await t.count('polygon'), await t.count('text'), await t.count('polyline'), await t.count('polyline.underline')];
  await t.app.close();

  // Everything is still there after closing
  t = await launch({ profile });
  await t.page.waitForSelector('#library .entry');
  // Classes
  await t.page.click('#new-class');
  await t.page.fill('#ask-value', 'Reading O2');
  await t.page.click('#ask-done');
  await t.page.waitForFunction(() => document.querySelector('#class-name').textContent === 'Reading O2');
  assert.equal(await t.count('#library li'), 0);
  await t.page.click('#add-link');
  await t.page.fill('#ask-value', 'drive.google.com/drive');
  await t.page.fill('#ask-second-value', 'Books');
  await t.page.click('#ask-done');
  await t.page.waitForSelector('#files li');
  await t.page.click('#classes button >> nth=0');
  await t.page.selectOption('#library select', { label: 'Reading O2' });
  await t.page.waitForTimeout(200);
  await t.page.click('#classes button >> nth=1');
  await t.page.waitForSelector('#library .entry');
  await t.shot('3-home-again');
  await t.page.click('#library .entry');
  await t.ready();
  assert.deepEqual([await t.count('polygon'), await t.count('text'), await t.count('polyline'), await t.count('polyline.underline')], kept);
  assert.equal(await t.page.textContent('#show-tasks'), 'Tasks (1)');
  await t.openFile(path.join(out, 'saved.pdf'));
  await t.shot('4-saved-copy');

  // A vocabulary list explains its own words
  const list = path.join(out, 'Word list.pdf');
  await printPage(t.app, `<h1>Voca List</h1><table><tr><th>No.<th>Word<th>Korean Meaning<th>English Definition</tr>${[['research', '[명] 연구, 조사', 'a careful look at something'], ['victim', '[명] 피해자, 희생자', 'a hurt person'], ['definitely', '[부] 분명히, 틀림없이', 'surely'], ['explore', '[동] 탐험하다, 조사하다', 'to look around a place'], ['layer', '[명] 층, 겹', 'one sheet of something on another'], ['amphibian', '[명] 양서류', 'an animal that lives in water and on land']].map((row, i) => `<tr><td>${i + 1}<td>${row.join('<td>')}</tr>`).join('')}</table>`, list);
  await t.openFile(list);
  await t.page.click('#home');
  await t.page.click('#library .entry >> text=Sample');
  await t.ready();
  await t.say('What does amphibians mean?', /amphibians: an animal that lives in water and on land/);
  await t.shot('4-word-list');

  // Answers, and the same sheet as a scan
  const sheets = await makeSheets(t.app, out);
  for (const sheet of sheets) {
    await t.openFile(sheet);
    await t.say('Write metamorphosis in question 1', /Wrote “metamorphosis” for question 1/);
    await t.say('The answer to question 2 is B', /Circled choice B/);
    await t.say('Number five a is gills', /question 5a on page 1/);
    await t.say('Write gills in question 5a', /question 5a on page 1/);
    await t.say('Write lungs in question 5a', /question 5a on page 1/);
    assert.equal(await t.count('text'), 2, 'a new answer replaces the old one');
    await t.say('highlight is a frog an amphibian', /Highlighted (on|the closest match on) page 1/);
    await t.shot(`5-${path.basename(sheet, '.pdf')}`);
  }
  // Lines counted inside a paragraph, on a printed page and in two scanned columns
  const passage = path.join(out, 'Passage.pdf');
  const crooked = path.join(root, 'test', 'passage-scan.pdf');
  await printFile(t.app, path.join(root, 'tools', 'passage.html'), passage);
  for (const file of [passage, crooked]) {
    await t.openFile(file);
    await t.say('Underline paragraph 2, line 3', /^Underlined line 3 of paragraph 2 on page 1/);
    await t.say('Highlight the last line of paragraph one', /^Highlighted the last line of paragraph 1 on page 1/);
    await t.say('Underline paragraph 1 line 9', /has only 3 lines/);
    await t.say('Underline paragraph 3 line 1 on page 2', /^Underlined line 1 of paragraph 3 on page 2/);
    await t.page.waitForTimeout(400);
    assert.deepEqual((await t.marks()).map(({ text }) => text.trim().slice(0, 24)), ['wings. The oldest bees f', 'depends on their quiet a', 'Maps became better too. ']);
    await t.shot(`6-${path.basename(file, '.pdf')}`);
  }
  await t.say('Synonym for dancer', /I don't know an everyday synonym for “dancer”/);
  await t.say('go to page 2'); // both pages may be on the screen beside the panel
  await t.page.waitForTimeout(700);
  await t.say('Underline danger', /It is on page 1/);
  await t.say('go to page 1');
  await t.page.waitForTimeout(700);
  await t.say('Underline danger and write some synonyms', /^Underlined on page 1\. Wrote “= /);
  await t.say('Highlight the word hive and write its meaning', /Wrote what “hive” means/);
  await t.shot('6-words');
  // Pages side by side
  const book = path.join(out, 'Book.pdf');
  const lines = ['The first frog sat on a stone.', 'The first bird sat in a tree.'];
  await printPage(t.app, `<title>Book</title>${Array.from({ length: 8 }, (_, i) => `<div style="break-after:page;font:16pt Arial"><h1>Unit ${i + 1}</h1><p>${lines.join('<br>')}<p>This is page ${i + 1} of the book. It is short.</div>`).join('')}`, book);
  await t.openFile(book);
  const inView = () => t.page.locator('.page:visible').evaluateAll((pages) => pages.sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left).map((page) => Number(page.dataset.number)));
  await t.say('Show pages 3 and 6 together', /^Showing pages 3 and 6 side by side/);
  assert.deepEqual(await inView(), [3, 6]);
  await t.say('On the right page, underline line 2', /^Underlined line \d on page 6|^Underlined line 2 on page 6/);
  await t.say('Highlight line 1 on the left page', /on page 3/);
  assert.deepEqual((await t.marks()).map(({ boxes }) => boxes[0].page), [6, 3]);
  await t.shot('7-side-by-side');
  await t.say('also show page 8', /^Showing pages 3, 6 and 8/);
  await t.say('close page 6', /^Closed page 6/);
  assert.deepEqual(await inView(), [3, 8]);
  await t.say('show pages 1 and 2 side by side', /pages 1 and 2/);
  await t.say('next page', /^Showing pages 3 and 4/);
  assert.deepEqual(await inView(), [3, 4]);
  await t.say('go to page 7', /^Went to page 7/);
  assert.equal((await inView()).length, 8);
  await t.page.click('#side-by-side');
  await t.page.waitForSelector('#side-by-side[aria-pressed="true"]');
  assert.deepEqual(await inView(), [7, 8]);
  await t.say('back to one page', /^Showing page 7/);
  assert.equal((await inView()).length, 8);
  assert.match(await t.page.textContent('#page-number'), /^Page 7 of/);
  // The board
  await t.openFile(passage);
  await t.say('Start a mind map about honeybees', /^Started a mind map about honeybees/);
  await t.say('Add habitat, food and enemies', /^Added “Habitat”, “Food”, “Enemies”/);
  await t.say('Add hive under habitat', /^Added “Hive” to “Habitat”/);
  await t.say('Underline paragraph 2, line 1', /on page 1/);
  const boxes = () => t.page.locator('#board .box .words > span:last-of-type').allTextContents();
  assert.deepEqual(await boxes(), ['Habitat', 'Food', 'Enemies', 'Hive']);
  await t.say('hide everything', /^Hid/);
  await t.say('show the next one', /^Showing “Habitat”/);
  assert.equal(await t.count('#board .covered'), 3);
  await t.say('undo', /^Undid/);
  assert.equal(await t.count('#board .covered'), 4);
  await t.shot('8-mind-map');
  for (const text of ['Let me explain the life cycle of a frog.', 'First the frog lays its eggs in the water.', 'Then the eggs hatch into tadpoles.', 'Highlight paragraph one.', 'Next, they grow legs.', 'Finally, it becomes an adult frog, and it all starts again.', 'Does that make sense?']) await t.hear(text);
  assert.deepEqual(await boxes(), ['The frog lays its eggs in the water', 'The eggs hatch into tadpoles', 'They grow legs', 'It becomes an adult frog']);
  assert.equal(await t.page.inputValue('#board-kind'), 'cycle');
  assert.ok(await t.page.evaluate(() => { const space = document.querySelector('#board-space'); return space.scrollWidth <= space.clientWidth && space.scrollHeight <= space.clientHeight; }), 'the whole drawing fits');
  assert.equal((await t.marks()).at(-1).type, 'highlight', 'instructions still work during an explanation');
  await t.shot('8-explained');
  await t.say('make it a timeline', /^Changed it to timeline/);
  await t.say('close the board', /^Closed the board/);
  await t.say('show the board', /^Showing “The life cycle of a frog”/);
  await t.say('close the board', /^Closed the board/);
  // Marks are drawn as with a pen, and kept at once
  await t.openFile(passage);
  const strokes = () => t.page.evaluate(() => document.getAnimations().filter(({ effect }) => effect.target?.closest('.page')).length);
  await t.page.waitForFunction(() => !document.getAnimations().some(({ effect }) => effect.target?.closest('.page')));
  const already = (await t.marks()).length;
  await t.say('Highlight paragraph 3', /^Highlighted/);
  assert.ok(await strokes() >= 1, 'the highlight is being drawn');
  assert.equal((await t.marks()).length, already + 1);
  await t.say('undo', /^Undid/);
  assert.equal(await strokes(), 0);
  await t.say('circle the word hive', /^Circled/);
  assert.equal(await strokes(), 1);
  await t.page.waitForFunction(() => !document.getAnimations().some(({ effect }) => effect.target?.closest('.page')), null, { timeout: 5000 });
  await t.say('undo', /^Undid/);
  await t.say('redo', /again/);
  assert.equal(await strokes(), 0, 'what comes back is simply there');
  await t.say('undo', /^Undid/);
  // Colours with a meaning, and marks that are hidden for a while
  await t.say('Highlight the main ideas', /^Highlighted/);
  await t.say('Underline the transition words', /^Underlined/);
  assert.deepEqual(await t.page.locator('#key span').allTextContents(), ['Main idea', 'Transition words']);
  assert.equal(new Set((await t.marks()).filter(({ meaning }) => meaning === 'links').map(({ color }) => color)).size, 1);
  const seenMarks = () => t.page.locator('.page svg:is(.under, .over) > *').count();
  const allSeen = await seenMarks(), stored = (await t.marks()).length;
  await t.say('Hide the marks', /^Hidden/);
  assert.equal(await seenMarks(), 0);
  assert.equal((await t.marks()).length, stored, 'hidden marks are kept');
  assert.ok(await t.page.isHidden('#key'));
  await t.say('Show the marks', /^Showing the marks/);
  assert.equal(await seenMarks(), allSeen);
  await t.say('Hide the marks', /^Hidden/);
  await t.say('undo', /^Undid/);
  assert.ok(await seenMarks() > 0, 'undo is about marks that can be seen');
  await t.say('undo', /^Undid/);
  assert.ok(await t.page.isHidden('#key'));
  // The page comes closer for a moment, and goes back to its size
  await t.say('Highlight paragraph 2, line 2', /^Highlighted/);
  await t.page.waitForFunction(() => getComputedStyle(document.querySelector('#pages')).transform !== 'none', null, { timeout: 3000 });
  await t.page.waitForFunction(() => getComputedStyle(document.querySelector('#pages')).transform === 'none', null, { timeout: 8000 });
  await t.say('undo', /^Undid/);
  // One branch of the mind map comes forward
  await t.say('Start a mind map about bees', /^Started/);
  await t.say('Add home and food', /^Added/);
  await t.say('Add hive under home', /^Added/);
  await t.say('Show only home', /^Only “Home”/);
  assert.equal(await t.count('#board .box:not(.away)'), 2);
  await t.say('undo', /^Showing everything/);
  assert.equal(await t.count('#board .box'), 3, 'the ideas are still there');
  await t.say('Show only home', /^Only “Home”/);
  await t.say('Hide the marks', /^Hidden/);
  await t.say('Show the marks', /^Showing the marks/);
  await t.say('Show everything', /^Showing everything/);
  assert.equal(await t.count('#board .away'), 0);
  await t.say('close the board', /^Closed the board/);
  // What a teacher says in pieces
  await t.openFile(passage);
  for (const text of ['Highly', 'Paragraph two.', 'Line one.']) await t.hear(text);
  await t.page.waitForTimeout(400);
  assert.match((await t.marks()).at(-1).text, /^Inside the hive, every bee has a job.*Older\s*$/);
  assert.deepEqual(errors, []);
  await t.app.close();
  console.log(`Passed. Screenshots: ${out}`);
}
