// A piece played live on cells' host shell (#156, cells' decision 124): a worker of this app's that renders it, a worklet
// that plays its blocks from a ring on the app's own context, so a knob turned is heard a ring's depth later with nothing
// rendered again. One shell a play: its piece is its first load, so the piece's start is the shell's, and where that
// start was heard, by the context's clock, is read off the worklet's own report (`stats().clock`).
import { createLivePlayer, type LivePlayer } from '@yggi/cells/web';
import type { ToLiveWorker } from './live-messages';

export interface LivePiece {
  /** The context's time the piece's first frame plays at: where the rest of a performance is laid against it. */
  readonly start: number;
  /** Seconds a turn or a load waits to be heard: the ring's depth. */
  readonly latency: number;
  /** Why it plays on the page's thread, not a worklet; null on the worklet. */
  readonly fallback: string | null;
  /** A knob of the piece, by the cell that holds it, from now: false where the shell can't move it live. */
  knob(cell: string, value: number): Promise<boolean>;
  /** The piece written anew, swapped in on its beat (a knob a load moves, cells' decision 123). */
  load(text: string): Promise<boolean>;
  /** Late quanta so far: blocks the worklet had to play as silence. */
  late(): Promise<number>;
  close(): void;
}

/** What a live piece is given: its text, the pages its `from` lines name, the recordings its voices play, where it sounds. */
export interface LiveAsk {
  readonly text: string;
  readonly pages: readonly { readonly name: string; readonly text: string }[];
  readonly sounds: Readonly<Record<string, Uint8Array>>;
  readonly context: AudioContext;
  readonly destination: AudioNode;
}

/** The piece playing live, once its first frame has been heard; or the problem thrown (it doesn't compile). */
export async function playLive(ask: LiveAsk): Promise<LivePiece> {
  const worker = new Worker(new URL('./live.worker.ts', import.meta.url), { type: 'module' });
  const tell = (m: ToLiveWorker) => worker.postMessage(m);
  tell({ type: 'universe:pages', pages: ask.pages });
  tell({ type: 'universe:sounds', sounds: ask.sounds });
  let shell: LivePlayer;
  try {
    shell = await createLivePlayer({ worker, context: ask.context, destination: ask.destination });
  } catch (e) {
    worker.terminate();
    throw e;
  }
  const close = () => void shell.close().catch(() => {});
  const loaded = await shell.load(ask.text);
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
  const rate = shell.sampleRate;
  let start: number | null = null;
  for (let i = 0; i < 200 && start === null; i++) {
    const clock = (await shell.stats()).clock;
    if (clock && clock.frame > 0) start = (clock.context - clock.frame) / rate;
    else await new Promise((r) => setTimeout(r, 5));
  }
  if (start === null) {
    close();
    throw new Error('The live player didn’t start: its worklet never reported.');
  }
  return {
    start,
    latency: shell.latency,
    fallback: shell.fallback,
    knob: async (cell, value) => (await shell.knob(cell, value)).ok,
    load: async (text) => (await shell.load(text)).ok,
    late: async () => (await shell.stats()).late,
    close,
  };
}
