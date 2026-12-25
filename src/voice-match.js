// Tells whether speech is in the teacher's voice. A voice is a list of numbers that sum up how someone
// sounds; two stretches of speech from one person give similar lists.

const RATE = 16000;
const WINDOW = 2 * RATE, HOP = RATE;

const unit = (v) => { const length = Math.hypot(...v) || 1; return Array.from(v, (x) => x / length); };
const alike = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const add = (a, b, weight = 1) => a.map((x, i) => x + b[i] * weight);

/** How alike is alike enough. Short speech says less about a voice, so it is judged less strictly. */
function needed(seconds) {
  return 0.32 + 0.1 * Math.max(0, Math.min(1, (seconds - 1) / 1.5));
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
 * Finds the teacher in a stretch of speech. Someone else may talk just before or after without a pause,
 * so long stretches are checked piece by piece and only the teacher's parts are kept.
 * @returns {{teacher: boolean, parts: Float32Array[]}}
 */
function findTeacher(samples, teacher, embed) {
  /** Whether the voice matches, or null when there is too little of it to tell. */
  const matches = (piece, extra = 0) => {
    const speech = voiced(piece);
    if (speech.length < RATE * 0.5) return null;
    return alike(embed(speech), teacher) >= needed(speech.length / RATE) + extra;
  };
  const whole = matches(samples) ?? false;
  if (samples.length < WINDOW + 2 * HOP) return { teacher: whole, parts: [samples] };
  const isTeacher = [];
  for (let at = 0; at + WINDOW <= samples.length; at += HOP) {
    isTeacher.push(matches(samples.slice(at, at + WINDOW), -0.03) ?? isTeacher.at(-1) ?? false);
  }
  // One odd piece between two of the teacher's is a cough or a pause, not another person.
  const smooth = isTeacher.map((yes, i) => yes || Boolean(isTeacher[i - 1] && isTeacher[i + 1]));
  if (smooth.every(Boolean)) return { teacher: true, parts: [samples] };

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
    if (matches(part, 0.08)) parts.push(part);
    first = end;
  }
  return parts.length ? { teacher: true, parts } : { teacher: false, parts: [samples] };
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

module.exports = { RATE, unit, alike, add, needed, voiced, findTeacher, VoiceLearner };
