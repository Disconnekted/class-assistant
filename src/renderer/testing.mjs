// "To test": what still has to be tried on the real computer, with the real voice. Only there while the app is being tested.
// The answers stay on this computer (tests.json). To take the list out of the app, set TESTING to false.

export const TESTING = true;

/** `say` is spoken (or put in the box with a tap), `see` is what should happen. An `id` never changes: the answers hang on it. */
export const TESTS = [
  { title: 'The new look', items: [
    { id: 'look-bar', do: 'Open a PDF and say “Underline the transition words”', see: 'The bar at the bottom shows your words and what was done. “Undo” stands beside it. “Heard” opens the list with “Mistake” and “That was me”.' },
    { id: 'look-question', say: 'Everybody answers', see: 'The question fills the screen in bright colours. Say “Show the page” to have the passage beside it, and “Hide the page” to fill the screen again. The answer shows its sentence on the page.' },
    { id: 'look-tv', do: 'Press Class view with the TV connected, and ask a question', see: 'The question and the answers can be read from the back.' },
    { id: 'look-start', do: 'Press “My PDFs”', see: 'The lesson you had open is the large one. “Carry on” opens it at the page where you stopped.' },
  ] },
  { title: 'New in this version', items: [
    { id: 'class-words', do: 'Say what you want as you say it to your class, such as “Alright, let’s draw a mind map” or “Go ahead and underline paragraph 2”', see: 'It happens, the same as with the short words. Try any instruction of this list in your own words.' },
    { id: 'class-talk', do: 'Teach for ten minutes as always', see: 'What you say to the students, such as “Everyone, write your name on the paper”, starts nothing.' },
    { id: 'question-time', do: 'With a question on the screen, say “I’ll give you 30 seconds”', see: 'The seconds count down below the question, and for the next questions too. “Ten more seconds” adds time, “Stop the timer” takes it away.' },
    { id: 'topic-change', do: 'With a drawing open, say “Change the topic to ocean animals”', see: 'The topic changes, and the ideas stay. After “Change the topic” alone, the next words you say are the topic.' },
    { id: 'photo-card', say: 'Show a picture of puzzles', see: 'One large picture, and no definition. “Change the picture” shows another one, “Close the picture” ends it.' },
    { id: 'show-meanings', do: 'In the warm-up, at the key words, say “Show all the meanings”', see: 'All the meanings appear, also when it is heard as “are all meanings”.' },
  ] },
  { title: 'Changed after your last answers', items: [
    { id: 'photo-change', do: 'With a photo on the screen, say “Change the picture”', see: 'Another photo of the same thing. After “That’s the wrong picture”, the old one never comes back for that word.' },
    { id: 'type-topic', do: 'Say “Let me explain the life cycle of a frog”, then “The frog lays eggs”, “The eggs become tadpoles” and so on', see: 'A cycle from the first words, with no need to name the type. It also works when you pause after “Let me explain”. “The history of …” gives a timeline.' },
    { id: 'type-change', do: 'While a drawing is open, say “I want a timeline” or “It’s a cycle”', see: 'The same ideas in the other kind of drawing.' },
    { id: 'warm-page', say: 'Warm up', see: 'Colour and photos of what the passage is about, and the warm-up questions that your book prints (it says from which page). Say “Next” to go on, and “Now read” to begin the passage.' },
    { id: 'warm-ideas-2', do: 'During the first step, repeat what students say, such as “Comic book” or “Good, a red kite”', see: 'Every one appears on the screen as a yellow note. “Undo” takes the last one away.' },
    { id: 'warm-words-2', do: 'In the warm-up, say “Next” after the questions. “Show the meaning” opens one word', see: 'The key words that your book lists, each with its meaning and the words around it in the passage.' },
    { id: 'warm-check', say: 'Check our guesses', see: 'After reading: each sentence you guessed about, the answer, and its place on the page.' },
    { id: 'break-2', say: 'Break up photosynthesis', see: 'Its syllables light up one after the other, without a voice. “Show it again” repeats it. Below, what its parts mean.' },
    { id: 'questions', say: 'Everybody answers', see: 'The questions are clear, and only one answer is right.' },
  ] },
  { title: 'Fixed after your last try', items: [
    { id: 'aloud', say: 'Read paragraph 2', see: 'With “Read aloud in my voice” switched on (start screen) and about 10 seconds of teaching heard, it sounds like you. “Stop” ends it.' },
    { id: 'causes', do: 'Say “Let me explain why rivers flood”, then a few reasons, and then “Let me explain how to make tea”', see: 'The second one starts a new drawing. In the first, the cause stands on the left and the effect on the right.' },
    { id: 'map-more', do: 'In a mind map about frogs, say “Habitat”, then “Go to habitat”, then “Ponds”', see: 'A yellow line shows the branch that you add to. The bar above the drawing says whether you can go on. “Add another branch” goes back to the topic.' },
    { id: 'synonym', do: 'Say “Synonym for” and a word on the page', see: 'A fitting word is written above it, also between tight lines.' },
    { id: 'follow', do: 'Read a paragraph of the page aloud', see: 'After your first sentence, a soft blue marker keeps up with your voice.' },
    { id: 'glide', say: 'Underline the main idea of paragraph 2', see: 'The page glides closer, a pen draws a straight orange line, and the page goes back.' },
    { id: 'circle', say: 'Question 2, circle B', see: 'If the page has two of them, “Show another” goes to the other one.' },
    { id: 'pick', say: 'Pick a student', see: 'A name from the list you typed. “Next” picks the next student.' },
  ] },
  { title: 'Reading and marks', items: [
    { id: 'follow-first', say: 'Follow my reading', see: 'Now read: the marker follows from the first words.' },
    { id: 'follow-stop', say: 'Stop following', see: 'The marker stays away. “Follow my reading” brings it back.' },
    { id: 'colours', say: 'Highlight the reasons', see: 'On a page that gives reasons: only the reasons turn blue, and a small key shows what the colours mean.' },
    { id: 'note', say: 'Make a note above paragraph 2: first reason', see: 'The note looks handwritten, stands above paragraph 2 and covers no text.' },
    { id: 'hide-marks', say: 'Hide the marks', see: 'The page is clean. “Show the marks” brings them all back.' },
  ] },
  { title: 'Mind maps', items: [
    { id: 'map', say: 'Brainstorm about frogs', see: 'Say a few ideas, such as “They live in ponds”, then “That’s it”. Each branch draws itself and looks tidy.' },
    { id: 'map-only', do: 'Say “Show only” and the name of a branch', see: 'Only that branch stays bright. “Show everything” brings back the rest.' },
    { id: 'explain', say: 'Let me explain', see: 'Explain something in a few steps, such as how to make tea. The drawing grows while you talk, and its pictures fit your words.' },
    { id: 'compare', do: 'Say “Let me explain the difference between cats and dogs”, then some facts', see: 'Each side has its own colour. What is true for both stands in “Both”.' },
  ] },
  { title: 'Passages and questions', items: [
    { id: 'transitions', say: 'Underline the transition words', see: 'All of them on this page, in purple, and no jump to another page.' },
    { id: 'line', say: 'Underline paragraph 2, line 3', see: 'Exactly that line.' },
    { id: 'ideas', say: 'Write the main idea next to each paragraph', see: 'A few easy words at every paragraph. Needs “Smarter drawings” from the start screen.' },
    { id: 'answers', say: 'Check the answers', see: 'The first question comes up. “Show the answer” marks its sentence on the page, and “Next question” goes on.' },
  ] },
  { title: 'In front of the class', items: [
    { id: 'tv', do: 'Press Class view with the TV connected', see: 'The TV shows a clean page. Marks, notes and the colour key can be read from the back.' },
    { id: 'captions', say: 'Turn on the captions', see: 'After “Learn my voice”: your words appear while you speak. Students’ words don’t.' },
    { id: 'screen', say: 'Hide the screen', see: 'The page is covered. “Show the screen” brings it back.' },
    { id: 'timer', say: 'Give them five minutes', see: 'A countdown appears and can be read from the back.' },
    { id: 'together', say: 'Everybody answers', see: 'A question with choices, time to think, then “Show your answer!”. “Show the answer” ends it.' },
    { id: 'easier', say: 'Ask an easier question', see: 'A simpler question about the same part. “Ask a harder question” does the opposite.' },
    { id: 'review', say: 'Review last week\'s words', see: 'In a later lesson: a quiz with words from before. A word they miss comes back sooner.' },
    { id: 'quiz', say: 'Quiz them on the words', see: 'Questions about words on this page, with the answer hidden until you ask.' },
  ] },
  { title: 'Your voice and microphone', items: [
    { id: 'mine', do: 'Teach for ten minutes with your learned voice', see: 'Your instructions are not called “Someone else”.' },
    { id: 'others', do: 'Let somebody else say “Highlight the title”', see: 'Nothing is marked.' },
    { id: 'mic', do: 'Use Discord while the app listens', see: 'Your microphone sounds the same as always there.' },
  ] },
];
const ALL = TESTS.flatMap(({ items }) => items);

