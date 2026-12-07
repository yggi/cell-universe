// The background recorder (decision 088): one or more inputs, any device's, recorded at once for as long as it runs,
// each input's tracks written to OPFS by a worker of its own, all starting on one instant: each context's frame for a
// moment 250 ms ahead, read from its clock, so the tracks of different devices begin together (within a render quantum
// and each device's own input latency, which no browser reports; they drift apart by their clocks over a long take).

import { longestSeconds, type TrackSpec, type WavFormat } from '../../core';
import { openRecordInput, type RecordInput } from './input';
import type { BackgroundFile, FromBackground, ToBackground } from './background.worker';

/** The folder under the origin's root background recordings are written into, outside the library's own. */
export const BACKGROUND_DIR = 'background';

export interface BackgroundInput {
  readonly deviceId?: string;
  /** Its tracks once its channels are known: a driver's, or the default layout. */
  readonly tracks: (channels: number) => readonly TrackSpec[];
}

export interface OpenedInput {
  readonly label: string;
  readonly deviceId?: string;
  readonly channels: number;
  readonly rate: number;
  readonly tracks: readonly TrackSpec[];
}

export interface Background {
  readonly inputs: readonly OpenedInput[];
  /** When it started, by `performance.now()`. */
  readonly started: number;
  /** Its files, written and closed: one list an input. */
  stop(): Promise<BackgroundFile[][]>;
}

export interface BackgroundOptions {
  readonly inputs: readonly BackgroundInput[];
  readonly format: WavFormat;
  /** The most channels asked of any input. */
  readonly channels: number;
  /** A session's name: what its files' names start with. */
  readonly prefix: string;
  readonly onlevel: (input: number, frames: number, peaks: Float32Array) => void;
  /** It stopped itself: at its longest, or on an error. */
  readonly onend: (why: 'length' | 'error', message?: string) => void;
}

export async function startBackground(o: BackgroundOptions): Promise<Background> {
  const opened: RecordInput[] = [];
  const workers: Worker[] = [];
  try {
    for (const i of o.inputs) opened.push(await openRecordInput({ channels: o.channels, ...(i.deviceId ? { deviceId: i.deviceId } : {}) }));
    for (const input of opened) await input.context.resume();
    // one instant ahead, as each context's frame: every input's first frame kept is the same moment
    const at = performance.now() + 250;
    const bits = o.format === 'float32' ? 32 : 24;
    const done: Promise<BackgroundFile[]>[] = [];
    let ended = false;
    const inputs: OpenedInput[] = opened.map((input, k) => {
      const tracks = o.inputs[k]!.tracks(input.channels);
      const rate = input.context.sampleRate;
      const start = Math.round((input.context.currentTime + (at - performance.now()) / 1000) * rate);
      const widest = Math.max(...tracks.map((t) => t.channels.length));
      const worker = new Worker(new URL('./background.worker.ts', import.meta.url), { type: 'module' });
      workers.push(worker);
      done.push(
        new Promise<BackgroundFile[]>((resolve) => {
          worker.onmessage = (e: MessageEvent<FromBackground>) => {
            const m = e.data;
            if (m.type === 'level') o.onlevel(k, m.frames, m.peaks);
            else if (m.type === 'done') {
              resolve([...m.files]);
              if (m.why === 'length' && !ended) ((ended = true), o.onend('length'));
            } else if (!ended) ((ended = true), o.onend('error', m.message));
          };
        }),
      );
      const init: ToBackground = {
        type: 'init',
        audio: input.audio,
        rate,
        channels: input.channels,
        tracks,
        format: o.format,
        start,
        longest: longestSeconds(rate, widest, bits) * rate,
        dir: BACKGROUND_DIR,
        prefix: `${o.prefix}_${k + 1}`,
      };
      worker.postMessage(init, [input.audio]);
      return { label: input.label, ...(input.deviceId ? { deviceId: input.deviceId } : {}), channels: input.channels, rate, tracks };
    });
    return {
      inputs,
      started: at,
      async stop() {
        for (const w of workers) w.postMessage({ type: 'stop' } satisfies ToBackground);
        const files = await Promise.all(done);
        for (const w of workers) w.terminate();
        for (const input of opened) input.close();
        return files;
      },
    };
  } catch (error) {
    for (const w of workers) w.terminate();
    for (const input of opened) input.close();
    throw error;
  }
}

/** Files a background recording left in OPFS: unsaved, or a crashed tab's; each with its size. */
export async function leftBackground(): Promise<{ readonly path: string; readonly size: number }[]> {
  try {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(BACKGROUND_DIR);
    const out: { path: string; size: number }[] = [];
    for await (const [name, handle] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemFileHandle]> }).entries())
      if (name.endsWith('.wav')) out.push({ path: `${BACKGROUND_DIR}/${name}`, size: (await handle.getFile()).size });
    return out.sort((a, b) => a.path.localeCompare(b.path));
  } catch {
    return [];
  }
}

/** The room this origin has left to write, in bytes, where the browser says. */
export async function roomLeft(): Promise<number | undefined> {
  try {
    const e = await navigator.storage.estimate();
    return e.quota !== undefined && e.usage !== undefined ? e.quota - e.usage : undefined;
  } catch {
    return undefined;
  }
}

export type { BackgroundFile };
