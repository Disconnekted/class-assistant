import test from 'node:test';
import assert from 'node:assert/strict';
import { parseInstruction } from '../src/renderer/command.mjs';
import nlp from 'compromise';
import { contentWords, findGrammar, readWordTalk } from '../src/renderer/language.mjs';
import { neighbour, titleOf } from '../src/renderer/places.mjs';
import { dueName, readTask } from '../src/renderer/tasks.mjs';
import { readVocabulary } from '../src/renderer/vocabulary.mjs';
import { createTokenizer } from '../src/renderer/word-pieces.mjs';

const now = new Date(2026, 11, 24, 18); // a Thursday
const only = (said, options) => { const { commands } = parseInstruction(said, { now, ...options }); assert.equal(commands.length, 1, said); return commands[0]; };

test('what a sentence is about', () => {
  for (const [said, topic, kind = 'sentence'] of [
    ['highlight the part about how frogs breathe', 'how frogs breathe'],
    ['Everyone, please highlight the sentence that explains why the frog jumped.', 'why the frog jumped'],
    ['highlight the paragraph about tadpoles in green', 'tadpoles', 'paragraph'],
    ['underline the part where the frog lands on page 1', 'the frog lands'],
    ['highlight the sentence that tells us about its skin', 'its skin'],
    ['highlight the definition of metamorphosis', 'metamorphosis'],
    ['highlight where it talks about the dragonfly', undefined],
    ['Find the part about lungs and highlight it.', 'lungs'],
    ['underline where frogs live', 'where frogs live'],
  ]) {
    const { about } = only(said);
    if (topic) { assert.equal(about.topic, topic, said); assert.equal(about.kind, kind, said); } else assert.match(about.topic, /dragonfly/);
  }
  assert.equal(only('highlight the paragraph about tadpoles in green').about.color, 'green');
  assert.equal(only('underline the part where the frog lands on page 1').about.page, 1);
  assert.ok(!only("highlight the part where it says the frog leapt").about.named);
});

test('answers', () => {
  const answer = (said, options) => { const { number, part, text, page } = only(said, options); return [number, part, text, page]; };
  assert.deepEqual(answer("Write 'metamorphosis' in question 3."), [3, undefined, 'metamorphosis', undefined]);
  assert.deepEqual(answer('write metamorphosis for number three'), [3, undefined, 'metamorphosis', undefined]);
  assert.deepEqual(answer('For question 2, write lungs and gills.'), [2, undefined, 'lungs and gills', undefined]);
  assert.deepEqual(answer('Put B for question four'), [4, undefined, 'B', undefined]);
  assert.deepEqual(answer('write gills in question 3b'), [3, 'b', 'gills', undefined]);
  assert.deepEqual(answer('write gills in the space for question 12 on page 2'), [12, undefined, 'gills', 2]);
  assert.deepEqual(answer('The answer to question three is metamorphosis.', { spoken: true }), [3, undefined, 'metamorphosis', undefined]);
  const heard = (said) => { const c = only(said, { spoken: true }); return [c.number, c.part, c.text]; };
  assert.deepEqual(heard('Question for right in the water.'), [4, undefined, 'in the water']);
  assert.deepEqual(heard('Right gills in question 5a.'), [5, 'a', 'gills']);
  for (const said of ['Right, look at question 3.', 'Right everyone look at question 3', 'Two sentences for question three.', 'Any questions? Right.', 'Write three sentences for question 4.', 'write your answer in question 2', 'Question 3 is quite hard.', 'Write down your name for number 1']) {
    assert.ok(!parseInstruction(said, { now, spoken: true }).commands.some(({ action }) => action === 'answer'), said);
  }
  assert.match(only('write It breathes through its skin, which stays wet in question 3').text, /^It breathes .* wet$/);
  assert.equal(only('write a note next to question 3 saying ask about this').action, 'note');
});

