// Reading aloud with the teacher's own voice: the download, the seconds of the voice that are kept, and the sound of a sentence.
// Without them, the reader uses a voice of Windows.

const ENOUGH = 8; // seconds, as in ../own-voice.js
const REST = 300000; // the voice gives its memory back after five minutes without reading

/** @param {{$: Function, desktop: object, say: Function, knowsTeacher(): boolean}} app */
export function createOwnVoice({ $, desktop, say, knowsTeacher }) {
  const { ownVoice } = desktop;
  let status = { ready: false, seconds: 0, megabytes: 98 }, fetching = false, warm = false, resting = null, count = 0;
  let wanted = localStorage.getItem('own-voice'); // 'yes', 'no', 'later', or null: not asked yet
  const sounds = new Map(); // {text: {id, bytes: Promise, done}}

  const isOn = () => wanted === 'yes' && status.ready && status.seconds >= ENOUGH;
  function drop() { for (const { done } of sounds.values()) done(null); sounds.clear(); }

  function draw() {
    const missing = wanted === 'yes' && !status.ready;
    $('voice-offer').hidden = !(wanted === null || fetching || missing);
    $('voice-get').disabled = fetching;
    if (!fetching) $('voice-offer-text').textContent = `Reading aloud in your own voice: a free voice (${status.megabytes} MB). It downloads once. While you teach, the app keeps up to 18 seconds of your voice, only on this computer. You can delete them at any time under “What I heard”.`;
    $('own-voice').checked = wanted === 'yes';
    $('voice-forget').hidden = !status.seconds;
    $('voice-try').hidden = !isOn();
    $('voice-state').textContent = wanted !== 'yes' ? '' : fetching ? 'The voice is being downloaded.' : missing ? 'The voice is not downloaded yet.' : isOn() ? `Your voice is ready (${Math.round(status.seconds)} seconds kept).` : knowsTeacher() ? 'Just teach with listening on. About 10 seconds of clear speech are needed.' : 'First let the app learn your voice, with “Act on” above.';
  }
  async function refresh() { status = await ownVoice.status(); draw(); }
  function want(choice) {
    wanted = choice;
    localStorage.setItem('own-voice', choice);
    ownVoice.keep(choice === 'yes');
    if (choice === 'yes' && !status.ready && !fetching) { fetching = true; $('voice-offer-text').textContent = 'Starting the download. You can go on using the app.'; ownVoice.fetch(); }
    draw();
  }
  const rest = () => { clearTimeout(resting); resting = null; if (!fetching) { warm = false; drop(); ownVoice.rest(); } };

  ownVoice.onMessage((message) => {
    if (message.type === 'progress') $('voice-offer-text').textContent = `${message.step === 'unpack' ? 'Unpacking' : 'Downloading'} the voice… ${Math.round(message.part * 100)}%. You can go on using the app.`;
    else if (message.type === 'fetched') { fetching = false; refresh().then(() => { say(isOn() ? 'I can read aloud in your voice now.' : 'The voice is downloaded. I learn how you sound while you teach.'); }); }
    else if (message.type === 'sample') { const had = isOn(); drop(); refresh().then(() => { if (!had && isOn()) say('I know your voice well enough to read aloud with it.'); }); }
    else if (message.type === 'sound') [...sounds.values()].find(({ id }) => id === message.id)?.done(message.bytes);
    else if (message.type === 'failed' && message.during === 'say') { for (const [text, one] of sounds) if (one.id === message.id) { one.done(null); sounds.delete(text); } }
    else if (message.type === 'failed' || message.type === 'stopped') {
      drop(); warm = false;
      if (fetching) { fetching = false; draw(); $('voice-offer').hidden = false; $('voice-offer-text').textContent = `That didn't work. ${message.message ?? 'The download stopped. Press Download to carry on.'}`; }
    }
  });
  $('voice-get').onclick = () => want('yes');
  $('voice-later').onclick = () => { if (wanted === null) want('later'); else $('voice-offer').hidden = true; };
  $('own-voice').onchange = () => want($('own-voice').checked ? 'yes' : 'no');
  $('voice-forget').onclick = async () => {
    want('no');
    rest();
    try { await ownVoice.forget(); say('Deleted the recording of your voice.'); } catch { say("I couldn't delete the recording. Close the app, open it again and try once more."); }
    await refresh();
  };

  function ask(text) {
    if (!sounds.has(text)) {
      const one = { id: ++count };
      one.bytes = new Promise((resolve) => { one.done = (bytes) => { one.over = true; resolve(bytes); }; });
      sounds.set(text, one);
      while (sounds.size > 4) sounds.delete(sounds.keys().next().value);
      ownVoice.say({ id: one.id, text });
    }
    return sounds.get(text).bytes;
  }

  return {
    get isOn() { return isOn(); },
    /** Works out the sentence that comes next, so that there is no wait before it. */
    prepare(text) { if (isOn()) ask(text); },
    /** @returns {Promise<Uint8Array | null>} the sentence as a sound file, or null if it can't be said */
    sound(text) {
      clearTimeout(resting);
      resting = setTimeout(rest, REST);
      const first = !warm; // the voice has to be loaded first
      return Promise.race([ask(text).then((bytes) => { warm ||= Boolean(bytes); return bytes; }), new Promise((resolve) => { setTimeout(resolve, first ? 20000 : 12000, null); })]);
    },
    /** Nobody waits for what was asked for, but for the sentence `keep`. Finished sentences stay. */
    hush(keep) {
      const open = [...sounds].filter(([, { over }]) => !over);
      if (!open.length || open.some(([text]) => text === keep)) return;
      for (const [text, one] of open) { one.done(null); sounds.delete(text); }
      ownVoice.hush();
    },
    /** Another voice is listened to, or `forgotten` was deleted: its recording goes too. */
    async teacherChanged(forgotten) { if (forgotten) await ownVoice.forget(forgotten); drop(); await refresh(); },
    refresh,
    /** The speech process has started, and has to be told what to keep. */
    listening() { ownVoice.keep(wanted === 'yes'); },
    onTry(play) { $('voice-try').onclick = play; },
  };
}
