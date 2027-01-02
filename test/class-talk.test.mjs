// Instructions said the way a teacher talks to a class, and the many things a teacher says that ask the app for nothing.
import assert from 'node:assert/strict';
import test from 'node:test';
import { plainly } from '../src/renderer/class-talk.mjs';
import { meaning } from './meaning.mjs';

// What is said | the plain instruction. @b: a drawing is being made, @B: one is open, @c: a question is open, @w: the warm-up is open.
const SAID = `Alright, let's draw a mind map.|Draw a mind map
Go ahead and underline paragraph 2.|Underline paragraph 2
Okay class, today we're going to make a mind map about pollution.|Draw a mind map about pollution
Let's put together a mind map on healthy food.|Draw a mind map about healthy food
How about we make a quick mind map about dogs?|Draw a mind map about dogs
Why don't we start by drawing a mind map about school?|Draw a mind map about school
Let's do some brainstorming about summer.|Brainstorm about summer
Let's come up with some ideas about recycling.|Brainstorm about recycling
Let's think of some words related to the ocean.|Brainstorm about the ocean
Let's put some ideas on the board about pets.|Brainstorm about pets
Let's see, who wants to start? Let's make a timeline about the moon landing.|Draw a timeline about the moon landing
Great job everyone. Now let's draw a mind map about frogs.|Draw a mind map about frogs
Let me walk you through the life cycle of a butterfly.|Let me explain the life cycle of a butterfly
Let's talk about how volcanoes erupt.|Let me explain how volcanoes erupt
Let's look at the difference between cats and dogs.|Let me explain the difference between cats and dogs
Let's compare and contrast cities and villages.|Compare cities and villages
Let's turn it into a timeline.|@b Make it a timeline
Let's try it as a timeline.|@b Make it a timeline
Let's go back to our mind map.|@B Continue the mind map
Let's put the mind map away.|@b Close the board
Alright, let's take a look at page 6.|Go to page 6
Okay, we're going to move on to page twelve.|Go to page twelve
Let's start on page 4 today.|Go to page 4
Everyone, turn to page 7 please.|Go to page 7
Everybody open your books to page 9.|Go to page 9
Let's move on to the next page.|Next page
Alright guys, let's turn the page.|Next page
Let's keep going to the next page.|Next page
Let's go back a page.|Previous page
Let's go back to where we were.|Go back
Let's look at pages 2 and 3 side by side.|Show pages 2 and 3 together
Let's take a closer look at paragraph 2.|Focus on paragraph 2
Let's turn our attention to the third paragraph.|Focus on the third paragraph
I want everyone to focus on paragraph 3.|Focus on paragraph 3
Let's see the whole page again.|Show the whole page
Let's make it a bit bigger.|Zoom in
Let's zoom in a little.|Zoom in
Let's find the topic sentence and highlight it.|Highlight the topic sentence
Let's look for the transition words and underline them.|Underline the transition words
Can everybody please highlight the topic sentence?|Highlight the topic sentence
Let's go ahead and circle all the verbs in paragraph 1.|Circle all the verbs in paragraph 1
I'd like us to underline the main idea together.|Underline the main idea
So what we're going to do is highlight the reasons.|Highlight the reasons
Now, let's all highlight the key words together.|Highlight the key words
Let's number the paragraphs first.|Number the paragraphs
Let's put numbers next to each paragraph.|Number the paragraphs
Oops, let's undo that.|Undo
Let's take that back.|Undo
Oops, let's take that back.|Undo
Let's get rid of the highlights.|Delete all the highlights
Let's write the main idea next to each paragraph.|Write the main idea next to each paragraph
Let's jot down the main idea for paragraph 2.|Write the main idea next to paragraph 2
Let's find a synonym for important.|Synonym for important
What's a better word for big?|Synonym for big
How else can we say important?|Synonym for important
Let's think of another word for happy.|Synonym for happy
Let's find the opposite of brave.|Opposite of brave
Let's find out what important means.|What does important mean?
Let's break this word down: photosynthesis.|Break up photosynthesis
Let's break down the word photosynthesis.|Break up photosynthesis
Let's have a look at a picture of a penguin.|Show a picture of a penguin
Let me show you a picture of a volcano.|Show a picture of a volcano
Let's see what a beaver looks like.|Show a picture of a beaver
What does a beaver look like?|Show a picture of a beaver
Let's look up penguins.|Look up penguins
Let's find out more about penguins.|Look up penguins
Let's do a quick word quiz.|Quiz them on the words
Let's have a little vocabulary quiz.|Quiz them on the words
Alright, time for a quiz on the words.|Quiz them on the words
Let's see if you remember the words.|Quiz them on the words
I'm going to quiz you on the words.|Quiz them on the words
Let's go over the words from last week.|Let's review last week's words
Let's look back at last week's words.|Let's review last week's words
Let's review the words we learned last lesson.|Let's review the words from last lesson
Let's pick someone to answer.|Pick a student
Let's see who's next.|Pick a student
Let's choose a volunteer.|Pick a student
Let's hear from someone else.|Pick a student
Let's get into groups of three.|Make groups of three
Okay everyone, let's split up into pairs.|Make pairs
I'm going to put you in groups of four.|Make groups of four
Let's all answer this one together.|Everybody answers
I want everybody to answer this question together.|Everybody answers
Let's try a question about paragraph 2.|Ask a question about paragraph 2
Let me ask you a question about the passage.|Ask a question about the passage
Let's try an easier question.|Ask an easier question
Let's check the answers together.|Let's check the answers
Let's go over the answers.|Let's check the answers
Alright, let's see the answer.|@c Show the answer
Let's find out if you were right.|@c Show the answer
Let's move on to the next question.|@c Next question
Before we read, let's do a quick warm-up.|Warm up
Let's get warmed up.|Warm up
Let's start with a warm-up activity.|Warm up
Alright, let's get into the passage.|@w Now read
Let's start reading.|@w Now read
Let's see if our guesses were right.|Check our guesses
Let's see how close our guesses were.|Check our guesses
Let's look at our ideas from before.|Look back at our ideas
I'll give you five minutes.|Give them five minutes
You've got two minutes to finish.|Give them two minutes
Let's take five minutes to read the passage.|Give them five minutes
Take three minutes and talk to your partner.|Give them three minutes
Let's put five minutes on the clock.|Give them five minutes
Let's turn the captions on.|Turn on the captions
Let's cover up the screen for a minute.|Hide the screen
Let's hide the marks and see what you remember.|Hide the marks
Let's listen to paragraph 2.|Read paragraph 2 aloud
Let's read paragraph 2 to the class.|Read paragraph 2 to the class
Now it's time to compare cats and dogs.|Compare cats and dogs
Alright, moving on, let's go to page 8.|Go to page 8
So, um, let's just highlight the topic sentence, okay?|Highlight the topic sentence
Shall we draw a mind map about space?|Draw a mind map about space
What if we made a mind map about space?|Draw a mind map about space
We could draw a mind map about space.|Draw a mind map about space
Let me draw a mind map about space for you.|Draw a mind map about space
Let's get started with a mind map about space.|Draw a mind map about space
I think we should make a mind map about friendship.|Draw a mind map about friendship
Can somebody help me make a mind map about friendship?|Draw a mind map about friendship
Let's go ahead and give everyone two minutes.|Give them two minutes
Let's add another branch.|@b Add another branch
Let's go back to habitat.|@b Go to habitat
Let's say a little more about habitat.|@b More about habitat
Let's just look at habitat for now.|@b Show only habitat`.split('\n');
const CLASS = `Alright everyone, let's get started.
Okay, settle down please.
Let's read paragraph two together.
Who can read the first sentence?
Everyone, write your name on the paper.
I want you to write three sentences about your family.
Go ahead and write your answers in your notebook.
Can you read paragraph two, please?
Let's talk about your homework.
Did you do your homework?
Let's talk about why you were late.
Let's go to lunch.
Everybody stand up.
Let's stop there for today.
Okay, let's continue.
Let's move on.
Alright, let's go.
Go ahead.
Go ahead and sit down.
Let's take a break.
Let's take a five minute break.
You can go to the bathroom.
We drew a mind map last week.
Next class we're going to draw a mind map.
Tomorrow we'll have a word quiz.
We're going to have a quiz on Friday.
Remember, the quiz is next week.
Did you like the picture?
I drew a mind map at home.
Don't draw a mind map now.
We don't need to underline that.
When you draw a mind map, you start in the middle.
If we make groups of three, it will be loud.
Good job, everyone.
That's a great idea.
Let's see.
Let's see what happens.
Let's see what you wrote.
Show me your answer.
Everyone, show me your books.
Close the door, please.
Close your books.
Open your books.
Take out your pencils.
Talk to your partner about the question.
Discuss the question with your partner.
Think about the question.
What do you think about this picture?
What does the author mean?
What does the boy look like?
What does he look like?
How do you feel today?
Who's next?
Whose turn is it to clean?
Pick up your bag.
Choose a book from the shelf.
Choose the best answer.
Get into your seats.
Work in your book.
Let's compare your answers with your partner.
Let's look at how you did.
Let's look at your homework.
Let's look at the clock.
Let's play a game.
Let's have a party on Friday.
We will have a party.
Let's sing a song together.
Can everybody see the screen?
Can you hear me?
I think it's going to rain.
I think we have a problem.
He said he wanted to draw a picture.
The boy went back to the page he was reading.
Hide your phone.
Hide your answers from your partner.
Cover your eyes.
Stop talking, everyone.
Everyone, stop.
Stop it, guys.
Wait a minute.
Give me a minute.
Just a second.
Take your time.
Take a minute to think.
We have ten minutes left.
You had five minutes to do this.
It takes five minutes to walk there.
The bus takes ten minutes to get to school.
What's another way to school?
What's the word?
That's the wrong answer.
Let's give him a hand.
Let's clean up the classroom.
Put it back on the shelf.
Put that back.
Bring it back tomorrow.
Turn the lights on.
Turn around please.
Let's all be quiet.
I need you to listen to me.
I want you to look at me.
You need to study the words at home.
You should review the words tonight.
Practice the words at home.
Check your answers with your partner.
Ask your partner a question.
Ask me a question.
Can anyone answer this question?
Do you have any questions?
I have a question for you.
That is a good question.
Let's answer the questions in the book.
Everyone, answer the questions.
Let's do the next one.
First, you need to open your book.
So the frog lives in the water.
The life cycle of a frog has four stages.
My idea is about school.
We can go home soon.
Let's find your pencil.
Find your seat.
Find a partner.
Let's make a card for your mother.
Let's make a cake.
Let's draw a cat.
Draw a picture of your family.
Let's get more chairs.
Let's start over.
Let's do it again.
One more time, everyone.
Let's say it together.
Let's say good morning.
Repeat after me.
Say it slowly.
Let's put our chairs in a circle.
Circle time, everyone.
Let's keep the noise down.
Keep going, you're doing great.
Let's hear it for Anna.
Let's hear what Anna thinks.
Let's see who is here today.
Let's see if everyone is here.
I'm going to check your homework.
I'm going to mark your tests tonight.
Let's look at the board.
Look at the whiteboard, please.
Who wants to go first?
Let's change seats.
Let's change partners.
Write it down in your notebook.
Write that down.
Let's figure out the answer.
What's the answer?
What is the main idea?
What's the topic sentence?
Where is the topic sentence?
Can you find the topic sentence?
Has everyone finished?
Are you ready?
We need more time.
I want to go home.
We could go outside later.
Let's go outside.
He needs to go back to the beginning of the story.
We can see why she was angry.
Let's see how the story ends.
Let me see how everyone is doing.
Let's see how Tom answered.
Let me tell you why he was late.
We can fix this.
Let me fix that.
Let's fix that mistake.
I'll put it back.
I can see everything.
Can you all see everything?
Can you see the next page?
We can see a picture of a boy.
You can see a picture of a boat here.
What does a good essay look like?
What does happiness look like?
What does yours look like?
We will learn more about them in the next chapter.
We want to find out more about him.
Write the main idea of the second paragraph.
Name this animal.
Remember to mark the characters.
No, the word often means many times.
Don't forget to underline the title at home.
Call this number.
Make the title bigger.
Change the title color.
Make it about two pages long.
The title should be in capital letters.`.split('\n');
const STATES = { b: { board: 1, busy: 1 }, B: { board: 1 }, c: { card: 1 }, w: { warm: 1 } };
const same = (text) => text.replace(/"(focus|attend|main)":true,?/g, '').replace(/,}/g, '}').replace(/"topic":"(a|an|the) /g, '"topic":"');
const meant = (text, state) => {
  const knows = (words) => { const found = meaning(words, state); return found !== '-' && !/^do:\[({"action":"ignore"},?)+\]$/.test(found); };
  return (plainly(text, knows) ?? [text]).map((one) => meaning(one, state)).join(' + ');
};

test('an instruction may be said as it is said to a class', () => {
  for (const line of SAID) {
    const [said, rest] = line.split('|'), [, at, plain] = rest.match(/^(?:@(\w) )?(.*)$/);
    assert.equal(same(meant(said, STATES[at])), same(meaning(plain, STATES[at])), said);
  }
});

test('every kind of instruction can have words for the class around it', () => {
  const around = [(x) => `Alright, let's ${x}.`, (x) => `Go ahead and ${x}.`, (x) => `Okay everyone, we're going to ${x} now.`, (x) => `So now I'd like us to ${x}, okay?`, (x) => `Alright class, it's time to ${x}.`, (x) => `Why don't we ${x}?`];
  for (const order of ['underline paragraph 2', 'draw a mind map', 'draw a mind map about frogs', 'highlight the topic sentence', 'go to page 5', 'show a picture of a whale', 'make groups of three', 'brainstorm about summer', 'compare cats and dogs', 'number the paragraphs', 'hide the screen', 'check our guesses']) {
    for (const say of around) assert.equal(same(meant(say(order))), same(meaning(order)), say(order));
  }
});

test('several sentences: only what asks for something counts', () => {
  const knows = (words) => meaning(words) !== '-';
  assert.equal(meant("Great job. Now let's draw a mind map about frogs."), meaning('draw a mind map about frogs'));
  assert.equal(plainly('The frog lives in the water. It eats flies.', knows), null);
});

test('what is said to the students starts nothing new', () => {
  for (const state of [{}, { card: 1 }, { board: 1 }, { warm: 1 }, { timer: 1 }]) for (const said of CLASS) {
    if (said === "Let's do the next one." && (state.card || state.board || state.warm)) continue; // then it is for the app
    assert.equal(meant(said, state), meaning(said, state), said);
  }
});

test('the words that an instruction is about stay whole', () => {
  for (const [said, state, words] of [
    ['Draw a mind map about working together', {}, 'working together'], ['Let me explain how ants work together', {}, 'how ants work together'], ['Change the topic to families living together', { board: 1 }, 'families living together'],
    ["Let's look at a picture of a soccer team", {}, 'a soccer team'], ["Let's see a picture of a group of friends", {}, 'a group of friends'], ["Let's start with a mind map about healthy food for kids", {}, 'healthy food for kids'],
    ["Let's talk about how people lived then", {}, 'how people lived then'], ["Let's find another word for friends", {}, '"friends"'], ["Let's find a synonym for right", {}, '"right"'], ["Let's find the synonym of happy", {}, '"happy"'],
  ]) assert.ok(meant(said, state).includes(words), `${said} ${meant(said, state)}`);
});

test('while something is explained, what one can do is a part of it', () => {
  const state = { board: 1, busy: 1 }, knows = (words) => meaning(words, state) !== '-';
  for (const said of ['You can set a timer for five minutes.', 'We can make it bigger with water.', 'We can cut it into pieces.']) assert.equal(plainly(said, knows, { same: false, firm: true }), null, said);
  assert.ok(plainly("Let's set a timer for five minutes.", knows, { same: false, firm: true }) ?? knows("Let's set a timer for five minutes."));
});