test('homework and tasks', () => {
  for (const [said, text, due] of [
    ['Finish page 12 for Friday.', 'Finish page 12', '2026-12-25'],
    ['For homework, read chapter four.', 'Read chapter four', null],
    ["Tonight's homework is exercises 3 and 4, due tomorrow.", 'Exercises 3 and 4', '2026-12-25'],
    ['Please remember to bring your calculator on Monday', 'Bring your calculator', '2026-12-28'],
    ["Don't forget to hand in your essay by next Wednesday.", 'Hand in your essay', '2026-12-30'],
    ["There's a spelling test on the fourteenth of January.", 'Spelling test', '2027-01-14'],
    ['Complete the worksheet for homework.', 'Complete the worksheet', null],
    ['Your project is due on January 8th.', 'Hand in project', '2027-01-08'],
    ['Learn these words for next lesson', 'Learn these words', null],
    ['For homework, highlight all the verbs on page 3.', 'Highlight all the verbs on page 3', null],
    ['Bring your ruler tomorrow.', 'Bring your ruler', '2026-12-25'],
  ]) {
    const task = readTask(said, now);
    assert.deepEqual([task?.text, task?.due], [text, due], said);
    assert.equal(only(said).action, 'task');
  }
  for (const said of ['There is no homework tonight.', 'Did you finish page 12 for Friday?', 'We read chapter four on Monday.', 'The test on Friday was hard.', 'Do you have it for tomorrow',
    'Highlight the frog leapt above the water.', 'Read page 3.', 'Everyone sit down before Friday comes.', 'Your homework was very good.']) assert.equal(readTask(said, now), null, said);
  const { commands } = parseInstruction('Go to page 2. Finish it for Tuesday.', { now });
  assert.deepEqual(commands.map((c) => c.action).sort(), ['page', 'task']);
  assert.equal(dueName('2026-12-25', now), 'tomorrow');
  assert.equal(dueName('2026-12-28', now), 'Monday');
});

test('word pieces', () => {
  const pieces = createTokenizer(['[PAD]', '[UNK]', '[CLS]', '[SEP]', 'frog', '##s', 'cafe', '!'].join('\n'));
  assert.deepEqual(pieces('Frogs café! zzz'), [2, 4, 5, 6, 7, 1, 3]);
});

test('places named by what they are', () => {
  const place = (said) => only(said).place;
  assert.deepEqual(place('highlight the next sentence'), { relative: 1, kind: 'sentence' });
  assert.deepEqual(place('underline the paragraph after that in blue'), { color: 'blue', relative: 1, kind: 'paragraph' });
  assert.deepEqual(place('highlight the sentence before it'), { relative: -1, kind: 'sentence' });
  assert.deepEqual(place('underline it too'), { relative: 0 });
  assert.deepEqual(place('highlight the whole paragraph'), { relative: 0, kind: 'paragraph' });
  assert.equal(place('highlight the main idea of the second paragraph').paragraph, 1);
  assert.equal(place('highlight the main idea').gist, true);
  assert.equal(place('underline the title').kind, 'title');
  assert.deepEqual(place('circle question 3b').question, { number: 3, part: 'b' });
  assert.equal(only('Find the part about lungs and highlight it.').about.topic, 'lungs');
});

test('other ways of saying it', () => {
  assert.equal(only('Put a line under the frog leapt above the water').style, 'underline');
  assert.equal(only('Draw a circle around metamorphosis').style, 'circle');
  assert.equal(only('Can everyone circle the word amphibians please').style, 'circle');
  assert.equal(only('mark the sentence about how frogs breathe').about.topic, 'how frogs breathe');
  assert.deepEqual(only('Now make it green.'), { action: 'recolor', color: 'green' });
  assert.deepEqual(only('change that to pink'), { action: 'recolor', color: 'pink' });
  assert.equal(only('No, not that one.').action, 'another');
  assert.deepEqual(only('Take out your frog worksheet please'), { action: 'open', name: 'frog worksheet please' });
  assert.equal(only('Open your books to page 12').action, 'page');
  assert.equal(only('highlight all the parts about frogs').about.all, true);
  for (const said of ['The area of a circle is hard.', 'Sit in a circle, everyone.']) assert.equal(parseInstruction(said, { spoken: true, now }).commands.length, 0, said);
});

