import test from 'node:test';
import assert from 'node:assert/strict';
import { readBoardTalk, readIdea } from '../src/renderer/board-talk.mjs';
import { parseInstruction } from '../src/renderer/command.mjs';
import { isManaging, isPlan } from '../src/renderer/talk.mjs';

const heard = (text, board) => readBoardTalk(text, { spoken: true, ...board });
const commands = (text) => parseInstruction(text, { spoken: true }).commands.filter(({ action }) => action !== 'ignore');

test('ordinary talk does not start a drawing', () => {
  for (const text of ['Let me show you something funny.', "I'll show you tomorrow.", 'Let me explain the homework.', 'I want to show you a video.', "I'll explain it later.", 'Imagine that!', 'Let me show you on page five.', 'Here is another example sentence.', 'I want to draw your attention to line three.',
    'Let me show you where the bathroom is.', 'Let me explain what we are doing today.', "I'm going to draw a name for the prize.", 'Let me explain why you need to study.', 'Let me explain the rules of the game.', 'Brainstorm with your partner.', 'Draw a picture of your family.', 'Draw a picture of a frog in your notebook.', 'Put a picture of your pet on the poster.']) assert.equal(heard(text), null, text);
});

test('explaining still starts', () => {
  for (const text of ['Let me explain.', 'Let me explain how volcanoes erupt.', "I'll explain the water cycle.", 'Let me show you how paper is made.', 'Let me give you an example.', "Here's an example.", 'Let me draw a frog.', 'Imagine you are a small fish in the sea.', 'Think about it like this.', 'Okay, let me explain why the dinosaurs died.', 'Let me explain what happens when it rains.', "I'm going to explain the difference between frogs and toads."]) assert.equal(heard(text)?.do, 'explain', text);
});

test('talk while a board is open is not added to it', () => {
  const open = { open: true, has: (words) => /habitat/i.test(words) };
  for (const text of ['Put your phones away.', 'We have five minutes left.', 'Write your name at the top.', 'Put your pencils down.', 'We have to finish this today.', "I'll add a point to your team.", 'Put it on my desk.', 'Write five sentences in your notebook.', 'Write that down.', 'Next.', 'First.', 'Okay, so next.', 'We have a test on the board.', 'Include everyone.']) assert.equal(heard(text, open), null, text);
  for (const [text, what] of [['Add pond.', 'add'], ['Put pond under habitat.', 'add'], ['Write insects on the board.', 'add'], ['Show the next one.', 'next'], ['Hide the answers.', 'hide'], ['Can you erase the board?', 'delete']]) assert.equal(heard(text, open)?.do, what, text);
  assert.equal(heard("Okay, let's go back to the passage.", { busy: true })?.do, 'stop');
});

test('talk to students is no idea', () => {
  for (const text of ['Phones away.', 'Hurry up.', 'Pay attention.', 'Five minutes left.', 'Close the door.', 'Excuse me.', 'Very funny.', 'Exactly.', 'Really?', "That's funny.", 'Good, Minsu.']) assert.equal(readIdea(text), null, text);
  for (const text of ['Good, swimming.', 'Ice cream.', 'Yes, they eat insects.']) assert.ok(readIdea(text), text);
});

test('plans and questions change nothing', () => {
  for (const text of ["We'll look at page six tomorrow.", "What's on the next page?", 'Go over page six at home.', 'Two pages.', 'One page.', 'I take that back.', "Tomorrow we'll highlight the first paragraph.", 'Next class we will underline the main ideas.',  'Put that back on the shelf.', 'Get out your homework.', 'I will underline the good points in your essays tomorrow.', 'Write a note to your parents.']) assert.deepEqual(commands(text), [], text);
  for (const [text, action] of [['Go to page six.', 'page'], ['Look at page six.', 'page'], ['Next page, please.', 'page'], ['Show two pages.', 'together'], ['Take that back.', 'undo'], ['Oops, take that back.', 'undo'], ['Can you take that back?', 'undo'], ['Okay, put it back.', 'redo'], ['Okay, is everyone ready? Go to page five.', 'page'], ["When you're finished, turn to page six.", 'page'], ['Do you see it? Turn to page 4.', 'page'], ["Let's highlight what happened after school.", 'mark'], ['Highlight the word tomorrow.', 'mark'], ['We will highlight line two.', 'mark'], ['Make a note of that.', 'note'], ['For homework, read page six at home.', 'task']]) assert.equal(commands(text)[0]?.action, action, text);
  assert.equal(commands('Make a note of that.')[0].said, true);
});

test('explanations are not taken for talk to the class', () => {
  for (const text of ['If you heat water, it turns into steam.', 'Then the water falls down as rain.', 'The king puts more people to work.', 'You put the flour in a bowl.', 'After that, it gets cold.', 'The nomads settle down near rivers.', 'There is no running water in the village.', 'A leader is someone who can help people.', 'The heart must keep running.', 'After this, the eggs hatch.']) { assert.ok(!isManaging(text), text); assert.ok(!isPlan(text), text); }
  for (const text of ['Minsu, please sit down now.', 'If you talk, you will lose points.', 'Listen to me.']) assert.ok(isManaging(text), text);
});
