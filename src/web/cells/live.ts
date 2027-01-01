// A piece played live on cells' host shell (#156, cells' decision 124): a worker of this app's that renders it, a worklet
// that plays its blocks from a ring on the app's own context, so a knob turned is heard a ring's depth later with nothing
// rendered again. One shell a play: its piece is its first load, so the piece's start is the shell's, and where that
// start was heard, by the context's clock, is read off the worklet's own report (`stats().clock`).
import { voiceTap } from '@yggi/cells';
import { createLivePlayer, type LivePlayer, type ShellHeardOnset, type ShellTapFrame } from '@yggi/cells/web';
import type { ToLiveWorker } from './live-messages';

/** A move as the shell made it: whether it took (not where its piece was closed before it was heard), the player's frame it is heard from, and how long after it was asked. */
export interface LiveMoved {
  readonly ok: boolean;
  readonly frame: number;
  /** Seconds from the ask to the frame it holds from playing out of the worklet: what a turn waits to be heard. */
  readonly wait: number;
}

export interface LivePiece {
  /** The context's time the piece's first frame plays at: where the rest of a performance is laid against it. */
  readonly start: number;
  /** The context's frame the piece's first frame plays at: a recording of the output starts there. */
  readonly startFrame: number;
  readonly rate: number;
  /** Seconds a turn or a load waits to be heard: the ring's depth. */
  readonly latency: number;
  /** Why it plays on the page's thread, not a worklet; null on the worklet. */
  readonly fallback: string | null;
  /** A knob of the piece, by the cell that holds it, from now: not ok where the shell can't move it live. */
  knob(cell: string, value: number): Promise<LiveMoved>;
  /** The piece written anew, swapped in on its beat (a knob a load moves, cells' decision 123): its frame the one it is heard from. */
  load(text: string): Promise<LiveMoved>;
  /** A played `free()` of the piece, by its place among them, held at `value` from now (cells' decision 127): no compile. */
  set(free: number, value: number): Promise<LiveMoved>;
  /** The pages its `from` lines may name and the recordings its voices play, given anew before a load that takes another instrument. */
  give(pages: readonly { readonly name: string; readonly text: string }[], sounds: Readonly<Record<string, Uint8Array>>): void;
  /** A key pressed into a voice of the piece (cells' decision 129), from now, or from the context's second `at`: its key from C4, its velocity 0 to 1. */
  press(voice: string, key: number | undefined, velocity: number, at?: number): Promise<LiveMoved>;
  /** A key let go, from now, or from `at`. */
  release(voice: string, key: number | undefined, at?: number): Promise<LiveMoved>;
  /** Late quanta so far: render quanta the worklet had to play as silence. */
  late(): Promise<number>;
  /** The piece's frame playing out of the worklet now, by the context's clock. */
  playing(): number;
  /**
   * Its voices read as they play (cells' taps, decision 133), each by its name in the piece (`v1Voice`, a kit's `bd`):
   * those it doesn't render (a voice not in it now) refused. Asked again, those not named are let go. Needs `voices`.
   */
  tap(voices: readonly string[]): Promise<void>;
  /** Sources read as they play by cells' own names (`mix`, `voice:<name>`, `mix:<name>`): those not named are let go. */
  tapSources(sources: readonly string[]): Promise<void>;
  /** A source played into a live input of the piece's, `s=input(<name>)` (cells' decision 118): a device's audio, a microphone. */
  connect(input: string, source: AudioNode): void;
  /** Its frames heard before they came, so played as silence (cells' `stats().inputLate`), on every input. */
  inputLate(): Promise<number>;
  /** The newest readings the listener hears now (cells' `heard()`), or null before any. */
  heard(): ShellTapFrame | null;
  /** The notes played since the last call, each at the context's second its sound started (cells' probe, #1161): none unless `probe`. */
  onsets(): ShellHeardOnset[];
  /** Its notes said from now, or no more; `stages`, with them each note a processor on a voice's line gives out (cells#1291). */
  probe(on: boolean | 'stages'): void;
  close(): void;
}

/** What a live piece is given: its text, the pages its `from` lines name, the recordings its voices play, where it sounds. */
export interface LiveAsk {
  readonly text: string;
  readonly pages: readonly { readonly name: string; readonly text: string }[];
  readonly sounds: Readonly<Record<string, Uint8Array>>;
  readonly context: AudioContext;
  readonly destination: AudioNode;
  /** The piece's second it starts from (cells' seek, yggi/cells#1140): its first frame that second, not 0. */
  readonly from?: number;
  /** The ring's depth in frames (`LIVE_RING` where left out). */
  readonly ring?: number;
  /** Render a stem a voice, so its voices can be tapped (more work in the worker for each voice). */
  readonly voices?: boolean;
  /** Say each note as it is played (cells' onset probe, #1161): for an end-to-end check to count and time what plays. */
  readonly probe?: boolean | 'stages';
  /** The live inputs its `s=input(<name>)` voices play (cells' decision 118), each connected after with `connect`. */
  readonly inputs?: readonly string[];
}

/** Tap readings a second: a meter's, fewer than cells' most (30). */
export const TAP_HZ = 20;

