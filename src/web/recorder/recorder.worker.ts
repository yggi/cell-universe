// The recorder worker (decision 024): the take's state machine (core/audio/take.ts) over the worklet's blocks, and,
// armed, the take written to OPFS as it is recorded (a sync access handle, header first and again at the end), so a
// stalled page loses nothing and a crashed tab leaves its take on disk. The page gets the state at most 30 times a
// second, latest wins, and each event at once.

import { TakeMachine, wavHeader, wavSamples, type TakeEvent, type WavFormat } from '../../core';
import { TAKES_DIR, type FromRecorder, type ToRecorder } from './messages';

/** The worker-only handle (the DOM's types lack it): writes at an offset, synchronously. */
interface FileSystemSyncAccessHandle {
  write(data: Uint8Array, options: { at: number }): number;
  truncate(size: number): void;
  flush(): void;
  close(): void;
}

interface Writing {
  handle: FileSystemSyncAccessHandle;
  path: string;
  at: number;
  frames: number;
  format: WavFormat;
  trigger: number;
  from: number;
  flushed: number;
}

const post = (m: FromRecorder) => postMessage(m);
let machine: TakeMachine | undefined;
let format: WavFormat = 'float32';
let rate = 48000;
let channels = 1;
let writing: Writing | undefined;
let pending: TakeEvent[] = [];
let lastPost = 0;
let armed = false;
/** The last arm or disarm of the page's this worker has applied, echoed in each state. */
let arming = 0;

async function open(e: Extract<TakeEvent, { kind: 'start' }>): Promise<void> {
  const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(TAKES_DIR, { create: true });
  const name = `take-${new Date().toISOString().replace(/[:.]/g, '-')}.wav`;
  const file = (await dir.getFileHandle(name, { create: true })) as FileSystemFileHandle & { createSyncAccessHandle(): Promise<FileSystemSyncAccessHandle> };
  const handle = await file.createSyncAccessHandle();
  handle.truncate(0);
  handle.write(wavHeader(format, channels, rate, 0), { at: 0 });
  writing = { handle, path: `${TAKES_DIR}/${name}`, at: 44, frames: 0, format, trigger: e.trigger, from: e.from, flushed: 0 };
}

function append(chunk: readonly Float32Array[]): void {
  const w = writing!;
  const { bytes } = wavSamples(w.format, chunk);
  w.handle.write(bytes, { at: w.at });
  w.at += bytes.length;
  w.frames += chunk[0]!.length;
  if (w.frames - w.flushed > rate) ((w.flushed = w.frames), w.handle.flush()); // a second at most lost to a crash
}

function close(why: 'release' | 'length' | 'disarm'): void {
  const w = writing!;
  writing = undefined;
  w.handle.write(wavHeader(w.format, channels, rate, w.frames), { at: 0 });
  w.handle.flush();
  w.handle.close();
  post({ type: 'take', take: { path: w.path, frames: w.frames, rate, channels, format: w.format, trigger: w.trigger, from: w.from, why } });
}

async function block(data: Float32Array[]): Promise<void> {
  if (!machine) return;
  const step = machine.push(data);
  pending.push(...step.events);
  // Blocks run one at a time (the chain below), so a take's file is open before its first samples are written.
  for (const e of step.events) if (e.kind === 'start' && e.armed) await open(e);
  for (const k of step.keep) if (writing) append(k);
  const ended = step.events.find((e): e is Extract<TakeEvent, { kind: 'end' }> => e.kind === 'end' && e.armed);
  if (ended) {
    if (writing) close(ended.why);
    armed = false;
  }
  const now = performance.now();
  if (pending.length || now - lastPost > 33) {
    lastPost = now;
    post({ type: 'state', state: step.state, frame: machine.frame, armed, arming, events: pending });
    pending = [];
  }
}

// One block at a time, in order, whatever a file's opening costs.
let chain = Promise.resolve();

onmessage = (e: MessageEvent<ToRecorder>) => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      rate = m.rate;
      channels = m.channels;
      machine = new TakeMachine(rate, channels, m.settings);
      m.audio.onmessage = (a: MessageEvent<Float32Array[]>) => {
        chain = chain.then(() => block(a.data)).catch((err: unknown) => post({ type: 'error', message: String(err) }));
      };
    } else if (m.type === 'settings') machine?.set(m.settings);
    else if (m.type === 'arm') {
      format = m.format;
      armed = m.armed;
      arming = m.arming;
      chain = chain.then(async () => {
        const events = machine?.arm(m.armed) ?? [];
        for (const ev of events) {
          pending.push(ev);
          if (ev.kind === 'start' && ev.armed) await open(ev);
          if (ev.kind === 'end' && ev.armed && writing) close(ev.why);
        }
      });
    } else if (m.type === 'stop') {
      chain = chain.then(() => {
        if (writing) close('disarm');
        close_();
      });
    }
  } catch (err) {
    post({ type: 'error', message: String(err) });
  }
};

function close_(): void {
  machine = undefined;
  self.close();
}
