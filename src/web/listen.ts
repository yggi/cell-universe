// Listening for a signal (decision 048): an audio input opened as Record opens one (the browser's processing off), its
// loudest moment measured before a source is played and while it plays; and a short tone played to an output of the
// person's choosing, as a source the computer itself is.

import { AFTER_MS, BEFORE_MS, peakDb } from '../core';

/** A context as Chrome has it (110 and later): sent to an output of its choice. */
type Sinkable = AudioContext & { setSinkId?(id: string): Promise<void> };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The loudest moment at an input, in dBFS, for `BEFORE_MS` before `play` is called and `AFTER_MS` after: what a check
 * compares (`heard`). The input is closed after.
 */
export async function listen(inputId: string, play: () => void | Promise<void>): Promise<{ readonly before: number; readonly after: number }> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { deviceId: { exact: inputId }, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 2 },
  });
  const context = new AudioContext();
  try {
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 2048;
    source.connect(analyser);
    await context.resume();
    const block = new Float32Array(analyser.fftSize);
    // a block is about 43 ms at 48 kHz: read every 20 ms, so no moment is missed
    const loudest = async (ms: number) => {
      let peak = -Infinity;
      for (const end = performance.now() + ms; performance.now() < end; await wait(20)) {
        analyser.getFloatTimeDomainData(block);
        peak = Math.max(peak, peakDb(block));
      }
      return peak;
    };
    const before = await loudest(BEFORE_MS);
    await play();
    const after = await loudest(AFTER_MS);
    return { before, after };
  } finally {
    for (const t of stream.getTracks()) t.stop();
    void context.close();
  }
}

/** A tone of 440 Hz at −18 dBFS for `ms`, played to the output of this id (the system's default for ''). */
export async function tone(outputId: string, ms = 600): Promise<void> {
  const context: Sinkable = new AudioContext();
  try {
    if (outputId && context.setSinkId) await context.setSinkId(outputId);
    await context.resume();
    const osc = context.createOscillator();
    const gain = context.createGain();
    gain.gain.value = 10 ** (-18 / 20);
    osc.frequency.value = 440;
    osc.connect(gain).connect(context.destination);
    osc.start();
    await wait(ms);
    osc.stop();
  } finally {
    void context.close();
  }
}
