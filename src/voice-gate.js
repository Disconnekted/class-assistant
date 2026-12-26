// Silences chatter that is much quieter than the person talking. Without this, a room that is never
// quite silent looks like one endless sentence, and nothing happens until it ends.

const FRAME = 512;          // samples, 32 ms at 16 kHz
const BELOW = 10;           // this many dB under the current talker counts as background
const FALL = 1 * 0.032;   // dB per frame that the level of the talker is forgotten
const BANG = 16;            // frames: a sudden loud sound shorter than this is not somebody talking
const HOLD = 9;             // frames to stay open, so that soft endings and short gaps are kept
const LEAD = 5;             // frames let through from just before the gate opened
const TARGET = -23;         // dB, how loud the person talking is made
const MOST = 34;            // dB, the most that is added, so that an empty room stays quiet
const SILENCE = new Float32Array(FRAME);

class VoiceGate {
  constructor() { this.reset(); }

  reset() {
    this.level = -60; // of the person talking, in dB
    this.open = 0;
    this.gain = 1;
    this.jump = null; // a sudden loud sound: the level before it, and how long it has lasted
    this.held = Array.from({ length: LEAD }, () => ({ frame: SILENCE, pass: false }));
  }

  /** Takes one frame and returns the one from LEAD frames ago, silenced if it was background. */
  pass(frame) {
    let sum = 0;
    for (const sample of frame) sum += sample * sample;
    const loud = 10 * Math.log10(sum / FRAME + 1e-9);
    if (!this.jump && loud > this.level + BELOW) this.jump = { from: this.level, frames: 0 };
    // Rises over a few frames, so that a dropped book does not make the app deaf.
    this.level = Math.max(-60, loud > this.level ? this.level + (loud - this.level) * 0.12 : this.level - FALL);
    if (loud > this.level - BELOW) { this.open = HOLD; if (this.jump) this.jump.frames++; }
    else if (this.open) this.open--;
    // After a bang, a quiet talker must not have to wait until it is forgotten.
    if (this.jump && (!this.open || this.jump.frames >= BANG)) { if (!this.open) this.level = Math.min(this.level, this.jump.from); this.jump = null; }
    this.held.push({ frame, pass: this.open > 0 });
    if (this.open === HOLD) for (const held of this.held) held.pass = true;
    const { frame: oldest, pass } = this.held.shift();
    return pass ? this.louder(oldest) : SILENCE;
  }

  /** The frames that are still held back, as they will be handed on if nobody goes on talking. */
  rest() {
    const { gain } = this;
    const frames = this.held.map(({ frame, pass }) => (pass ? this.louder(frame) : SILENCE));
    this.gain = gain;
    return frames;
  }

  /** Brings a quiet talker up to a usual loudness. Only the copy that the app listens to changes, not the microphone. */
  louder(frame) {
    const wanted = 10 ** (Math.min(MOST, Math.max(0, TARGET - this.level)) / 20);
    let peak = 1e-6;
    for (const sample of frame) peak = Math.max(peak, Math.abs(sample));
    const most = Math.max(1, 0.95 / peak), gain = Math.min(wanted, most), from = Math.min(this.gain, most);
    this.gain = gain;
    if (gain === 1 && from === 1) return frame;
    return frame.map((sample, i) => Math.max(-1, Math.min(1, sample * (from + (gain - from) * i / frame.length))));
  }
}

module.exports = { FRAME, VoiceGate };
