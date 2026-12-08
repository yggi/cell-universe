// An audio input opened for the sample recorder (decisions 024 and 090): the browser's processing off (no echo cancelling, noise
// suppression or gain control), an AudioContext at the rate chosen, the capture worklet joined to the recorder worker
// by a port of their own, and a tap the meter pulls from (cell-ui's, decision 004). The page sends settings and gets the
// state; the audio never passes through it.

import { analyserTap, type Tap } from '@yggi/cell-ui/web';
import type { SamplerMode, TakeSettings, WavFormat } from '../../core';
import { openRecordInput } from './input';
import { TAKES_DIR, type FromRecorder, type TakeFile, type ToRecorder } from './messages';

export interface Capture {
  readonly tap: Tap;
  readonly rate: number;
  readonly channels: number;
  readonly label: string;
  /** The context the input is read in, and the monitor plays from, so the app can choose where that goes. */
  readonly context: AudioContext;
  /** The take's settings, and the margin kept around a slice, ms. */
  set(settings: TakeSettings, margin: number): void;
  /** Preview, armed (a take each slice, its margin around it) or direct (one take now, the slices cutting it). */
  mode(mode: SamplerMode, format: WavFormat, arming: number): void;
  /** A slice still in the rolling buffer kept by hand, as a take. */
  keep(slice: number, format: WavFormat): void;
  /** The ring held as it is, or let go on (decision 108). */
  pause(on: boolean): void;
  /** A slice copied out of the ring while it is chosen, or let go (its limbo, decision 108). */
  hold(slice: number, on: boolean): void;
  /** A slice's frames, its margin with them, to be heard; or why not. */
  hear(slice: number): Promise<Float32Array[] | { readonly problem: string }>;
  /** The input heard on the output at `volume` (0 to 1), or not: through the audio graph, never the page. */
  monitor(on: boolean, volume: number): void;
  stop(): void;
}

export interface CaptureOptions {
  readonly deviceId?: string;
  /** 44 100, 48 000 or 96 000; the device's own when the browser cannot open that rate. */
  readonly rate?: number;
  readonly channels?: number;
  readonly settings: TakeSettings;
  /** The rolling buffer's seconds and the margin, ms. */
  readonly seconds: number;
  readonly margin: number;
  readonly onstate: (m: Extract<FromRecorder, { type: 'state' }>) => void;
  readonly ontake: (take: TakeFile) => void;
  readonly onerror: (message: string) => void;
}

export async function openCapture(o: CaptureOptions): Promise<Capture> {
  const input = await openRecordInput({ channels: o.channels ?? 2, ...(o.deviceId ? { deviceId: o.deviceId } : {}), ...(o.rate ? { rate: o.rate } : {}) });
  // the worker let go again, and the input, when a later step fails
  let worker: Worker | undefined;
  try {
    const { context, source, channels } = input;
    worker = new Worker(new URL('./recorder.worker.ts', import.meta.url), { type: 'module' });
    const w = worker;
    const send = (m: ToRecorder, transfer: Transferable[] = []) => w.postMessage(m, transfer);
    send({ type: 'init', audio: input.audio, rate: context.sampleRate, channels, settings: o.settings, seconds: o.seconds, margin: o.margin }, [input.audio]);
    const asked = new Map<number, (r: Float32Array[] | { problem: string }) => void>();
    let asks = 0;
    w.onmessage = (e: MessageEvent<FromRecorder>) => {
      const m = e.data;
      if (m.type === 'state') o.onstate(m);
      else if (m.type === 'take') o.ontake(m.take);
      else if (m.type === 'heard') {
        asked.get(m.ask)?.(m.data ?? { problem: m.problem ?? 'nothing came back' });
        asked.delete(m.ask);
      } else o.onerror(m.message);
    };
    w.onerror = (e) => o.onerror(e.message);
    const tap = analyserTap(source, channels);
    // Monitoring: the input to the output through a gain, silent until asked (headphones: a speaker feeds back).
    const monitor = context.createGain();
    monitor.gain.value = 0;
    source.connect(monitor).connect(context.destination);
    await context.resume();
    return {
      tap,
      rate: context.sampleRate,
      channels,
      label: input.label,
      context,
      set: (settings, margin) => send({ type: 'settings', settings, margin }),
      mode: (mode, format, arming) => send({ type: 'mode', mode, format, arming }),
      keep: (slice, format) => send({ type: 'keep', slice, format }),
      pause: (on) => send({ type: 'pause', on }),
      hold: (slice, on) => send({ type: 'hold', slice, on }),
      hear: (slice) =>
        new Promise((resolve) => {
          const ask = ++asks;
          asked.set(ask, resolve);
          send({ type: 'hear', slice, ask });
        }),
      monitor(on, volume) {
        // a short glide, so switching it makes no click
        monitor.gain.setTargetAtTime(on ? volume : 0, context.currentTime, 0.015);
      },
      stop() {
        send({ type: 'stop' });
        tap.stop();
        monitor.disconnect();
        input.close();
      },
    };
  } catch (error) {
    worker?.terminate();
    input.close();
    throw error;
  }
}

/** A take's file from OPFS, its header's count made right from its size (a crashed tab's take has 0), and its path. */
export async function readTake(path: string): Promise<Uint8Array> {
  const [dir, name] = path.split('/') as [string, string];
  const file = await (await (await (await navigator.storage.getDirectory()).getDirectoryHandle(dir)).getFileHandle(name)).getFile();
  const bytes = new Uint8Array(await file.arrayBuffer());
  const view = new DataView(bytes.buffer);
  if (bytes.length >= 44 && view.getUint32(40, true) !== bytes.length - 44) {
    view.setUint32(4, bytes.length - 8, true);
    view.setUint32(40, bytes.length - 44, true);
  }
  return bytes;
}

/** Takes left in OPFS: saved ones are removed, so these are unsaved, or a crashed tab's. */
export async function leftTakes(): Promise<string[]> {
  try {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(TAKES_DIR);
    const out: string[] = [];
    for await (const name of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) if (name.endsWith('.wav')) out.push(`${TAKES_DIR}/${name}`);
    return out.sort();
  } catch {
    return [];
  }
}

export async function dropTake(path: string): Promise<void> {
  const [dir, name] = path.split('/') as [string, string];
  await (await (await navigator.storage.getDirectory()).getDirectoryHandle(dir)).removeEntry(name);
}
