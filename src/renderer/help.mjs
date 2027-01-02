// "What can I say?": the things to say, by what they are for. A tap puts one in the box, ready to change.

export const PHRASES = [
  { title: 'Mark the page', when: 'page', say: ['Highlight the topic sentence', 'Underline paragraph 2, line 3', 'Underline the transition words', 'Highlight the reasons', 'Number the lines', 'Question 2, circle B', 'Highlight what the farmer said', 'Underline the words that show contrast', 'Highlight the answer to question 3', 'Highlight the main ideas', 'Circle the verbs in paragraph 1', 'Number the paragraphs', 'Underline it instead', 'Undo', 'Delete all the highlights'] },
  { title: 'Words', when: 'page', say: ['Synonym for important', 'Synonym for important in paragraph 2', 'What does important mean?', 'Opposite of important', 'Break up photosynthesis', 'Highlight the key words'] },
  { title: 'Notes', when: 'page', say: ['Make a note: check your spelling', 'Make a note above paragraph 2: first reason', 'Write the main idea next to each paragraph', 'The answer to number 3 is because'] },
  { title: 'Look at a page', when: 'page', say: ['Go to page 6', 'Next page', 'Go back', 'Show pages 2 and 3 together', 'Zoom in'] },
  { title: 'Keep everyone together', when: 'page', say: ['Focus on paragraph 2', 'Show the whole page', 'Read paragraph 2', 'Follow my reading', 'Give them five minutes', 'Start a stopwatch', 'Hide the marks', 'Hide the screen', 'Turn on the captions'] },
  { title: 'Before and after reading', when: 'page', say: ['Warm up', 'Now read', 'Check our guesses', 'Look back at our ideas'] },
  { title: 'Activities', when: 'page', say: ['Check the answers', 'Ask a question about paragraph 2', 'Ask an easier question', "I'll give you 30 seconds", 'Everybody answers', "Review last week's words", 'Show the answer', 'Quiz them on the words', 'Pick a student', 'Make groups of three'] },
  { title: 'Mind maps and drawings', when: 'board', say: ['Start a mind map about frogs', 'Let me explain the life cycle of a frog', 'I want a timeline', 'Change the topic to ocean animals', 'Change the picture', 'Continue the mind map', 'More about habitat', 'Add another branch', 'Show only habitat', 'Hide the ideas', 'Close the board'] },
  { title: 'Plan', when: 'page', say: ['Prepare this page', 'Homework is page 12 for Friday', 'Look up penguins', 'Show a picture of a whale', 'Look that up'] },
];

const HELP = /^\W*(?:(?:okay|ok|so|and|now|please|assistant|hey)[\s,]+)*(?:what\s+(?:can|could)\s+i\s+(?:say|ask\s+you|tell\s+(?:you|it))(?:\s+to\s+(?:you|it))?|(?:show|open)\s+(?:me\s+)?(?:the\s+)?(?:help|commands|list\s+of\s+(?:commands|instructions))|what\s+can\s+(?:you\s+do\W+assistant|the\s+(?:app|assistant)\s+do))(?:\s+(?:please|here|now))?\W*$/i;
export const wantsHelp = (text) => HELP.test(text);

/** @param {{$: Function, use(phrase: string): void, onBoard(): boolean, open(): void}} app */
export function createHelp({ $, use, onBoard, open }) {
  const make = (tag, props, ...children) => { const element = Object.assign(document.createElement(tag), props); element.append(...children); return element; };
  function draw() {
    const first = onBoard() ? 'board' : 'page';
    const groups = [...PHRASES].sort((a, b) => (b.when === first) - (a.when === first));
    $('help-list').replaceChildren(...groups.map(({ title, say }) => make('section', {}, make('h3', { textContent: title }), make('ul', {}, ...say.map((phrase) => {
      const button = make('button', { textContent: `“${phrase}”`, title: 'Put this in the box below' });
      button.onclick = () => use(phrase);
      return make('li', {}, button);
    })))));
  }
  return { show() { draw(); open(); } };
}

/** An example for the empty box, a different one each time. */
export const example = (turn) => { const all = PHRASES.filter(({ when }) => when === 'page').flatMap(({ say }) => say); return all[turn * 5 % all.length]; };
