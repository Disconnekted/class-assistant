// Lesson preparation: suggestions for a page, what the teacher ticks, and that class uses it. Usage: npm run test:prep
import assert from 'node:assert/strict';
import { readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { pressMore, errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'prep');
rmSync(profile, { recursive: true, force: true });
let t = await launch({ profile });
const book = path.join(out, 'Session.pdf');
await printFile(t.app, path.join(root, 'tools', 'session.html'), book);
await t.openFile(book);
const saved = () => Object.values(JSON.parse(readFileSync(path.join(profile, 'prep.json'), 'utf8')))[0];
const last = async () => (await t.marks()).at(-1);

await pressMore(t.page, '#show-prep');
await t.page.fill('#prep-numbers', '1');
await t.page.click('#prep-form button');
await t.page.waitForSelector('.prep-page', { timeout: 40000 });
await t.page.waitForTimeout(500);
const words = await t.page.locator('.prep-word strong').allTextContents();
const meanings = await t.page.locator('.prep-word .meaning').evaluateAll((all) => all.map((one) => one.value));
const synonyms = await t.page.locator('.prep-word .synonym').evaluateAll((all) => all.map((one) => one.value));
console.log(words.map((word, i) => `${word}: ${meanings[i]} (${synonyms[i]})`).join('\n'));
console.log((await t.page.locator('.prep-idea .idea').allTextContents()).join('\n'));
assert.deepEqual(words.slice(0, 5), ['exercise', 'traffic', 'weather', 'safety', 'choice'], 'the words the book names come first');
assert.ok(words.length <= 8);
assert.ok(meanings.every(Boolean), 'every word has a meaning');
assert.equal(await t.page.locator('.prep-idea').count(), 3);
await t.shot('prep');

// Nothing is used before it is ticked.
await t.hear('Highlight the key words.');
assert.notEqual((await t.marks()).length, 1);
await t.hear('Undo.');

const first = t.page.locator('.prep-word').first();
await first.locator('.meaning').fill('my own easy meaning');
await first.locator('.synonym').fill('mysynonym');
await first.locator('.synonym').press('Tab');
assert.equal(await first.locator('input[type="checkbox"]').isChecked(), true, 'a change ticks it');
const idea = t.page.locator('.prep-idea').nth(1);
await idea.locator('button:last-child').click();
const chosen = (await t.page.locator('.prep-idea .idea').nth(1).textContent()).trim();
await t.page.waitForTimeout(300);
assert.equal(saved()[1].ideas[1].ok, true);

await t.hear('Highlight the key words.');
assert.equal((await t.marks()).length, 1, 'only the word that was ticked');
assert.equal((await last()).text.toLowerCase(), words[0]);
assert.ok(Math.max(...(await last()).boxes[0].corners.map(([, y]) => y)) < 600, 'in the passage, not in the list above it');
await t.hear('Undo.');
await t.hear('Underline the main idea of paragraph two.');
assert.equal((await last()).text.replace(/\s+/g, ' '), chosen);
await t.hear('Undo.');
await t.hear('Underline the main ideas.');
assert.ok((await t.marks()).some((mark) => mark.text.replace(/\s+/g, ' ') === chosen));
await t.hear('Undo.');
assert.match(await t.hear(`What does ${words[0]} mean?`), /my own easy meaning/);
await t.hear(`Synonym for ${words[0]}.`);
assert.match((await last()).text, /mysynonym/);
await t.hear('Undo.');

// Suggesting again keeps what was ticked, and a word can be added.
await t.hear('Prepare page one.');
await t.page.waitForFunction(() => document.querySelector('#prep-status').textContent === '', null, { timeout: 40000 });
assert.equal(await t.page.locator('.prep-word .meaning').first().inputValue(), 'my own easy meaning');
await t.page.fill('.prep-add input', 'morning');
await t.page.click('.prep-add button');
await t.page.waitForTimeout(1500);
assert.ok((await t.page.locator('.prep-word strong').allTextContents()).includes('morning'));
await t.app.close();

t = await launch({ profile });
await t.openFile(book);
await t.page.waitForTimeout(3000);
assert.match(await t.hear(`What does ${words[0]} mean?`), /my own easy meaning/, 'still there after closing');
await t.app.close();
assert.deepEqual(errors, []);
console.log('Passed');
process.exit(0);