test('deleting', () => {
  const erase = (said) => { const { action, ...rest } = only(said); assert.equal(action, 'erase', said); return rest; };
  assert.deepEqual(erase('delete that'), { last: true, types: [] });
  assert.deepEqual(erase('Remove all my highlights on this page.'), { types: ['highlight'], page: 'here' });
  assert.deepEqual(erase('delete everything on page 2'), { types: [], page: 2 });
  assert.deepEqual(erase('remove the highlight on the frog leapt'), { types: ['highlight'], about: 'the frog leapt' });
  assert.deepEqual(erase('erase my notes'), { types: ['note'] });
  assert.deepEqual(erase('remove the last highlight'), { last: true, types: ['highlight'] });
  for (const said of ['Clear your desks please.', 'Remove your hats.', "Don't delete that.", 'Take off your coat', 'Remove everything from your desks']) assert.equal(parseInstruction(said, { spoken: true, now }).commands.length, 0, said);
});

test('talk about words', () => {
  const talk = (said, options = { spoken: true }) => { const found = readWordTalk(said, options); if (!found) return null; const { action, ...rest } = found; return [action, ...Object.values(rest)]; };
  assert.deepEqual(talk('A synonym for leapt is jumped.'), ['meaning', 'leapt', 'jumped', '=']);
  assert.deepEqual(talk('Another word for damp is moist.'), ['meaning', 'damp', 'moist', '=']);
  assert.deepEqual(talk('Jumped is another word for leapt.'), ['meaning', 'leapt', 'jumped', '=']);
  assert.deepEqual(talk('The word drift means to move slowly.'), ['meaning', 'drift', 'to move slowly', '=']);
  assert.deepEqual(talk('The opposite of damp is dry.'), ['meaning', 'damp', 'dry', '≠']);
  assert.deepEqual(talk("What's a synonym for leapt?"), ['define', 'leapt']);
  assert.deepEqual(talk('Can anyone give me another word for still?'), ['define', 'still']);
  assert.deepEqual(talk('What does metamorphosis mean?'), ['define', 'metamorphosis']);
  assert.deepEqual(talk('The main idea of the third paragraph is that frogs can live in two places.'), ['mainIdea', 'frogs can live in two places', { kind: 'paragraph', index: 2 }]);
  assert.deepEqual(talk('Good, write that down.'), ['note', true]);
  assert.equal(talk('Look at the word amphibians.')[0], 'attend');
  assert.deepEqual(talk("What's the opposite of small?"), ['define', 'small', true]);
  assert.deepEqual(talk('Definitely is an adverb.'), ['meaning', 'definitely', 'adverb', '']);
  assert.deepEqual(talk('Leapt is the past tense of leap.'), ['meaning', 'leapt', 'past tense of leap', '']);
  assert.deepEqual(talk('A victim is something that has been attacked.'), ['meaning', 'victim', 'something that has been attacked', '=']);
  assert.deepEqual(talk('Write noun above theory.'), ['meaning', 'theory', 'noun', '']);
  assert.deepEqual(talk('Who can tell me a synonym for explore?'), ['define', 'explore']);
  assert.ok(!talk('The answer is a noun.'));
  for (const said of ['That means we have ten minutes left.', 'What do you mean?', 'Which means it is late.', 'What does that mean?', 'Look at the board.', 'The main idea is in the first sentence.', 'So the answer means a lot to me']) assert.equal(talk(said)?.[0] === 'meaning' && !/answer/.test(said) || talk(said)?.[0] === 'mainIdea' || talk(said)?.[0] === 'define', false, said);
});

