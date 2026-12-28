// Many ways to talk about a passage, on a story, a text with headings and an essay. Without the AI model, so only what rules can find.
// Each line is [what was heard, what the app must answer (null: it must do nothing), how each new mark must start].
// Usage: npm run test:passage
import assert from 'node:assert/strict';
import { mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { errors, launch, out, printFile, root } from './app-check.mjs';

const profile = path.join(out, 'passage');
rmSync(profile, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const t = await launch({ profile });
const book = path.join(out, 'Passages.pdf');
await printFile(t.app, path.join(root, 'tools', 'passages.html'), book);
await t.openFile(book);

const LINES = [
  '1. A story',
  ['Highlight what Joon shouted.', /3 lines of speech/, ['“Hold', '“The wind', '“So your']],
  ['Highlight the dialogue.', /3 lines of speech/, ['“Hold', '“The wind', '“So your']],
  ['Highlight what Mina said.', /couldn't find what Mina says/, []],
  ['Highlight the sentence that tells us why Mina cried.', /closest/, ['Mina was so disappointed']],
  ['Highlight the lesson that Mina learned.', /closest/, ['Mina learned']],
  ['Underline where the kite was found.', /closest/, ['Finally, they found']],
  ['Underline the feelings.', /4 feeling words/, ['happily', 'disappointed', 'cried', 'calm']],
  ['Highlight the characters.', /6 characters/, ['Mina', 'grandfather', 'brother', 'Joon', 'farmer', 'friend']],
  ['Circle all the names.', /5 names/, ['Mina', 'Joon', 'Mina', 'Joon', 'Mina']],
  ['Highlight the time words.', /time words/, ['At first', 'Suddenly', 'Finally', 'That night']],
  ['Highlight the setting.', /Only the AI model/, []],
  ['Circle the word farmer every time you see it.', /3 places/, ['farmer', 'farmer', 'farmer']],
  ['Underline the last three words of the first paragraph.', /^Underlined/, ['brother Joon shouted']],
  ['Number the paragraphs.', /^Numbered 4/, ['1', '2', '3', '4']],
  ['Highlight the answer to question four.', /question 4/, ['Mina learned']],
  ['Look at question two.', /Here/, []],
  ['Spotlight the answer to question two.', /dim/, []], ['Show the whole page.', /whole page/, []], ['Spotlight the verbs.', /Tell me a paragraph/, []],
  ['Highlight the part where Mina cried.', /closest|Highlighted/, ['Mina was so']],
  ['Remember to mark the characters.', null, []],
  ['Where does it say the kite had a hole?', null, []], ['Number three, what do you think?', null, []], ['Check your answers with a partner.', null, []],
  '2. A text with headings',
  ['Go to page two.', /page 2/, []],
  ['Highlight the heading better habits.', /^Highlighted/, ['Better Habits']],
  ['Highlight the paragraph under better habits.', /^Highlighted/, ['Going to bed']],
  ['Underline the first sentence of the section how much is enough.', /^Underlined/, ['Most children']],
  ['Underline the topic sentence of paragraph two.', /^Underlined/, ['During deep sleep']],
  ['Underline the supporting details in the second paragraph.', /details/, ['During', 'Muscles', 'If you']],
  ['Underline the examples.', /1 example/, ['For instance']],
  ['Highlight the reasons.', /2 reasons/, ['For instance', 'Homework, noise']],
  ['Highlight the cause and underline the effect.', /causes.*effects/, ['If you are ill', 'For instance', 'doctors often', 'the brain']],
  ['Underline the advice.', /2 pieces of advice/, ['Going to bed', 'You should also']],
  ['Underline the passive sentences.', /1 passive sentence/, ['Muscles are repaired']],
  ['Underline the relative clauses in paragraph one.', /2 relative clauses/, ['who sleep well', 'who stay up late']],
  ['Highlight the present perfect.', /present perfect/, ['have discovered']],
  ['Highlight the if sentence.', /if sentence/, ['If you are ill']],
  '3. An essay',
  ['Next page please.', /page 3/, []],
  ["Highlight the writer's opinion.", /opinion/, ['In my opinion']],
  ['Highlight the first reason and the second reason.', /First of all.*Secondly/, ['First of all', 'Secondly']],
  ['Highlight the counterargument.', /counterargument/, ['Some people argue']],
  ['Underline the opinions.', /4 opinions/, ['Some people love', 'In my opinion', 'Some people argue', 'Schools should']],
  ['Underline the words that show contrast.', /3 contrast words/, ['but', 'but', 'Although']],
  ['Highlight personality and expensive in yellow.', /2 places/, ['personality', 'expensive']],
  ['Underline cost too much and only worn at school.', /2 places/, ['cost too much', 'only worn']],
  ['Cross out the sentence about the robot.', /^Crossed/, ['He says he feels']],
  ['The writer gives an example here.', null, []], ['What is his opinion?', null, []], ['Let’s talk about the reasons.', null, []],
];

const words = (mark) => (mark.text ?? '').replace(/\s+/g, ' ').trim();
let lines = 0;
const failed = [];
for (const line of LINES) {
  if (typeof line === 'string') { console.log(`\n${line}`); continue; }
  const [said, answer, starts] = line;
  lines += 1;
  const old = new Set((await t.marks()).map(({ id }) => id));
  let got = await t.hear(said);
  for (let i = 0; i < 20 && answer && !answer.test(got ?? ''); i += 1) { await t.page.waitForTimeout(150); got = await t.page.evaluate(() => document.querySelector('#heard-list li')?.lastChild.textContent); }
  await t.page.waitForTimeout(100);
  const made = (await t.marks()).filter(({ id }) => !old.has(id)).map(words);
  let wrong = answer ? !answer.test(got) && `answered “${got}”` : got && `answered “${got}”`;
  if (!wrong && (made.length !== starts.length || starts.some((start, i) => !made[i].startsWith(start)))) wrong = `marked ${JSON.stringify(made)}`;
  if (wrong) failed.push(said);
  console.log(`  ${wrong ? 'WRONG' : 'ok   '} ${said}${wrong ? `  ${wrong}` : ''}`);
  for (let i = 0; made.length && i < 3 && (await t.marks()).length > old.size; i += 1) await t.hear('Undo that.');
}

// The last marks can be changed without saying again where they are.
await t.hear('Highlight expensive.');
await t.hear('Actually, underline it instead.');
assert.deepEqual((await t.marks()).map((mark) => [mark.type, words(mark)]), [['underline', 'expensive.']]);
assert.equal((await t.marks()).length, 1);
await t.hear('Go to page one.');
assert.match(await t.hear('Highlight it instead.'), /another page/);
await t.hear('Undo that.');
await t.hear('Undo that.');

// The questions under the story, each with the sentence that answers it
await t.hear('Go to page one.');
await t.page.waitForTimeout(500);
await t.hear("Let's check the answers.");
await t.page.waitForFunction(() => /1 of 4/.test(document.querySelector('#card-label').textContent), null, { timeout: 20000 });
assert.equal(await t.page.textContent('#card-title'), 'Who gave Mina the kite?');
assert.equal(await t.page.isVisible('#card-answer'), false, 'the answer waits');
await t.shot('check-question');
for (const [question, place] of [['Who gave', /./], ['Why did Mina', /cried/], ['How did Joon', /./], ['What lesson', /calm friend/]]) {
  assert.ok((await t.page.textContent('#card-title')).startsWith(question));
  await t.hear('Show the answer.');
  assert.match(await t.page.textContent('#card-answer'), place);
  assert.ok(await t.count('polygon.found') > 0, `the place is shown for “${question}”`);
  if (question === 'Why did Mina') await t.shot('check-answer');
  if (question !== 'What lesson') await t.hear('Next question.');
}
await t.hear('Close the card.');
await t.app.close();
assert.deepEqual(errors, []);
console.log(`\n${lines - failed.length} of ${lines} lines right`);
process.exit(failed.length ? 1 : 0);
