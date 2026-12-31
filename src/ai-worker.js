// Runs the AI model apart from the window. Everything stays on this computer.
require('./files'); // finds the libraries after a small update
const { pathToFileURL } = require('node:url');
const { fetchAi, enginePath, modelFile } = require('./ai-model');

const KINDS = ['steps', 'cycle', 'timeline', 'compare', 'cause', 'map'];
const EXPLAIN = `You turn a teacher's spoken explanation into a simple diagram for children learning English. Use only what the teacher said. Never add facts.
kind:
steps = how to do or make something
cycle = the end leads back to the start
timeline = dates or ages in a life or in history
compare = the teacher talks about two things in turn, such as frogs and toads, or says that one thing is like another, such as a heart and a pump
cause = a story where one event makes the next one happen
map = parts or ideas of one topic
title: the topic, at most 5 words.
boxes: 3 to 8, in order, with a box for every reason and every example the teacher gives. Each is a short simple sentence of at most 8 words that makes sense alone.
For timeline, each box has a date or an age, and what happened then.
For compare, first name thing A and thing B in one or two words, then for each box say if it is about A, B or both.`;
const MEANING = `You are a picture dictionary for children who are learning English. Write what the word means in the sentence, in 2 to 8 very easy words, like a dictionary does. The meaning must be the same kind of word: a describing word for a describing word, a thing for a thing, an action for an action. Do not use the word itself, and do not repeat the sentence.
Examples: brave = not afraid. heavy = hard to lift. leaped = jumped far. whisper = to speak very quietly. orchard = a place where fruit trees grow.`;
const ANSWERS = `question: one short and easy question of at most 14 words that is clear without other words around it.
answer: a short answer of at most 12 words, with words from the passage.`;
const QUESTIONS = `You are a kind reading teacher. You write questions about a passage for children who are learning English. The answer to every question must be written in the passage. Never ask about anything that the passage does not say.
Write 4 questions:
1. a question about a detail, with who, what, where, when or how many
2. another question about a different detail
3. a question that starts with Why or How, about a reason, a result or a way that the passage gives
4. a question about what the passage is mostly about
${ANSWERS}`;
const EASY = `You are a kind reading teacher. You write very easy questions about a passage for beginners who are learning English. One sentence of the passage gives the whole answer, with the same words as the question. Never ask why or how. Never ask about anything that the passage does not say.
Write 4 questions, each about a different sentence, with who, what, where, when or how many.
question: at most 10 easy words, clear without other words around it.
answer: 1 to 5 words, copied from the passage.`;
const HARD = `You are a kind reading teacher. You write harder questions about a passage for children who are learning English. A good question makes them put two or more sentences of the passage together. Never ask about anything that the passage does not say.
Write 4 questions:
1. a question that starts with Why, about a reason that the passage gives
2. a question that starts with How, about how something changes, helps or is different
3. a question about what two parts of the passage say about the same thing
4. a question about what the writer mostly wants to say
${ANSWERS}`;
const CHOICES = `You are a kind reading teacher. You write questions with choices about a passage for children who are learning English. The right answer must be written in the passage. Never ask about anything that the passage does not say.
Write 3 questions, each about a different part of the passage.
question: one short and easy question of at most 14 words, with who, what, where, when, why or how.
answer: the right answer, 1 to 7 words, with words from the passage.
wrong: three wrong answers, as long as the right answer and of the same kind. Each is about something that the passage does NOT mention, so that it is surely wrong. Never use something true from the passage. Never two that mean the same.
Example: for "The fox sleeps under the sand to stay cool", the question is "Where does the fox sleep?", the answer "under the sand", and wrong are "in a tall tree", "next to a river" and "inside a house".`;
const FIND = `You help a reading teacher. You get a passage with numbered sentences, and what the teacher wants to mark in it.
best: the number of the one sentence that shows it best. For a question, the sentence that gives the answer itself.
more: the numbers of other sentences that show it just as clearly. Mostly there are none.
Words of teachers: setting = where and when it happens. problem = what goes wrong. solution = how the problem is solved. opinion = what somebody thinks or wants. fact = what can be proved. counterargument = what people who disagree say.`;

const GIST = `You help children who learn English. You get one paragraph of a passage. Write its main idea in very simple English, as a short sentence of 4 to 9 words, in your own words.
Say what the whole paragraph is about, not only its first or last detail. For a story, say what happens in this paragraph, never a lesson about life. Name the person or thing, not "he" or "it". Never add facts. Never begin with "The paragraph".`;

let ai = null; // a promise of {llama, chat(system, user, schema, options)}

