// Audition: a WAV file's bytes played through Web Audio, one at a time, through one output a cell-ui tap reads, so a
// view can show what plays (yggi/cell-universe#15).
import { analyserTap, type Tap } from '@yggi/cell-ui/web';

let context: AudioContext | null = null;
let out: { node: GainNode; tap: Tap } | null = null;
let playing: AudioBufferSourceNode | null = null;
let started = { at: 0, from: 0, duration: 0 };

/**
 * Play a WAV file's bytes; `from` is where its first sample lies in the recording it was rendered from (s), so
 * `playhead` reads in that recording's time.
 */
export async function play(wav: Uint8Array, from = 0): Promise<void> {
  context ??= new AudioContext();
  await context.resume();
  const output = outputOf(context);
  playing?.stop();
  const buffer = await context.decodeAudioData(wav.slice().buffer as ArrayBuffer);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(output.node);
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