test('grammar and synonyms to mark', () => {
  const mark = (said) => { const { grammar, synonymOf, scope, every } = only(said); return [grammar?.name ?? synonymOf, scope, ...(every === undefined ? [] : [every])]; };
  assert.deepEqual(mark('Underline all the verbs in the second paragraph.'), ['verbs', { kind: 'paragraph', index: 1 }]);
  assert.deepEqual(mark('highlight the adjectives in this sentence'), ['adjectives', { kind: 'sentence' }]);
  assert.deepEqual(mark('circle the past tense verbs on page 2'), ['past tense verbs', { page: 2 }]);
  assert.deepEqual(mark('highlight the difficult words'), ['less common words', {}]);
  assert.deepEqual(mark('Highlight a word in paragraph one that means wet.'), ['wet', { kind: 'paragraph', index: 0 }, false]);
  assert.deepEqual(mark('underline all the words that mean happy in the text'), ['happy', {}, true]);
  assert.equal(only('highlight the adjectives in green').color, 'green');
  assert.equal(only('Find a word in this paragraph that means wet.', { spoken: true }).synonymOf, 'wet');
  assert.equal(only('highlight a word that means jumped').synonymOf, 'jumped');
  assert.equal(only('highlight the word amphibians').readings[0].target, 'the word amphibians');
  assert.equal(only('Everyone, write that in question 3.', { spoken: true }).said, true);
  const text = 'My Title\n\nThe small frog leapt quickly above\nthe water. It was very happy, and it slept.\n\nHowever, the letter was written by Mina here today.';
  const all = { start: 0, end: text.length };
  const find = (said) => findGrammar(nlp, text, all, only(said).grammar).map(({ start, end }) => text.slice(start, end));
  assert.deepEqual(find('highlight the past tense verbs').slice(0, 2), ['leapt', 'was']);
  assert.deepEqual(find('highlight the adjectives'), ['small', 'happy']);
  assert.ok(find('highlight the linking words').includes('However'));
  assert.deepEqual(find('highlight the passive voice'), ['was written']);
  assert.ok(contentWords(nlp, text, all).find((word) => word.forms.includes('leap')));
  const read = { text, pages: [all] };
  const at = text.indexOf('leapt');
  assert.match(text.slice(...Object.values(neighbour(read, { start: at, end: at + 5 }, 1, 'sentence'))), /^It was very happy/);
  assert.match(text.slice(...Object.values(neighbour(read, { start: at, end: at + 5 }, 1, 'paragraph'))), /^However/);
  assert.equal(text.slice(...Object.values(titleOf({ text, pieces: [] }, all))), 'My Title');
});

test('checking answers aloud, and stretches of text', () => {
  const spoken = { spoken: true };
  assert.deepEqual([only('Number one is theory.', spoken).number, only('Number one is theory.', spoken).text], [1, 'theory']);
  assert.equal(only('Question four, encounter.', spoken).called, true);
  assert.equal(only('Okay, number two is B.', spoken).text, 'B');
  for (const said of ['Number three is a difficult question.', 'Question three is hard.', 'Number four, please read.', 'Question two is about sharks.']) assert.equal(parseInstruction(said, { ...spoken, now }).commands.length, 0, said);
  assert.deepEqual(only('Highlight the first two sentences.').place, { kind: 'sentence', index: 0, count: 2, paragraph: null });
  assert.equal(parseInstruction('Highlight the first and last sentences.').commands.length, 2);
  assert.deepEqual(only('Highlight from scientists to species.').place, { from: 'scientists', to: 'species' });
  assert.deepEqual(only('Underline everything from naturally to the end of the sentence.').place, { from: 'naturally', unit: 'sentence' });
  assert.equal(only('Highlight the last line of the paragraph.').place.at.paragraph, 'here');
  assert.equal(only("Let's look at paragraph two.").action, 'show');
  assert.equal(only('Look at the second sentence.').action, 'show');
  assert.equal(only('Look at the word theory.').action, 'mark');
  assert.equal(only("Let's find the sentence that explains why sharks attack people.").about.topic, 'why sharks attack people');
  assert.equal(only('Cross out the word naturally.').style, 'strike');
  assert.deepEqual([only('Put a star next to paragraph two.').text, only('Put a star next to paragraph two.').anchor], ['★', 'paragraph two']);
  assert.equal(only('Zoom in.').closer, true);
  assert.deepEqual([only('Your homework for Monday is to read lesson two.').text, only('Your homework for Monday is to read lesson two.').due], ['Read lesson two', '2026-12-28']);
  assert.equal(only('Underline the subject and the verb in the first sentence').grammar.any.length, 2);
  assert.equal(only('Highlight the key words in paragraph one').grammar.key, true);
});

