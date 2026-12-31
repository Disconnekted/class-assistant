// Questions, the word quiz, picking a student and groups, first without the AI model and then with a pretend one. Usage: npm run test:activities
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'activities');
rmSync(profile, { recursive: true, force: true });
const t = await launch({ profile });
const { page } = t;
const book = path.join(out, 'Session.pdf');
await printFile(t.app, path.join(root, 'tools', 'session.html'), book);
await t.openFile(book);
const text = (id) => page.textContent(`#${id}`);
const open = () => page.isVisible('#card');
const check = (name) => console.log(`  ok    ${name}`);
const pretend = (questions) => t.app.evaluate(({ ipcMain, BrowserWindow }, made) => {
  const send = (message) => BrowserWindow.getAllWindows()[0].webContents.send('ai', message);
  ipcMain.removeHandler('ai-status');
  ipcMain.handle('ai-status', () => ({ ready: true, possible: true, gigabytes: 3 }));
  for (const name of ['ai-load', 'ai-ask', 'ai-rest']) ipcMain.removeAllListeners(name);
  ipcMain.on('ai-load', () => setTimeout(send, 50, { type: 'loaded', on: 'pretend' }));
  // The first question is there long before the rest.
  ipcMain.on('ai-ask', (_event, { id, job, ask }) => { if (job === 'questions') setTimeout(send, 200, { type: 'part', id, answer: made.slice(0, 1) }); setTimeout(send, job === 'questions' ? 2500 : 200, { type: 'answer', id, took: 100, answer: job === 'questions' ? made : job === 'gist' ? { idea: `Idea about ${ask.paragraph.split(' ')[0]}.` } : { meaning: 'an easy word' } }); });
}, questions);

// Without the model: a sentence with a gap.
await t.hear('Ask a question about paragraph two.');
await page.waitForFunction(() => !document.querySelector('#card-show').hidden, null, { timeout: 20000 });
assert.match(await text('card-label'), /paragraph 2/);
assert.match(await text('card-title'), /______/);
assert.equal(await page.isVisible('#card-answer'), false, 'the answer waits');
const marksBefore = (await t.marks()).length;
await t.hear('Okay, show the answer.');
const answer = await text('card-answer');
assert.ok(answer.length > 1 && !(await text('card-title')).includes(answer));
assert.equal((await t.marks()).length, marksBefore, 'showing where the answer is leaves no mark');
assert.ok(await t.count('polygon.found') > 0, 'the sentence is shown on the page');
await page.waitForTimeout(900);
assert.ok(await page.evaluate(() => { const box = document.querySelector('polygon.found').getBoundingClientRect(); return box.top > document.querySelector('#viewer').getBoundingClientRect().top && box.right <= document.querySelector('#card').getBoundingClientRect().left && box.bottom < innerHeight; }), 'the card does not cover it');
await t.shot('activity-gap');
await t.hear('Close the question.');
assert.equal(await open(), false);
assert.equal(await t.count('polygon.found'), 0);
check('a question without the AI model');

// Names, and turns.
await t.hear('Pick a student.');
assert.equal(await page.isVisible('#names'), true, 'asks for the names first');
await page.locator('#names').click();
await page.keyboard.type('Ann\nBen\nCho\nDan\nEve\nFin\nGus');
await t.hear('Pick a student.'); // with the cursor still in the box
assert.match(await page.inputValue('#names'), /^Ann[^]*Gus$/, 'what was typed is kept');
await page.locator('#names').blur();
await page.click('#card-close');
await page.locator('#names-list button', { hasText: 'Gus' }).click();
const turns = [];
for (let i = 0; i < 6; i += 1) { await t.hear(`Pick ${i % 2 ? 'someone else' : 'a student'}.`); turns.push(await text('card-title')); }
assert.ok(!turns.includes('Gus') && new Set(turns).size >= 5, turns.join());
await t.shot('activity-pick');
await t.hear('Make groups of three.');
assert.equal(await t.count('#card-groups li'), 2);
await t.shot('activity-groups');
await page.keyboard.press('Escape');
assert.equal(await open(), false);
assert.deepEqual(JSON.parse(readFileSync(path.join(profile, 'students.json'), 'utf8'))[''].away, ['Gus']);
check('names, turns and groups');

