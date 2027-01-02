# Class Assistant

A Windows app that keeps PDFs, marks them by hand, and carries out typed or spoken instructions
("Everyone highlight the sentence..."). Free, and works without claude.ai. Only looking things up needs the internet.

- `src/boot.js`: starts the newest working version, and goes back if an update doesn't start. `src/files.js`: finds files in an update or the program folder.
- `src/updates.js`: finds and installs small updates (`updates/latest.json` in the GitHub repository).
- `src/main.js`: window, file dialogs, and what the page may ask for (`preload.js` is the only bridge).
- `src/library.js`: the PDFs and their marks, kept in the user's app data. `src/lookup.js`: Wikipedia search.
- `src/ai-model.js`: downloads the AI model and its engine once (`src/ai-engine.json` lists the engine's files; `tools/ai-engine.mjs` writes it).
  `src/ai-worker.js` runs it, `src/renderer/ai-check.mjs` checks what it says. Without it, everything works by rules. `npm run test:ai` uses the real model.
- `src/speech-model.js`: downloads the recogniser once. `src/speech-worker.js`: sound to text, in its own process.
- `src/voice-match.js`: tells the teacher's voice from others. `src/models/`: small models that ship with the app.
- `src/renderer/command.mjs`: words to instructions. `match.mjs`: finds the words in the PDF, allowing mistakes.
- `positions.mjs`: "paragraph 2, line 3" to a place. `numbers.mjs`: spoken numbers. `columns.mjs`: reading order of scanned columns.
- `layout.mjs`: hears which pages to show side by side.
- `explain.mjs`: an explanation to steps, a cycle, a timeline, a comparison, causes or ideas. `board-talk.mjs`: instructions for the board. `drawing-kind.mjs`: which drawing fits, from the topic ("the life cycle of a frog") or its name ("I want a cycle"). `board.mjs`, `board-layout.mjs`: the board. `pictures.mjs`: small pictures, made by `tools/pictures.mjs`.
- `src/renderer/pdf-text.mjs`: PDF text, where it sits, page numbers. `marks.mjs`: drawing and saving marks.
- `meaning.mjs`, `meaning-worker.mjs`, `word-pieces.mjs`: finds the sentence about a topic, on this computer.
- `screen.mjs`: the cover ("Hide the screen") and live captions, which show only a learned voice and are never kept. While they are on, `speech-worker.js` works out the words so far about once a second.
- `timer.mjs`: the countdown ("Give them five minutes") and the stopwatch. The spotlight is `light` in `viewer.mjs`.
- `reader.mjs`: reads a place aloud with the teacher's own voice or a Windows voice, and tells its own words from "stop".
- `src/own-voice.js`, `own-voice-worker.js`, `src/renderer/own-voice.mjs`: the teacher's own voice. Only if the teacher switches it on: up to 18 seconds of surely the teacher's voice are kept in `own-voice/sample.f32` on the PC, and can be deleted under "What I heard".
- `prep.mjs`: lesson prep: suggests key words, easy meanings and main ideas, and keeps what the teacher ticked.
- `activity-talk.mjs`: hears "ask a question about paragraph 2", "word quiz", "pick a student", "make groups". `activities.mjs`: the card for them.
- `src/renderer/review.mjs`: "review last week's words": which words come back, and when.
  `questions.mjs`: keeps only questions of the AI model that the passage answers. Without the model, a sentence with a gap. Names stay in `students.json` on the PC.
- `src/renderer/warmup.mjs`: "Warm up": a few minutes before a passage is read. `warmup-talk.mjs`: what is said to it, and which questions and guesses of the AI model are good enough.
  `page-warmup.mjs`: the questions and key words that the book prints before the passage. `page-pictures.mjs`: the pictures on a page.
  `photo-talk.mjs`: "Change the picture". `src/lookup.js` takes only real photos (`isRealPhoto`, `otherFits`, `looksReal` in `src/photo-check.js`), and remembers refused ones in photos.json. For common class words it first uses `src/photo-picks.json`: photos that were looked at one by one. To add a word, look at the photo first.
  `text-type.mjs`: the kinds of text, how each is built, and the words that show it. Jobs `warmup` and `guess` in `src/ai-worker.js`.
- `src/renderer/word-break.mjs`: "Break up photosynthesis". `word-parts.mjs`: the parts that mean something, only where it is sure.
  `src/syllables.js` reads `src/syllables.json.gz`, which `tools/syllables.mjs` makes from the CMU dictionary and the hyphenation patterns of TeX.
- `help.mjs`: "What can I say?"; a test checks that the app understands every phrase on the list. `icons.mjs`: the pictures on the buttons, drawn for this app.
- `src/listen-ahead.js`: works out the words during a pause, so that they are ready when it counts as the end. Short whole instructions don't wait for that.
- `src/voice-gate.js`: silences chatter and raises a quiet voice, on the copy of the sound only. The app must never move the microphone level in Windows.
- The look (0.36.0): the page is as large as possible and one bar at the bottom (`#dock` in `index.html`) holds the microphone, what was said, Undo and the tools. Activities fill the page area in bright colours, or stand beside the page (`.docked`). Always light: pages are white, and the class reads dark text on white best. Fonts: Figtree for the app, Lexend for activities (both OFL).
- `src/renderer/colour-key.mjs`: the colours that always mean the same. `src/renderer/hide-marks.mjs`: "Hide the marks".
- `src/renderer/follow.mjs`: the soft marker that follows what the teacher reads aloud.
- `src/renderer/amounts.mjs`: the numbers that stand out in a drawing. `src/renderer/picture-for.mjs`: a picture that shows what the words say, or none.
- `src/renderer/testing.mjs`: the "To test" list. `TESTING = false` takes it out of the app.
- `src/renderer/hand.mjs`: new marks are drawn stroke by stroke, as with a pen. The marks themselves are kept at once.
- `src/renderer/drawings.mjs`: the small pictures on the board, made by `tools/drawings.mjs` from Fluent Emoji.
- `src/photo-check.js`: which photos a class of children may see; in doubt none. `tools/photo-words.mjs` builds its word list from WordNet.
- `class-talk.mjs`: takes off what is said around an instruction ("Alright everyone, let's go ahead and … together") and turns other wordings into the one the app knows. Only for words that nothing else understands; `test/class-talk.test.mjs` holds wordings that must work and class talk that must start nothing.
- `photo-card.mjs`: "Show a picture of a whale": one large photo. Photos called wrong are kept per word in `wrong-photos.json` on the PC; changed ones come round again.
- `mistakes.mjs`: the "Mistake" button on each heard line; the reports stay in `mistakes.json` on the PC.
- `scans.mjs`: reads scanned pages (kept in the library as `scans.json`). `answers.mjs`: finds a question and the space for its answer.
- `tasks.mjs`: hears homework and dates. `task-list.mjs`: the list. Marks are made at once with "Show another"; only deleting asks first (`app.mjs`).
- `language.mjs`: grammar requests and talk about words. `words.mjs`: meanings, synonyms, key words. `places.mjs`: sentences and paragraphs by position.
- `passage-parts.mjs`: the examples, reasons, opinions, characters, or what somebody says, found by rules. For the setting or the ending it needs the AI model (job `find` in `src/ai-worker.js`).
- `src/thesaurus.js`: looks words up in `src/models/words.json.gz`, which `tools/thesaurus.mjs` builds from WordNet. `vocabulary.mjs`: reads word lists in the PDFs.
- `classes.mjs`: the start screen, classes, their files and links. `history.mjs`: the one undo list for marks, tasks and classes.
- `src/renderer/tools.mjs`: highlighter, underline, pen, note, eraser. `viewer.mjs`: pages. `app.mjs`: the window.
- Saving uses pdf.js's own editor records (internal format), so rerun `npm run test:app` after updating pdfjs-dist.

`npm install`, then `npm start`, `npm test`, `npm run test:app`, `npm run test:listen` (see the file for its arguments),
`npm run package` (Windows build in `dist/`). The sample PDF is printed from `tools/sample.html`.

To publish an update: raise `version` in package.json, run `npm test`, `npm run test:app`, `npm run test:drawing` `npm run test:power` (resting), `npm run test:activities`, `npm run test:warmup`, `npm run test:words`, `npm run test:screen`, `npm run test:trial` (what went wrong in the try-out of 0.25), `npm run test:passage` (many ways to talk about a passage), `npm run test:tryout` (the first try-out with a class book) and `npm run test:lesson` (a whole lesson, every line must
be right), have a separate Claude review the changes, run `node tools/update.mjs updates`, then put version, needs, notes,
url and sha256 in `updates/latest.json`. If the toolkit, libraries, models or `boot.js` changed, raise `NEEDS` in `src/updates.js` and
give out the full Windows build instead.

Speech: Parakeet TDT 0.6B v2 by NVIDIA (CC BY 4.0), run with sherpa-onnx (Apache 2.0). Speech detection: Silero VAD (MIT).
Reading aloud in the teacher's voice, if downloaded: Pocket TTS by Kyutai (CC BY 4.0), exported to ONNX by KevinAHM. Only for the voice of the person who uses the app.
Voice matching: WeSpeaker ResNet34-LM trained on VoxCeleb (CC BY 4.0).
Meaning: all-MiniLM-L6-v2 and ms-marco-MiniLM-L-6-v2 (Apache 2.0), run with ONNX Runtime Web (MIT). Scanned pages: Tesseract with its English data (Apache 2.0).
Drawings and simple meanings, if downloaded: Gemma 4 E2B by Google, packed by Unsloth (Apache 2.0), run with node-llama-cpp and llama.cpp (MIT).
Small pictures on the board: Fluent Emoji (flat), Microsoft (MIT). Handwriting: Patrick Hand, Patrick Wagesreiter (SIL Open Font License). Grammar: compromise (MIT). Meanings and synonyms: WordNet, Princeton University (WordNet licence).
Syllables: the CMU Pronouncing Dictionary, Copyright (C) 1993-2015 Carnegie Mellon University (BSD 2-clause, `src/CMUdict-LICENSE.txt`), and American hyphenation patterns, Copyright (C) 1990, 2004, 2005 Gerard D.C. Kuiken (free to copy with this notice).