/** The ring's depth in frames: what a turn waits to be heard, against the quanta played late when the worker falls behind. */
export const LIVE_RING = 2048;
/** The ring for keys played by hand (cells' decision 129, `HANDS_RING`): 1536 frames, 32 ms at 48 kHz, no late quantum over 60 s of 16 keys where cells measured it. */
export { HANDS_RING } from '@yggi/cells/web';

/** The piece playing live, once its first frame has been heard; or the problem thrown (it doesn't compile). */
export async function playLive(ask: LiveAsk): Promise<LivePiece> {
  const worker = new Worker(new URL('./live.worker.ts', import.meta.url), { type: 'module' });
  const tell = (m: ToLiveWorker) => worker.postMessage(m);
  tell({ type: 'universe:pages', pages: ask.pages });
  tell({ type: 'universe:sounds', sounds: ask.sounds });
  let shell: LivePlayer;
  try {
    shell = await createLivePlayer({
      worker,
      context: ask.context,
      destination: ask.destination,
      ring: ask.ring ?? LIVE_RING,
      ...(ask.voices ? { voices: true, hz: TAP_HZ } : {}),
      ...(ask.probe ? { probe: ask.probe } : {}),
      ...(ask.inputs?.length ? { inputs: ask.inputs } : {}),
    });
  } catch (e) {
    worker.terminate();
    throw e;
  }
  const close = () => void shell.close().catch(() => {});
  const loaded = await shell.load(ask.text, undefined, ask.from ? { from: ask.from } : undefined);
  if (!loaded.ok) {
    close();
    throw new Error(
      loaded.diagnostics
        .filter((d) => d.severity === 'error')
        .map((d) => `line ${d.line}: ${d.message}`)
        .join('; ') || 'the piece did not compile',
    );
  }
  // (the worklet says which player frame it played at which of the context's: the piece's first frame is then known)
  let startFrame: number | null = null;
  // (its worklet's first report, given 5 s: a worklet starts slowly on a loaded machine, cell-universe#257)
  const until = performance.now() + 5000;
  while (startFrame === null && performance.now() < until) {
    const clock = (await shell.stats()).clock;
    if (clock && clock.frame > 0) startFrame = clock.context - clock.frame;
    else await new Promise((r) => setTimeout(r, 5));
  }
  if (startFrame === null) {
    close();
    throw new Error('The live player didn’t start: its worklet never reported.');
  }
  return pieceOn(shell, startFrame, ask.context, tell);
}

/** The piece a shell plays, its first frame at the context's frame `first`. */
export function pieceOn(shell: LivePlayer, first: number, context: Pick<AudioContext, 'currentTime'>, tell: (m: ToLiveWorker) => void): LivePiece {
  const rate = shell.sampleRate;
  const playing = () => Math.round(context.currentTime * rate) - first;
  let closed = false;
  /** A move asked of the shell: one still under way as the piece is closed isn't heard, and is no failure (#455); any other refusal is thrown. */
  const move = async <T extends { readonly ok: boolean }>(ask: () => Promise<T>, frameOf: (got: T, asked: number) => number): Promise<LiveMoved> => {
    const asked = playing();
    const unheard = { ok: false, frame: asked, wait: 0 };
    if (closed) return unheard;
    try {
      const got = await ask();
      const frame = frameOf(got, asked);
      return { ok: got.ok, frame, wait: Math.max(0, frame - asked) / rate };
    } catch (e) {
      if (closed) return unheard;
      throw e;
    }
  };
  let tapped = new Set<string>();
  const tapSources = async (sources: readonly string[]) => {
    const want = new Set(sources);
    for (const s of tapped) if (!want.has(s)) await shell.untap(s);
    const now = new Set<string>();
    for (const s of want) if ((await shell.tap(s)).ok) now.add(s);
    tapped = now;
  };
  return {
    start: first / rate,
    startFrame: first,
    rate,
    latency: shell.latency,
    fallback: shell.fallback,
    knob: (cell, value) =>
      move(
        () => shell.knob(cell, value),
        (m) => m.frame,
      ),
    load: (text) =>
      move(
        () => shell.load(text),
        (l, asked) => (l.at === null ? asked : Math.round(l.at * rate)),
      ),
    set: (free, value) =>
      move(
        () => shell.set(free, value),
        (m) => m.frame,
      ),
    give(pages, sounds) {
      tell({ type: 'universe:pages', pages });
      tell({ type: 'universe:sounds', sounds });
    },
    press: (voice, key, velocity, at) =>
      move(
        () => shell.press(voice, key, velocity, at === undefined ? undefined : at - first / rate),
        (m, asked) => m.frame ?? asked,
      ),
    release: (voice, key, at) =>
      move(
        () => shell.release(voice, key, at === undefined ? undefined : at - first / rate),
        (m) => m.frame,
      ),
    late: async () => (await shell.stats()).late,
    playing,
    tap: (voices) => tapSources(voices.map(voiceTap)),
    tapSources,
    connect: (input, source) => shell.connect(input, source),
    inputLate: async () => (await shell.stats()).inputLate,
    heard: () => shell.heard(),
    onsets: () => shell.onsets(),
    probe: (on) => void (closed || shell.probe(on).catch(() => {})),
    close() {
      closed = true;
      void shell.close().catch(() => {});
    },
  };
}