// A word quiz from words of the page, and from a word that was asked about.
await t.hear('What does advantages mean?');
await t.hear('Quiz them on the words.');
await page.waitForFunction(() => !document.querySelector('#card-options').hidden, null, { timeout: 40000 });
assert.equal(await t.count('#card-options button'), 4);
await t.shot('activity-quiz');
await t.hear('The answer is C.');
assert.equal(await t.count('#card-options .right'), 1);
const first = await text('card-title');
await t.hear('Next word.');
assert.notEqual(await text('card-title'), first);
assert.equal(await t.count('#card-options .right'), 0);
await t.hear('Pick a student.');
assert.equal(await page.isVisible('#card-who'), true, 'the quiz stays, with a name');
await page.click('#card-close');
check('a word quiz');

// With the model.
await pretend([
  { question: 'Why is walking better for the air?', answer: 'because fewer cars and buses are on the road' },
  { question: 'What does walking wake up?', answer: 'the body' },
  { question: 'What do students drink?', answer: 'warm chocolate milk' },
]);
await page.reload();
await page.waitForSelector('#welcome');
await page.locator('#library .entry').first().click();
await t.ready();
await page.waitForTimeout(1500);
await t.hear('Now ask them a question about the second paragraph.');
await page.waitForFunction(() => !document.querySelector('#card-show').hidden, null, { timeout: 20000 });
assert.equal(await text('card-title'), 'Why is walking better for the air?');
assert.doesNotMatch(await text('card-label'), /of/, 'the first one is shown before the others are written');
await page.waitForFunction(() => /1 of 2/.test(document.querySelector('#card-label').textContent), null, { timeout: 8000 });
assert.match(await text('card-label'), /1 of 2/, 'the one that the passage does not answer is left out');
assert.match(await text('card-starter'), /because/);
await page.click('#class-view');
await page.waitForTimeout(900);
await t.hear('Show the answer.');
await t.shot('activity-class-view');
assert.match(await text('card-answer'), /fewer cars/);
await t.hear('Next question.');
assert.match(await text('card-title'), /wake up/);
// Other instructions go on working behind the card.
await t.hear('Underline paragraph two line one.');
assert.ok((await t.marks()).length > marksBefore);
await t.hear('Close the question.');
await t.hear('Ask a question about paragraph two.');
await page.waitForFunction(() => !document.querySelector('#card-show').hidden, null, { timeout: 8000 });
await t.hear('Next question.');
assert.match(await text('card-title'), /better for the air/, 'the next one is still being written');
await page.waitForFunction(() => /wake up/.test(document.querySelector('#card-title').textContent), null, { timeout: 8000 });
await t.hear('Close the question.');
await t.hear('Ask a question about paragraph two. Pick a student.');
await page.waitForFunction(() => !document.querySelector('#card-show').hidden, null, { timeout: 20000 });
assert.equal(await page.isVisible('#card-who'), true, 'both were done');
await t.hear('Close it.');
await t.hear('Give them five minutes. Then put them in pairs.');
assert.equal(await page.isVisible('#timer'), true);
assert.equal(await t.count('#card-groups li'), 3);
await t.hear('Close the groups.');
await t.hear('Some students believe that walking is the better choice.');
assert.equal(await open(), false);
check('questions from the AI model');

// Easier and harder questions about the same part.
await t.hear('Ask a question about paragraph two.');
await page.waitForFunction(() => !document.querySelector('#card-show').hidden, null, { timeout: 20000 });
await t.hear('Ask a harder question.');
await page.waitForFunction(() => /of 3/.test(document.querySelector('#card-label').textContent), null, { timeout: 20000 });
assert.match(await text('card-label'), /^Harder question about paragraph 2/);
await t.hear('Next question.'); await t.hear('Next question.');
assert.match(await text('card-title'), /writer|own/, "the last one asks for the students' ideas");
await t.hear('Make it easier.');
await page.waitForFunction(() => /^Question about paragraph 2/.test(document.querySelector('#card-label').textContent), null, { timeout: 20000 });
await t.hear('Close the question.');
check('easier and harder');

