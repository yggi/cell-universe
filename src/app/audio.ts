// Audition: a WAV file's bytes played through Web Audio, one at a time, through one output a cell-ui tap reads, so a
// view can show what plays (yggi/cell-universe#15). Everything the app plays goes out through this context and its
// output, a score's browser voices too, so there is one place that chooses where sound goes.
import { analyserTap, type Tap } from '@yggi/cell-ui/web';
import { clockOffset, type ClockOffset } from '@yggi/webmidi/core';
import { output as chosen } from './output.svelte';
import { playback, type Now } from './playback.svelte';

let context: AudioContext | null = null;
let out: { node: GainNode; tap: Tap } | null = null;
/** The sound playing: its buffer, the source playing it now (a seek starts another), and where its time began. */
interface Voice {
  /** What it plays: its head alone until the whole takes over (`playHead`). */
  buffer: AudioBuffer;
  source: AudioBufferSourceNode;
  /** The context's time its buffer's first sample was (would have been) sent out at. */
  at: number;
  /** Where its playhead is held until the output's lag has passed (s into it): where it started or was moved to. */
  held: number;
  /** Where its first sample lies in the recording it was rendered from, s. */
  readonly from: number;
  /** A lap's length, s: the buffer's, or where a loop comes round; the whole one's, as expected, while its head plays. */
  duration: number;
  /** Whether its head plays while the whole is still made: its source ending then is not its end. */
  waiting?: boolean;
  /** Whether it comes round at its end (its head never does: the whole takes the loop over). */
  loop: boolean;
  /** Settles its `ended`, once, when it ends or is stopped (never when a seek replaces its source). */
  readonly done: () => void;
}
let voice: Voice | null = null;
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
  /** Whether it loops from the start: its own, never the last sound's (the transport's loop turns it while it plays). */
  readonly loop?: boolean;
  /** Where in the WAV it starts, s: a tap on a playing recording's picture moves it there. */
  readonly offset?: number;
  /** A bar's length (s), where it is a score's: what a transposition at the next bar waits for. */
  readonly bar?: number;
};

/**
 * The time the output is heard at, by the context's clock: what the context renders now reaches the ears after its
 * base and output latencies (tens of ms, a Bluetooth headset's hundreds), so a playhead drawn by `currentTime` alone runs
 * ahead of the sound and a short sound's is gone before it is heard.
 */
function heard(c: AudioContext): number {
  const lag = (c.baseLatency || 0) + ((c as AudioContext & { outputLatency?: number }).outputLatency || 0);
  return c.currentTime - Math.min(0.5, Math.max(0, lag));
}

/** A source for a voice's buffer from `offset` s, its loop as asked. */
function sourceOf(c: AudioContext, node: AudioNode, buffer: AudioBuffer, duration: number, loop: boolean, offset: number): AudioBufferSourceNode {
  const source = c.createBufferSource();
  source.buffer = buffer;
  source.loop = loop;
  if (duration < buffer.duration) source.loopEnd = duration;
  source.connect(node);
  source.start(0, Math.max(0, Math.min(offset, buffer.duration)));
  return source;
}

/**
 * Play a WAV file's bytes, stopping whatever played (the app's one playback, decision 067); `from` is where its first
 * sample lies in the recording it was rendered from (s), so `playhead` reads in that recording's time. It loops as
 * `said` says. Undefined when a later call came first.
 */
export async function play(wav: Uint8Array, from = 0, said: Said = {}): Promise<Playing | undefined> {
  const call = ++latest;
  const { context } = output();
  stop();
  await context.resume();
  const buffer = await context.decodeAudioData(wav.slice().buffer as ArrayBuffer);
  if (call !== latest) return undefined;
  return started(buffer, from, said, call);
}

/** A WAV file's bytes decoded for `playBuffer`, ahead of the tap that plays them. */
export function bufferOf(wav: Uint8Array): Promise<AudioBuffer> {
  return output().context.decodeAudioData(wav.slice().buffer as ArrayBuffer);
}

