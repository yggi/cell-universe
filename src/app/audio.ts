// Audition: a WAV file's bytes played through Web Audio, one at a time, through one output a cell-ui tap reads, so a
// view can show what plays (yggi/cell-universe#15). Everything the app plays goes out through this context and its
// output, a score's browser voices too, so there is one place that chooses where sound goes.
import { analyserTap, type Tap } from '@yggi/cell-ui/web';
import { output as chosen } from './output.svelte';

let context: AudioContext | null = null;
let out: { node: GainNode; tap: Tap } | null = null;
let playing: AudioBufferSourceNode | null = null;
let started = { at: 0, from: 0, duration: 0 };

/**
 * Play a WAV file's bytes; `from` is where its first sample lies in the recording it was rendered from (s), so
 * `playhead` reads in that recording's time.
 */
export async function play(wav: Uint8Array, from = 0): Promise<void> {
  const { context, node } = output();
  await context.resume();
  playing?.stop();
  const buffer = await context.decodeAudioData(wav.slice().buffer as ArrayBuffer);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(node);
  source.start();
  playing = source;
  started = { at: context.currentTime, from, duration: buffer.duration };
  source.onended = () => {
    if (playing === source) playing = null;
  };
}

/** Where playback is, in the recording's seconds, or undefined when nothing plays. */
export function playhead(): number | undefined {
  if (!playing || !context) return undefined;
  const t = context.currentTime - started.at;
  return t <= started.duration ? started.from + t : undefined;
}

/** The app's one audio context and the output everything it plays connects to, made on first use. */
export function output(): { readonly context: AudioContext; readonly node: AudioNode } {
  if (!context) {
    context = new AudioContext();
    void chosen.attach(context); // to the output chosen in this browser (#46)
  }
  return { context, node: outputOf(context).node };
}

function outputOf(c: AudioContext): { node: GainNode; tap: Tap } {
  if (out) return out;
  const node = c.createGain();
  node.connect(c.destination);
  return (out = { node, tap: analyserTap(node, 1) });
}

/** A tap on what plays, for a live view; made with the audio context, so none until something has played. */
export function playbackTap(): Tap | undefined {
  return out?.tap;
}

export function stop(): void {
  playing?.stop();
  playing = null;
}

export function download(bytes: Uint8Array, name: string, type: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