// Everybody thinks, and then all answer at once.
await t.hear('Everybody answers.');
await page.waitForFunction(() => !document.querySelector('#card-count').hidden, null, { timeout: 20000 });
assert.match(await text('card-count'), /^Think… \d+$/);
assert.equal(await t.count('#card-options button'), 4);
assert.match(await text('card-starter'), /A = 1, B = 2/);
await t.shot('activity-together');
await t.hear('Three, two, one.');
assert.equal(await text('card-count'), 'Show your answer!');
assert.equal(await t.count('#card-options .right'), 0);
await t.hear('Show the answer.');
assert.equal(await text('card-options').then(() => page.textContent('#card-options .right')), await page.evaluate(() => document.querySelector('#card-options .right').textContent));
assert.equal(await page.isVisible('#card-count'), false);
await t.hear('Close the question.');
check('everybody answers');

// Words come back in a later lesson, and a missed one comes twice.
const file = path.join(profile, 'reviews.json'), day = (back) => { const date = new Date(); date.setDate(date.getDate() - back); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`; };
const saved = () => JSON.parse(readFileSync(file, 'utf8'));
assert.ok(Object.keys(saved()['']).length >= 3 && saved()[''].advantages.days[0] === day(0), 'the words of this lesson are kept');
await t.hear("Review last week's words.");
await page.waitForTimeout(700);
assert.match(await page.textContent('#message'), /no words from earlier lessons/i);
const word = (name, meaning, more) => ({ word: name, meaning, days: [day(7)], step: 0, due: day(6), ...more });
await page.evaluate((list) => window.desktop.reviews.write({ '': list }), { village: word('village', 'A small town'), harvest: word('harvest', 'Time to pick the crops', { missed: true }), brave: word('brave', 'Not afraid') });
await page.reload();
await page.waitForSelector('#welcome');
await page.locator('#library .entry').first().click();
await t.ready();
await t.hear("Review last week's words.");
await page.waitForFunction(() => /1 of 3/.test(document.querySelector('#card-label').textContent), null, { timeout: 8000 });
assert.match(await text('card-label'), /^Words from last week/);
assert.equal(await text('card-title'), 'Time to pick the crops', 'the missed one is first');
await t.hear('Show the answer.');
await t.hear('They missed that one.');
assert.match(await text('card-label'), /1 of 4/, 'it comes once more');
await t.shot('activity-review');
await page.waitForTimeout(700);
assert.equal(saved()[''].harvest.due, day(-1));
await t.hear('Next word.');
await page.locator('#card-options button', { hasText: /village|brave/ }).first().click();
await t.hear('Close the quiz.');
check('words of earlier lessons');

// The main idea beside each paragraph: one undo takes all of them away.
const before = (await t.marks()).length;
await t.hear('Write the main idea next to each paragraph.');
await page.waitForFunction(() => /^Wrote \d+ main ideas/.test(document.querySelector('#message').textContent), null, { timeout: 15000 });
await page.waitForTimeout(300);
const ideas = (await t.marks()).slice(before);
assert.ok(ideas.length >= 2 && ideas.every(({ type, text }) => type === 'note' && /^\d: Idea about \S+$/.test(text)), JSON.stringify(ideas));
await t.hear('Undo that.');
assert.equal((await t.marks()).length, before);
await t.hear('Everyone, summarize paragraph two.');
await page.waitForTimeout(600);
assert.equal((await t.marks()).length, before, 'that was for the students');
await t.hear('Can you summarize paragraph two?');
await page.waitForFunction(() => /^Wrote the main idea/.test(document.querySelector('#message').textContent), null, { timeout: 15000 });
await page.waitForTimeout(300);
assert.equal((await t.marks()).length, before + 1);
check('main ideas beside the paragraphs');
await t.app.close();
assert.deepEqual(errors, []);
console.log('Passed');
process.exit(0);