test('vocabulary lists', () => {
  const list = readVocabulary(`Voca List\n\nNo. Word Korean Meaning English Definition\n\n1 research [명] 연구, 조사 a careful look at something\n2 victim [명] 피해자, 희생자 a hurt person\n10 species [명] (생물 분류상의) 종 a kind of animal
12 definitely [부] 분명히, 틀림없이 surely\n6 explore [동] 탐험하다, 조사하\n다 to look around a place\n8 be hard for A to B A에게 B하는 것은 어렵\n다 to be difficult\n9 pull A off B A를 B로부터 빼다, 뜯다 to take away`);
  const find = (word) => list.find((entry) => entry.word === word);
  assert.deepEqual(find('research'), { word: 'research', part: 'noun', korean: '연구, 조사', english: 'a careful look at something' });
  assert.equal(find('explore').korean.replace(/\s/g, ''), '탐험하다,조사하다');
  assert.equal(find('explore').english, 'to look around a place');
  assert.equal(find('definitely').part, 'adverb');
  assert.deepEqual(readVocabulary('1 The frog leapt. 2 It was wet.'), []);
});

test('deleting marks and undoing, in many words', () => {
  const read = (said) => parseInstruction(said, { now }).commands[0];
  for (const said of ['Delete all annotations', 'delete all', 'remove annotations', 'please delete all of the annotations', 'clear everything']) assert.deepEqual(read(said), { action: 'erase', types: [] }, said);
  assert.deepEqual(read('delete everything in this pdf'), { action: 'erase', types: [], everywhere: true });
  assert.deepEqual(read('wipe the page'), { action: 'erase', types: [], page: 'here' });
  assert.deepEqual(read('delete the first highlight'), { action: 'erase', types: ['highlight'], first: true });
  assert.deepEqual(read('unhighlight the title'), { action: 'erase', types: ['highlight'], about: 'the title' });
  assert.deepEqual(read('delete the annotation on frogs'), { action: 'erase', types: [], about: 'frogs' });
  assert.match(parseInstruction('delete paragraph two').message, /I can delete marks/);
  for (const said of ['undo', 'Undo that.', 'undo please', 'undo the delete', 'take that back', 'bring them back']) assert.deepEqual(read(said), { action: 'undo' }, said);
  assert.deepEqual(read('undo the last two'), { action: 'undo', times: 2 });
  assert.deepEqual(read('undo everything'), { action: 'undo', all: true });
  for (const said of ['Can you take the books back to the library?', 'Did you undo your seatbelt?', 'Clear your desks please.', 'Bring your books back tomorrow.']) assert.equal(parseInstruction(said, { now, spoken: true }).commands.some(({ action }) => ['undo', 'erase'].includes(action)), false, said);
});

test('the ways a teacher names what to mark', () => {
  const read = (said, spoken = true) => { const { action, ideas, scope, grammar, word, write, opposite, incomplete } = parseInstruction(said, { now, spoken }).commands[0] ?? {}; return JSON.parse(JSON.stringify({ action, ideas, scope, name: grammar?.name, word, write, opposite, incomplete })); };
  assert.deepEqual(read('Underline the transition words.'), { action: 'markWords', scope: {}, name: 'transition words' });
  assert.deepEqual(read('Underline the main ideas.'), { action: 'markIdeas', ideas: ['main'], scope: {} });
  assert.deepEqual(read('Highlight all the supporting details in paragraph two.'), { action: 'markIdeas', ideas: ['details'], scope: { kind: 'paragraph', index: 1 } });
  assert.deepEqual(read('Underline the main idea and the supporting details'), { action: 'markIdeas', ideas: ['main', 'details'], scope: {} });
  assert.deepEqual(read('Synonym for damp.'), { action: 'define', word: 'damp', write: true });
  assert.deepEqual(read('Opposite of small'), { action: 'define', word: 'small', write: true, opposite: true });
  assert.deepEqual(read('Underline here.'), { action: 'mark', incomplete: true });
  assert.equal(parseInstruction('Highlight the frog leapt here', { now, spoken: true }).commands[0].readings.some(({ target }) => target === 'the frog leapt'), true);
  assert.equal(parseInstruction('The key word here is amphibians', { now, spoken: true }).commands[0].attend, true);
  assert.equal(parseInstruction('This sentence is important: the frog leapt above the water', { now, spoken: true }).commands[0].attend, true);
});
