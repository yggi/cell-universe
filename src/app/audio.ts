// Audition: a WAV file's bytes played through Web Audio, one at a time, through one output a cell-ui tap reads, so a
// view can show what plays (yggi/cell-universe#15). Everything the app plays goes out through this context and its
// output, a score's browser voices too, so there is one place that chooses where sound goes.
import { analyserTap, type Tap } from '@yggi/cell-ui/web';
import { output as chosen } from './output.svelte';
import { playback, type Now } from './playback.svelte';

let context: AudioContext | null = null;
let out: { node: GainNode; tap: Tap } | null = null;
let playing: AudioBufferSourceNode | null = null;
let started = { at: 0, from: 0, duration: 0 };
/** The latest call to `play`: one still decoding when a later one starts plays nothing. */
let latest = 0;

/** A sound playing: `ended` settles when it ends, by itself or stopped, or when a later sound takes its place. */
export interface Playing {
  readonly ended: Promise<void>;
}

/** What a sound is, for the transport (decision 067): who started it and what it is; a recording by default. */
export type Said = Partial<Pick<Now, 'key' | 'title' | 'through' | 'page' | 'kind'>> & {
  /** Where a loop comes round (s), when it isn't the recording's end: a score's length, its render's tail left out. */
  readonly lap?: number;
};

/**
 * Play a WAV file's bytes, stopping whatever played (the app's one playback, decision 067); `from` is where its first
 * sample lies in the recording it was rendered from (s), so `playhead` reads in that recording's time. It loops while
 * the transport says so. Undefined when a later call came first.
 */
export async function play(wav: Uint8Array, from = 0, said: Said = {}): Promise<Playing | undefined> {
  const call = ++latest;
  const { context, node } = output();
  stop();
  await context.resume();
  const buffer = await context.decodeAudioData(wav.slice().buffer as ArrayBuffer);
  if (call !== latest) return undefined;
  stop();
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.loop = playback.loop;
  const lap = said.lap && said.lap > 0 && said.lap < buffer.duration ? said.lap : buffer.duration;
  if (lap < buffer.duration) source.loopEnd = lap;
  source.connect(node);
  const ended = new Promise<void>((resolve) => {
    source.onended = () => {
      if (playing === source) playing = null;
      resolve();
    };
  });
  source.start();
  playing = source;
  started = { at: context.currentTime, from, duration: lap };
  const at0 = context.currentTime;
  const ctx = context;
  playback.begin(
    { key: said.key ?? `wav:${call}`, title: said.title ?? 'A recording', kind: said.kind ?? 'recording', seconds: lap, from, ...pick(said) },
    {
      seconds: lap,
      ended,
      at: () => ctx.currentTime - at0,
      stop: () => {
        if (playing === source) stop();
        else source.stop();
      },
      loop: (on) => (source.loop = on),
    },
  );
  return { ended };
}

const pick = (s: Said) => ({ ...(s.through ? { through: s.through } : {}), ...(s.page ? { page: s.page } : {}) });

/** Where playback is, in the recording's seconds (a loop's lap folded back), or undefined when nothing plays. */
export function playhead(): number | undefined {
  if (!playing || !context) return undefined;
  const t = context.currentTime - started.at;
  if (playing.loop) return started.from + (t % started.duration);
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

/** The recording playing stopped; its `ended` settles. */
export function stop(): void {
  const was = playing;
  playing = null;
  was?.stop();
}
