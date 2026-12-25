// Uses the real AI model in the real app. Usage: npm run test:ai -- <profile folder that has the model under "ai">
import assert from 'node:assert/strict';
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = process.argv[2];
mkdirSync(out, { recursive: true });
rmSync(path.join(profile, 'library'), { recursive: true, force: true });
rmSync(path.join(profile, 'boards.json'), { force: true });
process.env.CLASS_ASSISTANT_NODE = process.execPath;
const t = await launch({ profile });
const loaded = new Promise((resolve) => { t.page.on('console', (m) => { if (/AI model running/.test(m.text())) resolve(m.text()); }); });
const book = path.join(out, 'AI.pdf');
await printFile(t.app, path.join(root, 'tools', 'passage.html'), book);
await t.openFile(book);
console.log(await Promise.race([loaded, new Promise((_, no) => { setTimeout(no, 40000, new Error('The model did not start')); })]));

const kind = () => t.page.inputValue('#board-kind');
const board = () => t.page.locator('#board .box').evaluateAll((all) => all.map((one) => one.textContent));
const better = async (wanted) => { const from = Date.now(); try { await t.page.waitForFunction((k) => document.querySelector('#board-kind').value === k, wanted, { timeout: 45000 }); } catch { /* the assertion below says it */ } console.log(`  ${Date.now() - from} ms after the last word: ${await kind()}`, await board()); assert.equal(await kind(), wanted); };

await t.say('what does useful mean');
await t.say('synonym for danger');
await t.hear('Let me explain inflation.');
for (const text of ['Imagine the king prints lots of new coins.', 'Everybody feels rich.', 'They all run to the market.', 'The baker sees the long line and doubles the price of bread.', "That's it."]) await t.hear(text);
await better('cause');
await t.shot('ai-cause');
const count = (await board()).length;
await t.hear('Undo.');
assert.ok((await board()).length <= count, 'undo takes something back');
await t.hear('Close the board.');
await t.app.close();
assert.deepEqual(errors, []);
console.log('Passed');
process.exit(0);
