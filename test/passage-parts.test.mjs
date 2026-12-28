import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseInstruction as parse } from '../src/renderer/command.mjs';
import { readActivity } from '../src/renderer/activity-talk.mjs';
import { countedParagraphs } from '../src/renderer/places.mjs';
import { isExercise, isProse, quotesIn } from '../src/renderer/passage-parts.mjs';

const act = (said) => parse(said).commands?.[0]?.action;

test('hears which part of a passage is wanted', () => {
  for (const said of ['Highlight the examples.', 'Underline the reasons.', 'Highlight the dialogue.', "Highlight the writer's opinion.", 'Circle the time words.', 'Underline the relative clauses in paragraph one.']) {
    assert.equal(act(said), 'markParts', said);
  }
  assert.equal(act('Highlight the answer to question three.'), 'markAnswer');
  assert.equal(act('Number the paragraphs.'), 'number');
  assert.equal(act('Underline it instead.'), 'restyle');
});

test('talk about the passage starts nothing', () => {
  for (const said of ['The writer gives an example here.', 'What is his opinion?', 'Can you give me a reason?']) assert.ok(!act(said)?.startsWith('mark'), said);
});

test('knows who speaks, also when a quote goes on after “he said”', () => {
  const text = 'Joon drew a map. “The wind is blowing east,” he said. “So your kite is near the farm.” They crossed the bridge and asked the farmer.';
  assert.deepEqual(quotesIn(text, { start: 0, end: text.length }).map(({ who }) => /Joon/.test(who)), [true, true]);
});

test('checking the answers together, but not what students do', () => {
  for (const said of ["Let's check the answers.", 'Check the answers.', "Let's go over the questions."]) assert.equal(readActivity(said)?.do, 'check', said);
  for (const said of ['Check your answers.', 'Check your answers with a partner.']) assert.equal(readActivity(said) ?? null, null, said);
});

test('talk to the class, and words that are also names of parts', () => {
  for (const said of ['Go over the questions.', 'Check the questions first.', 'Now go through the questions again.']) assert.equal(readActivity(said) ?? null, null, said);
  assert.equal(readActivity("Let's go over the questions.")?.do, 'check');
  assert.equal(parse('Remember to mark the examples.', { spoken: true }).commands[0].action, 'ignore');
  assert.equal(act('Highlight the words cause and effect.'), 'mark');
  assert.equal(act('Highlight the part where Mina cried.'), 'mark');
  assert.equal(parse('Highlight people.').commands[0].bare, true);
});

test('each part gets its own colour', () => {
  assert.deepEqual(parse('Highlight the opinions in yellow and the facts in blue.').commands.map(({ color }) => color), ['yellow', 'blue']);
  assert.equal(parse('Circle it instead in red, please.').commands[0].color, 'red');
});

test('a numbered paragraph is part of the passage, a question is not', () => {
  for (const text of ['3. Oranges are full of vitamin C. They help the body to fight colds. Doctors say that children should eat one each day.', '2. Many students carry heavy backpacks. Their backs hurt every day. Doctors have warned schools about it for years. So why do schools do nothing about it?', '2. Is it healthy? Many doctors say that it is not. They have seen children with bad backs who carry too much.', 'Work is important for adults. It gives them money and friends. But many people today work too much, and they have no time for their children. Some countries have made new rules about this, and they seem to help.']) assert.ok(isProse(text) && !isExercise(text), text);
  for (const text of ['2. Sora won first prize at the fair. She was very happy about it. Why was this so important to her and her family?', '3. Sora made a ______ about the radio. It was finished by midnight and nobody saw the lights.', '1. What did they do? They looked. A. They slept all night long. B. They looked at the old pictures.']) assert.ok(!isProse(text), text);
});

