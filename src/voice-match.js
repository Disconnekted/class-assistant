// Tells whether speech is in the teacher's voice. A voice is a list of numbers that sum up how someone
// sounds; two stretches of speech from one person give similar lists.

const RATE = 16000;
const WINDOW = 2 * RATE, HOP = RATE;

const unit = (v) => { const length = Math.hypot(...v) || 1; return Array.from(v, (x) => x / length); };
const alike = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const add = (a, b, weight = 1) => a.map((x, i) => x + b[i] * weight);

// How alike is alike enough. Measured with 33 recorded voices: from across a room, two seconds of the right voice score
// 0.24 to 0.6, and other voices rarely more than 0.3. Turning the teacher away is worse than an odd word from someone else.
const SURE = 0.27;
/** Below this it is someone else. In between, only a clear instruction is taken for the teacher's. */
function lowest(seconds) { return 0.1 + 0.08 * Math.max(0, Math.min(1, (seconds - 1) / 1.5)); }

/** The voice to compare with: how it was learned, and how it has sounded in lessons since. @param {{voice, usual?, ease?}} teacher */
const profileOf = ({ voice, usual }) => (usual ? unit(add(voice, usual, 0.8)) : voice);

/** Goes on learning from something the teacher surely said, or (`told`) from a line the teacher says was theirs. */
function learnMore(teacher, voice, told = false) {
  // `voice` is null for a line too short to learn from. Without being told, only what is like the voice first learned counts,
  // so that it can't turn into somebody else's bit by bit.
  if (!told && alike(voice, teacher.voice) < 0.32) return teacher;
  const usual = voice ? unit(add(teacher.usual ?? teacher.voice, voice, told ? 0.4 : 0.08)) : teacher.usual;
  return { ...teacher, usual, ease: Math.min(0.06, (teacher.ease ?? 0) + (told ? 0.02 : 0)) };
}

/** Leaves out the parts that the voice gate silenced: silence makes any two voices look alike. */
function voiced(samples) {
  const kept = new Float32Array(samples.length);
  let size = 0;
  for (let at = 0; at < samples.length; at += 128) {
    const piece = samples.subarray(at, at + 128);
    if (piece.some((x) => x !== 0)) { kept.set(piece, size); size += piece.length; }
  }
  return kept.slice(0, size);
}

/**
 * Finds the teacher in a stretch of speech. Someone else may talk just before or after without a pause, so long stretches
 * are checked piece by piece, and what is clearly someone else's is left out.
 * @returns {{teacher: true | 'maybe' | false, parts: Float32Array[], score: number | null}}
 */
function findTeacher(samples, teacher, embed) {
  const profile = profileOf(teacher), ease = teacher.ease ?? 0;
  /** How alike the voices are, or null when there is too little to tell. */
  const score = (piece) => {
    const speech = voiced(piece);
    return speech.length < RATE * 0.5 ? null : alike(embed(speech), profile);
  };
  const seconds = voiced(samples).length / RATE;
  const judge = (much, length) => (much === null ? 'maybe' : much >= SURE - ease ? true : much >= lowest(length) - ease ? 'maybe' : false);
  const whole = score(samples), sure = judge(whole, seconds);
  if (samples.length < WINDOW + 2 * HOP) return { teacher: sure, parts: [samples], score: whole };
  const isTeacher = [];
  for (let at = 0; at + WINDOW <= samples.length; at += HOP) {
    const much = score(samples.slice(at, at + WINDOW));
    isTeacher.push(much === null ? isTeacher.at(-1) ?? false : much >= SURE - 0.07 - ease);
  }
  // One odd piece between two of the teacher's is a cough or a pause, not another person.
  const smooth = isTeacher.map((yes, i) => yes || Boolean(isTeacher[i - 1] && isTeacher[i + 1]));
  if (smooth.every(Boolean)) return { teacher: sure || 'maybe', parts: [samples], score: whole };

  const parts = [];
  for (let first = 0; first < smooth.length; first++) {
    if (!smooth[first]) continue;
    let end = first;
    while (smooth[end]) end++;
    // Where the voice changes is somewhere inside the first piece that did not match.
    const start = first === 0 ? 0 : first * HOP + HOP * 0.2;
    const stop = end === smooth.length ? samples.length : (end - 1) * HOP + WINDOW - HOP * 0.2;
    const part = samples.slice(start, stop);
    // With this many pieces, one can sound like the teacher by chance, so the part has to be a clear match.
    if ((score(part) ?? 0) >= SURE + 0.06 - ease) parts.push(part);
    first = end;
  }
  if (parts.length) return { teacher: true, parts, score: whole };
  return { teacher: sure && 'maybe', parts: [samples], score: whole };
}

/** Learns a voice from several stretches of speech, leaving out the ones that sound like someone else. */
class VoiceLearner {
  parts = []; // {voice, seconds}
  constructor(secondsNeeded = 20) { this.secondsNeeded = secondsNeeded; }

  hear(samples, embed) {
    const speech = voiced(samples);
    for (let at = 0; at < speech.length; at += 4 * RATE) {
      const piece = speech.slice(at, at + 4 * RATE);
      if (piece.length >= RATE) this.parts.push({ voice: embed(piece), seconds: piece.length / RATE });
    }
  }

  /** The parts that sound like the person who talked most. */
  mainVoice() {
    let best = [];
    const total = (parts) => parts.reduce((sum, p) => sum + p.seconds, 0);
    for (const { voice } of this.parts) {
      const same = this.parts.filter((p) => alike(p.voice, voice) >= 0.45);
      if (total(same) > total(best)) best = same;
    }
    return { parts: best, seconds: total(best) };
  }

  progress() { return Math.min(1, this.mainVoice().seconds / this.secondsNeeded); }

  result() {
    const { parts } = this.mainVoice();
    return unit(parts.reduce((sum, p) => add(sum, p.voice, p.seconds), new Array(parts[0].voice.length).fill(0)));
  }
}

module.exports = { RATE, unit, alike, add, lowest, voiced, profileOf, learnMore, findTeacher, VoiceLearner };