/**
 * A sound decoded ahead (`bufferOf`) played at once, as `play` plays its bytes: nothing awaited between the tap and its
 * start, so what was made ready sounds and shows its playhead in the same frame.
 */
export function playBuffer(buffer: AudioBuffer, from = 0, said: Said = {}): Playing {
  const call = ++latest;
  const { context } = output();
  void context.resume();
  return started(buffer, from, said, call);
}

/**
 * A sound's head played at once while its whole is made (decision 121): the whole, when it comes, starts where the head
 * ends, on the context's clock, sample for sample the same sound, so the take-over is not heard; when it comes late the
 * head's end waits for it, and when it does not come the head is all that plays. `seconds` is how long the whole is
 * expected to be, for the playhead until it comes.
 */
export function playHead(head: AudioBuffer, whole: Promise<AudioBuffer | undefined>, seconds: number, from = 0, said: Said = {}): Playing {
  const call = ++latest;
  const { context } = output();
  void context.resume();
  const playing = started(head, from, { ...said, lap: undefined, loop: false }, call, Math.max(seconds, head.duration), !!said.loop);
  const v = voice!;
  v.waiting = true;
  void whole.then((full) => {
    if (voice !== v || !v.waiting) return;
    v.waiting = false;
    const was = v.source;
    if (!full) {
      v.duration = head.duration;
      if (context.currentTime >= v.at + head.duration) stop();
      return;
    }
    const lap = said.lap && said.lap > 0 && said.lap < full.duration ? said.lap : full.duration;
    // where the head ends, on the context's clock, or now when it has (the playhead held back to meet it)
    let when = v.at + head.duration;
    if (when < context.currentTime + 0.005) {
      when = context.currentTime + 0.005;
      v.at = when - head.duration;
    }
    const s = context.createBufferSource();
    s.buffer = full;
    s.loop = v.loop;
    if (lap < full.duration) s.loopEnd = lap;
    s.connect(outputOf(context).node);
    s.start(when, Math.min(head.duration, full.duration));
    was.onended = null;
    was.stop(when);
    v.buffer = full;
    v.duration = lap;
    v.source = s;
    watch(v);
  });
  return playing;
}

function started(buffer: AudioBuffer, from: number, said: Said, call: number, expected?: number, loop = !!said.loop): Playing {
  const { context, node } = output();
  stop();
  const lap = expected ?? (said.lap && said.lap > 0 && said.lap < buffer.duration ? said.lap : buffer.duration);
  const offset = Math.max(0, Math.min(said.offset ?? 0, lap));
  let done = () => {};
  const ended = new Promise<void>((resolve) => (done = resolve));
  const source = sourceOf(context, node, buffer, Math.min(lap, buffer.duration), !!said.loop, offset);
  const v: Voice = { buffer, source, at: context.currentTime - offset, held: offset, from, duration: lap, done, loop };
  watch(v);
  voice = v;
  const ctx = context;
  playback.begin(
    { key: said.key ?? `wav:${call}`, title: said.title ?? 'A recording', kind: said.kind ?? 'recording', seconds: lap, from, ...pick(said) },
    {
      seconds: lap,
      ended,
      at: () => heard(ctx) - v.at,
      stop: () => {
        if (voice === v) stop();
        else (v.source.stop(), v.done());
      },
      loop: (on) => {
        v.loop = on;
        if (!v.waiting) v.source.loop = on;
      },
    },
    loop,
  );
  return { ended };
}

/** A voice's `ended` settled when its source ends by itself, unless a seek put another in its place. */
function watch(v: Voice): void {
  const s = v.source;
  s.onended = () => {
    if (v.source !== s || v.waiting) return;
    if (voice === v) voice = null;
    v.done();
  };
}

/**
 * What plays moved to `at`, in the recording's seconds (as `playhead` reads): whether it could be, so a tap outside
 * what plays can start something else instead.
 */
