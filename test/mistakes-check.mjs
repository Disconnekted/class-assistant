// The "Mistake" button on the lines that were heard: what is saved, taking it back, and that it is still there after closing.
// Usage: npm run test:mistakes
import assert from 'node:assert/strict';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'mistakes');
rmSync(profile, { recursive: true, force: true });
let t = await launch({ profile });
const book = path.join(out, 'Session.pdf');
await printFile(t.app, path.join(root, 'tools', 'session.html'), book);
await t.openFile(book);
const file = path.join(profile, 'mistakes.json');
const saved = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []);
const press = async (row) => { await t.page.locator('#heard-list li').nth(row).locator('.mistake').click(); await t.page.waitForTimeout(400); };
const panel = () => t.page.evaluate(() => { document.querySelector('#panel').hidden = document.querySelector('#heard').hidden = false; });

await panel();
await t.hear('Highlight paragraph two.');
await t.hear('Underline the first line.');
await t.hear('Highlight quick check.');
await t.hear('My dog is brown.', false);
assert.equal(await t.page.locator('#heard-list .mistake').count(), 4, 'a button on every line');
assert.equal(await t.page.isVisible('#mistakes'), false);

await press(2); // Underline the first line
let [one] = saved();
assert.equal(one.said, 'Underline the first line.');
assert.match(one.did, /^Underlined/);
assert.deepEqual(one.pages, [1]);
assert.equal(one.pdf, 'Session.pdf');
assert.match(one.version, /^\d+\.\d+\.\d+$/);
assert.equal(one.made.length, 1);
assert.equal(one.made[0].type, 'underline');
assert.equal(one.before[0].said, 'Highlight paragraph two.');
assert.equal((await t.marks()).length, 2, 'reporting leaves the marks alone');

await t.page.keyboard.type('the first line of the last paragraph'); // the box has the cursor
await t.hear('Circle the title.'); // the lesson goes on while typing
await t.page.waitForTimeout(700);
assert.equal(saved()[0].wanted, 'the first line of the last paragraph');
await t.page.keyboard.press('Enter');

await press(1); // someone else
assert.match(saved()[1].did, /someone else/);
await press(1);
assert.equal(saved().length, 1, 'a second press takes it back');
await press(2); // Highlight quick check: not on this page
assert.match(saved()[1].did, /page 3/);
assert.equal(await t.page.textContent('#mistakes-count'), '2 mistakes saved on this PC.');
await t.shot('mistakes');

// A voice that may be the teacher's: an instruction is carried out, other talk is not. "That was me" does what the line says.
let size = (await t.marks()).length;
await t.hear('Delete all annotations.');
await t.hear('Yes.', 'maybe');
assert.equal((await t.marks()).length, size, 'a yes from an unsure voice deletes nothing');
await t.hear('No, keep them.');
assert.match(await t.hear('Highlight the first sentence.', 'maybe'), /ighlighted/);
assert.match(await t.hear('I went there on Sunday.', 'maybe'), /^Someone else/);
await t.hear('Underline paragraph three.', false);
size = (await t.marks()).length;
await t.page.click('#heard-list li:first-child .was-me');
await t.page.waitForTimeout(800);
assert.equal((await t.marks()).length, size + 1);
assert.match(await t.page.textContent('#heard-list li:first-child .outcome'), /^Underlined/);
await t.app.close();

t = await launch({ profile });
await t.openFile(book);
await panel();
assert.equal(await t.page.textContent('#mistakes-count'), '2 mistakes saved on this PC.');
await t.page.click('#mistakes-copy');
const text = await t.app.evaluate(({ clipboard }) => clipboard.readText());
console.log(text);
assert.match(text, /Heard: “Underline the first line\.”/);
assert.match(text, /Wanted: the first line of the last paragraph/);
await t.app.evaluate(({ dialog }) => { dialog.showMessageBox = async () => ({ response: 0 }); });
await t.page.click('#mistakes-remove');
await t.page.waitForTimeout(400);
assert.deepEqual(saved(), []);
assert.equal(await t.page.isVisible('#mistakes'), false);

// The list of things to test: a problem takes along what was heard, and the answers are still there after opening again.
const tests = () => JSON.parse(readFileSync(path.join(profile, 'tests.json'), 'utf8'));
const answer = async (id, name) => { await t.page.locator(`[data-test="${id}"] .answers button`, { hasText: name }).click(); await t.page.waitForTimeout(250); };
await t.hear('Highlight the title.');
await t.page.click('#show-tests');
await answer('glide', 'Problem');
await t.page.keyboard.type('It was too slow');
await t.page.waitForTimeout(600);
assert.equal(tests().glide.note, 'It was too slow');
assert.equal(tests().glide.heard.said, 'Highlight the title.');
await answer('glide', 'Problem');
assert.equal(tests().glide.note, 'It was too slow', 'pressed again: nothing is lost');
await t.say('Circle the title');
await answer('line', 'Problem');
assert.equal(tests().line.heard.said, 'Circle the title', 'also what was typed');
assert.match(tests().line.heard.did, /ircled/);
await answer('line', 'Problem');
await answer('note', 'Works');
await answer('map', 'Works');
await answer('map', 'Works'); // taken back
assert.deepEqual(Object.keys(tests()).sort(), ['glide', 'note']);
assert.match(await t.page.textContent('#show-tests'), /2\/\d+/);
await t.page.click('[data-test="line"] .phrase');
assert.equal(await t.page.inputValue('#command'), 'Underline paragraph 2, line 3');
await t.shot('to-test');
await t.page.click('#class-view');
await t.page.waitForTimeout(500);
assert.equal(await t.page.isVisible('#tests'), false, 'the class does not see it');
assert.equal(await t.page.isVisible('#show-tests'), false);
await t.page.keyboard.press('Escape');
await t.page.waitForTimeout(500);
await t.page.reload(); await t.page.waitForTimeout(1200);
assert.match(await t.page.textContent('#show-tests'), /2\/\d+/);
await t.page.click('#show-tests');
assert.equal(await t.page.inputValue('[data-test="glide"] input'), 'It was too slow');
await t.shot('to-test-home');

await t.app.close();
assert.deepEqual(errors, []);
console.log('Passed.');
process.exit(0);