test('paragraphs, however the page is printed', async () => {
  globalThis.document ??= { createElement: () => ({ getContext: () => ({ measureText: (text) => ({ width: text.length * 6 }) }) }) };
  const { readText } = await import('../src/renderer/pdf-text.mjs');
  const LINE = 'the children walked along the river and looked for the small boat';
  const count = async (items) => {
    const read = await readText({ numPages: 1, getPageLabels: async () => null, getPage: async () => ({ view: [0, 0, 600, 800], getTextContent: async () => ({ items, styles: {} }) }) });
    return countedParagraphs(read.text, read.pages[0]).length;
  };
  /** How many lines the third paragraph has. */
  const lastOf = async (items) => {
    const read = await readText({ numPages: 1, getPageLabels: async () => null, getPage: async () => ({ view: [0, 0, 600, 800], getTextContent: async () => ({ items, styles: {} }) }) });
    const { start, end } = countedParagraphs(read.text, read.pages[0])[2];
    return read.text.slice(start, end).trim().split('\n').length;
  };
  const line = (str, x, y, height = 12, fontName = 'A') => ({ str, width: str.length * height / 2, height, transform: [height, 0, 0, height, x, y], fontName, hasEOL: true });
  /** Three paragraphs, then questions printed closer together. */
  const page = ({ gap, apart = 0, indent = 0, height = () => 12, special }) => {
    const items = [];
    let y = 780;
    for (let p = 0; p < 3; p += 1, y -= apart) for (let i = 0; i < 5; i += 1, y -= gap) items.push(special?.(p, i, y) ?? line(`${i ? '' : 'Now '}${LINE}${i === 4 ? '.' : ''}`, 50 + (i ? 0 : indent), y, height(items.length)));
    for (let i = 1; i <= 6; i += 1, y -= 14) items.push(line(`${i}. What did the children look for near the river?`, 50, y - 20));
    return items;
  };
  assert.equal(await count(page({ gap: 26, indent: 20 })), 3, 'wide lines, close questions');
  assert.equal(await count(page({ gap: 22, apart: 12 })), 3, 'wide lines and a gap');
  assert.equal(await count(page({ gap: 15, apart: 9, height: (i) => [11.2, 12.1, 11.6, 12.6, 11.1, 12][i % 6] })), 3, 'a scan');
  const list = page({ gap: 14, apart: 20 }).slice(0, 15);
  ['ability', 'backpack', 'careful', 'damage'].forEach((word, i) => list.push(line(word, 50, 460 - i * 30)));
  assert.equal(await lastOf(list), 5, 'a word list under a passage');
  assert.equal(await count(page({ gap: 15, apart: 9, special: (p, i, y) => (p === 1 && i === 2 ? line('The Old Man and the Sea by Ernest Hemingway', 50, y, 12, 'I') : p === 1 && i === 3 ? line('American readers loved it and many children read it at school', 50, y) : null) })), 3, 'a title in italics inside a paragraph');
});

test('writes main ideas when the app is asked, not when the students are', () => {
  const gist = (said) => { const [command] = parse(said, { spoken: true }).commands; return command?.action === 'gist' ? command.anchor ?? 'all' : null; };
  for (const [said, where] of [['Write the main idea next to paragraph two.', 'paragraph two'], ['Write the main idea next to each paragraph.', 'all'], ['Put the main idea above the second paragraph.', 'the second paragraph'], ['Can you summarize paragraph two?', 'paragraph two'], ['Write the main ideas in the margin.', 'all']]) assert.equal(gist(said), where, said);
  for (const said of ['Summarize paragraph two.', 'Everyone, summarize the third paragraph.', 'Write the main idea of each paragraph.', 'Write the main idea of paragraph two in your notebook.', 'Write important next to paragraph two.', 'Everyone, write the main idea next to each paragraph.', 'I want you to write the main idea next to each paragraph.', 'In your notebooks, write the main idea next to each paragraph.', 'Work with your partner and write a summary next to each paragraph.', "Let's summarize paragraph two.", 'Everyone, summarize paragraph two for me.', 'Highlight the main idea of paragraph two.']) assert.equal(gist(said), null, said);
  const which = (said) => { const [{ action, ...rest }] = parse(said, { spoken: true }).commands; return rest; };
  assert.deepEqual(which('Write the main idea next to paragraphs two and three.'), { list: [2, 3] });
  assert.deepEqual(which('Write the main idea next to the first and second paragraph.'), { list: [1, 2] });
  assert.deepEqual(which('Write the main idea next to each paragraph on page 4.'), { all: true, page: 4 });
});