export function seek(at: number): boolean {
  const v = voice;
  if (!v || !context || !Number.isFinite(at)) return false;
  const offset = at - v.from;
  if (offset < 0 || offset >= v.duration || (v.waiting && offset >= v.buffer.duration)) return false;
  const { node } = outputOf(context);
  const was = v.source;
  v.source = sourceOf(context, node, v.buffer, Math.min(v.duration, v.buffer.duration), v.waiting ? false : was.loop, offset);
  watch(v);
  was.onended = null;
  was.stop();
  v.at = context.currentTime - offset;
  v.held = offset;
  return true;
}

const pick = (s: Said) => ({ ...(s.through ? { through: s.through } : {}), ...(s.page ? { page: s.page } : {}) });

/**
 * Where playback is heard, in the recording's seconds (a loop's lap folded back), or undefined when nothing plays: held
 * at its start until the output's lag has passed, so even a short sound's playhead is seen the whole time it sounds.
 */
export function playhead(): number | undefined {
  const v = voice;
  if (!v || !context) return undefined;
  const t = Math.max(0, heard(context) - v.at);
  if (t < v.held) return v.from + v.held;
  v.held = 0;
  if (v.source.loop) return v.from + (t % v.duration);
  if (v.waiting) return v.from + Math.min(t, v.buffer.duration);
  return t <= v.duration ? v.from + t : undefined;
}

/** The app's one audio context and the output everything it plays connects to, made on first use. */
export function output(): { readonly context: AudioContext; readonly node: AudioNode } {
  if (!context) {
    context = new AudioContext();
    void chosen.attach(context); // to the output chosen in this browser (#46)
  }
  return { context, node: outputOf(context).node };
}

let speakers = true;
/**
 * The output heard straight, or not (decision 184): while a setup's main chain runs, the output is played into it and its
 * last processor is what reaches the speakers, so the output itself is taken off them.
 */
export function straight(on: boolean): void {
  if (on === speakers) return;
  speakers = on;
  if (!context || !out) return;
  if (on) out.node.connect(context.destination);
  else out.node.disconnect(context.destination);
}

function outputOf(c: AudioContext): { node: GainNode; tap: Tap } {
  if (out) return out;
  const node = c.createGain();
  if (speakers) node.connect(c.destination);
  return (out = { node, tap: analyserTap(node, 1) });
}

let heardClock: ClockOffset | null = null;
/**
 * The output's clock against the page's (webmidi's `clockOffset`, #156): when what the context plays at a time is heard,
 * as a `performance.now()` timestamp, so a device's MIDI goes out to sound with it. Read again each time it is asked.
 */
export function heardAt(seconds: number): number {
  const c = output().context;
  heardClock ??= clockOffset({
    get currentTime() {
      return c.currentTime;
    },
    get latency() {
      return (c.baseLatency || 0) + ((c as AudioContext & { outputLatency?: number }).outputLatency || 0);
    },
    outputTimestamp: () => (typeof c.getOutputTimestamp === 'function' ? c.getOutputTimestamp() : undefined),
  });
  heardClock.update();
  // (until the estimate is trusted: the moment it is scheduled, read off both clocks at once)
  return heardClock.heardOffset() !== null ? heardClock.toDeviceMs(seconds) : performance.now() + (seconds - c.currentTime) * 1000;
}

/** The context's second at which what it plays is heard at a time of the page's: `heardAt` the other way. */
export function contextAt(ms: number): number {
  const now = output().context.currentTime;
  return now + (ms - heardAt(now)) / 1000;
}

/** A tap on what plays, for a live view; made with the audio context, so none until something has played. */
export function playbackTap(): Tap | undefined {
  return out?.tap;
}

/** The recording playing stopped; its `ended` settles. */
export function stop(): void {
  const was = voice;
  voice = null;
  if (!was) return;
  was.source.onended = null;
  was.source.stop();
  was.done();
}
