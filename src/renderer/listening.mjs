// Turns the microphone on and off, and hands each stretch of speech on as text.

import { microphones, openMicrophone } from './microphone.mjs';

const { speech } = window.desktop;

export class Listener {
  state = 'off'; // off, starting, on
  #microphone = null;
  #turn = 0; // one more for each start, so that a microphone that opens late is let go

  /** @param events {onState(state), onLevel(0 to 1), onSpeaking(yes), onHeard({id, text, teacher}), onCaption(the teacher's words so far), onLearning(part), onLearned(voice), onCorrected({id, voice, usual, ease}), onProgress({step, part}), onFetched(), onProblem(text)} */
  constructor(events) {
    this.events = events;
    speech.onMessage((message) => this.#receive(message));
  }

  #set(state) { this.state = state; this.events.onState(state); }

  start(deviceId) {
    if (this.state !== 'off') return;
    this.deviceId = deviceId;
    this.#turn++;
    this.#set('starting');
    speech.start();
  }

  async #open() {
    const turn = this.#turn;
    try {
      const microphone = await openMicrophone(this.deviceId, (samples) => {
        speech.audio(samples);
        let sum = 0;
        for (const sample of samples) sum += sample * sample;
        // A quiet microphone still moves the meter: -65 dB is empty and -20 dB is full.
        this.events.onLevel(Math.min(1, Math.max(0, (10 * Math.log10(sum / samples.length + 1e-9) + 65) / 45)));
      });
      if (this.state !== 'starting' || turn !== this.#turn || this.#microphone) return microphone.close();
      this.#microphone = microphone;
      microphone.lost(() => { this.stop(); this.events.onProblem('The microphone was disconnected, so I stopped listening.'); });
      this.#set('on');
    } catch (error) {
      if (turn !== this.#turn) return;
      this.stop();
      const blocked = error.name === 'NotAllowedError' && await speech.microphone().catch(() => 'unknown');
      this.events.onProblem({
        NotAllowedError: blocked === 'granted' ? "The microphone didn't start, although Windows allows it. Close Class Assistant and open it again." : 'Windows is blocking the microphone. Turn it on in Settings > Privacy > Microphone, including for desktop apps.',
        NotFoundError: "I couldn't find a microphone. Plug one in and try again.",
        OverconstrainedError: 'That microphone is no longer connected. Choose another one.',
        NotReadableError: 'Another program is using the microphone. Close it there and try again.',
      }[error.name] ?? `The microphone didn't start: ${error.message}`);
    }
  }

  stop() {
    this.#microphone?.close();
    this.#microphone = null;
    if (this.state !== 'off') { speech.stop(); this.#set('off'); }
  }

  #receive(message) {
    const { events } = this;
    if (message.type === 'ready' && this.state === 'starting') this.#open();
    else if (message.type === 'speaking') events.onSpeaking(message.value);
    else if (message.type === 'heard') events.onHeard(message);
    else if (message.type === 'caption') events.onCaption(message.text, message.sure);
    else if (message.type === 'learning') events.onLearning(message.part);
    else if (message.type === 'learned') events.onLearned(message.voice);
    else if (message.type === 'corrected') events.onCorrected(message.teacher);
    else if (message.type === 'progress') events.onProgress(message);
    else if (message.type === 'fetched') events.onFetched();
    else if (message.type === 'failed') {
      const wasOn = this.state !== 'off';
      this.stop();
      if (message.during === 'fetch') events.onFetchFailed(message.message);
      else if (wasOn) events.onProblem(`Listening stopped: ${message.message}`);
    }
  }

  static microphones = microphones;
}