async function load(root, processor) {
  const { getLlama, LlamaChatSession } = await import(pathToFileURL(enginePath(root)));
  const start = async (gpu) => {
    const llama = await getLlama({ build: 'never', gpu, logLevel: 'error', progressLogs: false });
    const model = await llama.loadModel({ modelPath: modelFile(root) });
    const context = await model.createContext({ contextSize: 2048, sequences: 2 });
    // Drawings and meanings each have their own place, so that their instructions are only read once.
    return { llama, sequences: new Map([[EXPLAIN, context.getSequence()], [MEANING, context.getSequence()]]), grammars: new Map() };
  };
  // The graphics card if there is one. If that fails, the window asks again for the processor alone.
  const made = await start(processor ? false : 'auto');
  const { llama, sequences, grammars } = made;
  for (const system of [QUESTIONS, EASY, HARD, CHOICES, FIND, GIST]) sequences.set(system, sequences.get(EXPLAIN)); // they share a place, because nobody explains and asks at once
  const grammarOf = async (schema) => {
    const key = JSON.stringify(schema);
    if (!grammars.has(key)) grammars.set(key, await llama.createGrammarForJsonSchema(schema));
    return grammars.get(key);
  };
  return {
    on: llama.gpu || 'processor',
    async chat(system, user, schema, { maxTokens, signal, onText }) {
      const chat = new LlamaChatSession({ contextSequence: sequences.get(system), systemPrompt: system });
      try {
        const text = await chat.prompt(user, { temperature: 0, grammar: await grammarOf(schema), maxTokens, signal, ...(onText && { onTextChunk: onText }), budgets: { thoughtTokens: 0 } });
        const from = text.indexOf('{');
        return JSON.parse(from < 0 || !/^\s*\{/.test(text) ? `{${text}` : text);
      } finally { chat.dispose({ disposeSequence: false }); }
    },
  };
}

const text = (maxLength) => ({ type: 'string', maxLength });
const list = (items) => ({ type: 'array', minItems: 1, maxItems: 9, items });
const object = (properties) => ({ type: 'object', properties });
/** What an answer looks like for each kind of drawing, so that a comparison always says what each box is about. */
function drawingSchema(kind) {
  const plain = KINDS.filter((one) => one !== 'timeline' && one !== 'compare');
  const shapes = {
    timeline: object({ kind: { enum: ['timeline'] }, title: text(50), boxes: list(object({ date: text(20), happened: text(70) })) }),
    compare: object({ kind: { enum: ['compare'] }, title: text(50), A: text(24), B: text(24), boxes: list(object({ about: { enum: ['A', 'B', 'both'] }, says: text(70) })) }),
  };
  if (kind) return shapes[kind] ?? object({ kind: { enum: [kind] }, title: text(50), boxes: list(text(70)) });
  return { oneOf: [object({ kind: { enum: plain }, title: text(50), boxes: list(text(70)) }), shapes.timeline, shapes.compare] };
}
/** Every box as one line: "1950: she was born", "Frog: smooth skin". */
const asLines = (answer) => ({ ...answer, boxes: (answer.boxes ?? []).map((box) => (typeof box === 'string' ? box : [box.about ? { A: answer.A, B: answer.B }[box.about] ?? 'Both' : box.date, box.happened ?? box.says].filter(Boolean).join(': '))) });

const meaningSchema = object({ meaning: text(60) });

const gistSchema = object({ idea: text(70) });

const questionsSchema = object({ questions: { type: 'array', minItems: 1, maxItems: 4, items: object({ question: text(110), answer: text(90) }) } });

const choicesSchema = object({ questions: { type: 'array', minItems: 1, maxItems: 3, items: object({ question: text(110), answer: text(60), wrong: { type: 'array', minItems: 3, maxItems: 3, items: text(60) } }) } });

const findSchema = (count) => { const number = { enum: Array.from({ length: count }, (_, i) => i + 1) }; return object({ best: number, more: { type: 'array', minItems: 0, maxItems: 3, items: number } }); };

function writeQuestions(system, schema, passage, signal, some) {
  let written = '', finished = 0;
  const onText = (chunk) => {
    written += chunk;
    const made = [...written.matchAll(/\{\s*"question"\s*:(?:[^"{}]|"(?:[^"\\]|\\.)*")*\}/g)];
    if (made.length > finished) { finished = made.length; some(made.map(([one]) => JSON.parse(one))); }
  };
  return ai.then(({ chat }) => chat(system, `Passage: ${passage.slice(0, 3600)}`, schema, { maxTokens: 420, signal, onText })).then(({ questions }) => questions);
}

const jobs = {
  /** Which sentences show something, by number, starting at 1. */
  find({ what, sentences }, signal) {
    return ai.then(({ chat }) => chat(FIND, `Passage:\n${sentences.map((one, i) => `${i + 1}. ${one}`).join('\n').slice(0, 5000)}\n\nThe teacher wants to mark: ${what}`, findSchema(sentences.length), { maxTokens: 80, signal })).then(({ best, more }) => ({ sentences: [...new Set([best, ...more])] }));
  },
  explain({ said, topic, kind }, signal) {
    return ai.then(({ chat }) => chat(EXPLAIN, `${topic ? `Topic: ${topic}\n` : ''}The teacher said: ${said.join(' ').slice(-3500)}`, drawingSchema(kind), { maxTokens: 700, signal })).then(asLines);
  },
  /** `some` gets the questions that are finished, so that the class can begin with the first one. */
  questions: ({ passage, level }, signal, some) => writeQuestions({ 1: EASY, 3: HARD }[level] ?? QUESTIONS, questionsSchema, passage, signal, some),
  /** Questions with one right answer and three wrong ones. */
  choices: ({ passage }, signal, some) => writeQuestions(CHOICES, choicesSchema, passage, signal, some),
  /** The main idea of a paragraph, in a few easy words. `before` is the paragraph above it, which tells who "she" is. */
  gist({ paragraph, before }, signal) {
    return ai.then(({ chat }) => chat(GIST, `${before ? `The paragraph before it, only to know who and what is meant: ${before.slice(-400)}\n\n` : ''}Paragraph: ${paragraph.slice(0, 1800)}`, gistSchema, { maxTokens: 40, signal }));
  },
  meaning({ word, sentence }, signal) {
    return ai.then(({ chat }) => chat(MEANING, `Sentence: ${sentence.slice(0, 500) || word}\nWord: ${word}`, meaningSchema, { maxTokens: 40, signal }));
  },
};

// Started by the tests with plain Node, there is no parentPort.
const port = process.parentPort ?? { postMessage: (message) => process.send(message), on: (_event, act) => process.on('message', (data) => act({ data })) };
const send = (message) => port.postMessage(message);
let queue = Promise.resolve();
const running = new Map(); // id to AbortController

port.on('message', async ({ data: { type, id, root, processor, job, ask } }) => {
  if (type === 'fetch') {
    const { net } = require('electron');
    let last = 0;
    try {
      await fetchAi(root, (url, options) => net.fetch(url, options), (progress) => {
        if (Date.now() - last < 200) return;
        last = Date.now();
        send({ type: 'progress', ...progress });
      });
      send({ type: 'fetched' });
    } catch (error) { send({ type: 'fetch-failed', message: error.message }); }
  } else if (type === 'load') {
    ai ??= load(root, processor);
    ai.then(async ({ on, chat }) => {
      // The first answers on a graphics card can take 8 seconds each, while its driver gets ready. That happens here, before anyone waits.
      await chat(MEANING, 'Sentence: The sky is blue.\nWord: blue', meaningSchema, { maxTokens: 40 }).catch(() => {});
      // Whole drawings, of one kind each, because the card also gets ready for longer texts and other kinds of answers.
      await chat(EXPLAIN, 'Topic: tea\nThe teacher said: You boil some water. You put the tea in a cup. You pour the water on it. You wait three minutes and drink it.', drawingSchema(), { maxTokens: 200 }).catch(() => {});
      if (on !== 'processor') await chat(EXPLAIN, 'Topic: day and night\nThe teacher said: The day is bright. The night is dark. We work in the day. We sleep at night.', drawingSchema('compare'), { maxTokens: 200 }).catch(() => {});
      return { on };
    }).then(({ on }) => send({ type: 'loaded', on }), (error) => { console.error(error); send({ type: 'load-failed', message: error.message }); });
  } else if (type === 'cancel') running.get(id)?.abort();
  else if (type === 'ask') {
    const stop = new AbortController();
    running.set(id, stop);
    queue = queue.then(async () => {
      if (stop.signal.aborted) return send({ type: 'answer', id, answer: null });
      const from = Date.now();
      try { send({ type: 'answer', id, answer: await jobs[job](ask, stop.signal, (answer) => send({ type: 'part', id, answer })), took: Date.now() - from }); } catch (error) { if (!stop.signal.aborted) console.error(error); send({ type: 'answer', id, answer: null }); }
    }).finally(() => running.delete(id));
  }
});
