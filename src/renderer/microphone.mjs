// Takes sound from the microphone as 16 kHz samples and hands it on in tenths of a second.

export async function openMicrophone(deviceId, onSamples) {
  const stream = await navigator.mediaDevices.getUserMedia({
    // The usual clean-up is made for a headset. It can remove a voice from across a room, so it stays off.
    // Automatic volume moves the level of the microphone in Windows itself, for every other app too. voice-gate.js does it instead.
    audio: { deviceId: deviceId ? { exact: deviceId } : undefined, channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
  });
  const context = new AudioContext({ sampleRate: 16000 });
  try {
    await context.audioWorklet.addModule('microphone-worklet.js');
    const source = context.createMediaStreamSource(stream);
    const collector = new AudioWorkletNode(context, 'collector', { numberOfOutputs: 0 });
    collector.port.onmessage = ({ data }) => onSamples(data);
    source.connect(collector);
    await context.resume();
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    context.close();
    throw error;
  }
  return {
    lost: (callback) => { stream.getAudioTracks()[0].onended = callback; },
    close() { stream.getTracks().forEach((track) => track.stop()); context.close(); },
  };
}

export async function microphones() {
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications').map(({ deviceId, label }) => ({ deviceId, label }));
}
