// Works out the words while the talker pauses. A stretch of speech is only over after half a second of silence, and by then
// the words are ready. If the talker goes on, what was worked out is thrown away.

const { FRAME } = require('./voice-gate');

const RATE = 16000;
const BEFORE = 2 * FRAME + 0.25 * RATE; // the speech detector starts a stretch this long before it is sure of it
const KEPT = 24; // frames kept from before a stretch
const PAUSE = 3; // frames of quiet, after the voice gate has closed. Many pauses inside a sentence are shorter, and cost nothing then.
const TRIES = 2; // for one stretch, so that a slow talker doesn't keep the computer busy

// Whole instructions that nothing else belongs to: these don't wait for the rest of the silence.
// Not "undo", "go back" or "zoom in": "... the last two", "... to page five" may follow after a breath.
const COMPLETE = /^\W*(?:(?:okay|ok|now|and|so|please)[\s,]+)?(?:undo\s+(?:that|it)|redo|(?:go\s+to\s+)?(?:the\s+)?next\s+page|(?:go\s+to\s+)?(?:the\s+)?previous\s+page|scroll\s+(?:up|down)|show\s+(?:me\s+)?the\s+answer|(?:the\s+)?next\s+(?:question|word)|show\s+the\s+next\s+one|pick\s+a\s+student|show\s+the\s+whole\s+page|close\s+the\s+(?:board|question|quiz|card))(?:[\s,]+please)?\W*$/i;
const isComplete = (text) => COMPLETE.test(text);

class ListenAhead {
  /** @param {(samples: Float32Array) => object} work makes something of a stretch of speech */
  constructor(work) { this.work = work; this.reset(); }

  /** Starts counting again, together with the speech detector. */
  reset() { this.count = 0; this.frames = []; this.start = null; this.next(); }
  next() { this.ready = null; this.tries = 0; this.quiet = 0; }

  /**
   * Takes each frame that the detector got. `speaking`: the detector hears speech. `quiet`: the talker has just paused.
   * `rest` gives the frames that the detector didn't get yet: the soft end of the last word is in them.
   * @returns {object | null} What was made of the words so far, once for each pause.
   */
  hear(frame, speaking, quiet, rest = () => []) {
    this.count += FRAME;
    this.frames.push(frame);
    if (!speaking) { if (this.start !== null) { this.start = null; this.next(); } if (this.frames.length > KEPT) this.frames.shift(); return null; }
    this.start ??= Math.max(0, this.count - BEFORE);
    if (!quiet) { this.quiet = 0; this.ready = null; return null; }
    if (++this.quiet !== PAUSE || this.tries >= TRIES) return null;
    this.tries += 1;
    const frames = [...this.frames, ...rest()];
    const from = this.count - this.frames.length * FRAME, all = new Float32Array(frames.length * FRAME);
    frames.forEach((one, i) => all.set(one, i * FRAME));
    const samples = all.slice(Math.max(0, this.start - from));
    return (this.ready = { start: this.start, samples, result: this.work(samples) });
  }

  /** The stretch of speech that is not over yet, or null. */
  soFar() {
    if (this.start === null) return null;
    const from = this.count - this.frames.length * FRAME, all = new Float32Array(this.frames.length * FRAME);
    this.frames.forEach((one, i) => all.set(one, i * FRAME));
    return all.subarray(Math.max(0, this.start - from));
  }

  /** What was made of a finished stretch of speech, if it is the one that was worked out. */
  take(start) {
    const { ready } = this;
    this.next();
    return ready && Math.abs(ready.start - start) <= FRAME ? ready : null;
  }
}

module.exports = { ListenAhead, isComplete };