/** The answers as text, to paste into a message. */
export function testsAsText(answers) {
  const what = ({ say, do: act }) => (say ? `“${say}”` : act);
  const lines = (state) => ALL.filter(({ id }) => answers[id]?.state === state).map((item) => {
    const { note, heard, version } = answers[item.id];
    return [`- ${what(item)} (${version})`, ...(note ? [`  ${note}`] : []), ...(heard ? [`  Heard: “${heard.said}” Did: ${heard.did || 'Nothing'} (page ${heard.pages.join(' and ')} of ${heard.pdf})`] : [])].join('\n');
  });
  const open = ALL.filter(({ id }) => !answers[id]).map((item) => `- ${what(item)}`);
  return [['Problems', lines('problem')], ['Works', lines('works')], ['Not tried yet', open]].filter(([, list]) => list.length).map(([title, list]) => `${title}:\n${list.join('\n')}`).join('\n\n');
}

/**
 * @param {{desktop: object, $: Function, use(phrase: string): boolean, open(): void, close(): void, lastHeard(): object | null}} app
 *   `lastHeard` is the line that was heard last, if that was just now: it goes with a problem.
 */
export function createTesting({ desktop, $, use, open, close, lastHeard }) {
  if (!TESTING) return;
  const make = (tag, props, ...children) => { const element = Object.assign(document.createElement(tag), props); element.append(...children); return element; };
  let answers = {}, version = '';
  const ready = Promise.all([
    desktop.tests.read().then((saved) => { answers = saved; }),
    desktop.version().then((number) => { version = number; }),
  ]).catch((error) => console.error(error)).then(count);

  function count() {
    const tried = ALL.filter(({ id }) => answers[id] && (answers[id].state === 'works' || answers[id].version === version)).length; // what was changed since is to be tried again
    $('tests-label').textContent = `To test ${tried}/${ALL.length}`;
    $('tests-count').textContent = tried === ALL.length ? 'You tried everything. Thank you!' : `${tried} of ${ALL.length} tried.`;
    $('tests-copy').hidden = !Object.keys(answers).length;
  }
  async function keep(id, answer) {
    const old = answers[id];
    answers = { ...answers, [id]: answer };
    if (!answer) delete answers[id];
    count();
    try { await desktop.tests.write(answers); } catch {
      if (answers[id] !== answer && (answers[id] || answer)) return; // it was changed again since
      answers = { ...answers, [id]: old };
      if (!old) delete answers[id];
      count();
      tell("I couldn't save that answer.");
    }
  }

  // Told here: on the start screen there is no line for messages.
  const tell = (text) => { $('tests-count').textContent = text; };

  function row(item) {
    const { id, see } = item, answer = answers[id];
    const what = item.say ? make('button', { className: 'phrase', textContent: `“${item.say}”`, title: 'Put this in the box below' }) : make('strong', { textContent: item.do });
    if (item.say) what.onclick = () => { if (!use(item.say)) tell('Open a PDF first.'); };
    const element = make('li', {}, what, make('p', { className: 'setting', textContent: see }));
    element.dataset.test = id;
    if (answer) element.dataset.state = answer.state;
    const choice = (state, text) => {
      const button = make('button', { textContent: text });
      const on = answer?.state === state;
      button.setAttribute('aria-pressed', on);
      button.onclick = async () => {
        const line = state === 'problem' && lastHeard(), now = answers[id];
        if (on && now?.note) return element.querySelector('input')?.focus(); // what was written is not thrown away by a second press
        const heard = line ? { said: line.said, did: line.did, pages: line.pages, pdf: line.pdf } : now?.heard;
        await keep(id, on ? null : { state, version, time: Date.now(), ...(now?.note ? { note: now.note } : {}), ...(heard ? { heard } : {}) });
        line?.finished?.then(() => { if (answers[id]?.heard && answers[id].heard.said === line.said && answers[id].heard.did !== line.did) keep(id, { ...answers[id], heard: { ...answers[id].heard, did: line.did } }); });
        const fresh = row(item);
        element.replaceWith(fresh);
        (fresh.querySelector('input') ?? [...fresh.querySelectorAll('.answers button')].find((other) => other.textContent === text)).focus();
      };
      return button;
    };
    element.append(make('div', { className: 'answers' }, choice('works', 'Works'), choice('problem', 'Problem')));
    if (answer?.state === 'problem') {
      const box = make('input', { className: 'wanted', value: answer.note ?? '', placeholder: 'What went wrong? (optional)' });
      box.setAttribute('aria-label', 'What went wrong?');
      const note = () => { if (answers[id] && box.value.trim() !== (answers[id].note ?? '')) keep(id, { ...answers[id], note: box.value.trim() }); };
      let timer;
      box.oninput = () => { clearTimeout(timer); timer = setTimeout(note, 300); };
      box.onchange = () => { clearTimeout(timer); note(); };
      box.onkeydown = (event) => { if (event.key === 'Enter') box.blur(); };
      element.append(box);
      if (version && answer.version !== version) element.append(make('p', { className: 'setting', textContent: `You saw this in ${answer.version}. Please try again: now it is ${version}.` }));
    }
    return element;
  }

  $('show-tests').hidden = false;
  $('show-tests').onclick = async () => {
    if ($('tests').checkVisibility()) return close(); // it can be open in a panel that is put away
    await ready;
    $('tests-list').replaceChildren(...TESTS.map(({ title, items }) => make('section', {}, make('h3', { textContent: title }), make('ul', {}, ...items.map(row)))));
    open();
  };
  $('tests-close').onclick = close;
  $('tests-copy').onclick = async () => { await desktop.copy(testsAsText(answers)); tell('Copied. You can paste it into a message.'); };
}
