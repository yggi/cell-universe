// The background recorder's worker (decision 088): one input's blocks from the capture worklet, from the frame every
// input starts on, each of its tracks written to a WAV file of its own in OPFS as it comes (`WavFile`), the loudest
// sample of each channel since the last posted to the page at most 30 times a second, and every file closed at its
// longest or when stopped. The page never holds the audio.

import { fromStart, type TrackSpec, type WavFormat } from '../../core';
import type { Block } from './messages';
import { WavFile } from './wavfile';

export type ToBackground =
  | {
      readonly type: 'init';
      readonly audio: MessagePort;
      readonly rate: number;
      readonly channels: number;
      readonly tracks: readonly TrackSpec[];
      readonly format: WavFormat;
      /** The context's frame every input starts on. */
      readonly start: number;
      /** Frames at most, after which every file is closed. */
      readonly longest: number;
      /** The folder, and what each file's name starts with. */
      readonly dir: string;
      readonly prefix: string;
    }
  /** Stopped now, or once the context's frame `at` is written (what came before it still on its way). */
  | { readonly type: 'stop'; readonly at?: number };

export interface BackgroundFile {
  readonly path: string;
  readonly track: string;
  readonly channels: number;
  readonly frames: number;
  readonly rate: number;
}

export type FromBackground =
  | { readonly type: 'level'; readonly frames: number; readonly peaks: Float32Array }
  | { readonly type: 'done'; readonly why: 'stop' | 'length'; readonly files: readonly BackgroundFile[] }
  | { readonly type: 'error'; readonly message: string };

const post = (m: FromBackground, transfer: Transferable[] = []) => postMessage(m, { transfer });
let files: { file: WavFile; spec: TrackSpec }[] = [];
let init: Extract<ToBackground, { type: 'init' }> | undefined;
let frames = 0;
let peaks = new Float32Array(0);
let lastPost = 0;
let done = false;
let chain = Promise.resolve();
/** Frames to write in all, once a stop waits for its frame; Infinity until one does. */
let until = Infinity;

const safe = (name: string) => name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'track';

function finish(why: 'stop' | 'length'): void {
  if (done || !init) return;
  done = true;
  for (const f of files) f.file.close();
  const rate = init.rate;
  post({ type: 'done', why, files: files.map(({ file, spec }) => ({ path: file.path, track: spec.name, channels: spec.channels.length, frames: file.frames, rate })) });
}

function block({ frame, data }: Block): void {
  if (done || !init) return;
  const n = data[0]?.length ?? 0;
  const { skip } = fromStart(frame, n, init.start);
  if (skip >= n) return;
  const take = Math.max(0, Math.min(n - skip, init.longest - frames, until - frames));
  for (const { file, spec } of files) file.append(spec.channels.map((c) => (data[c] ?? data[0]!).subarray(skip, skip + take)));
  for (let c = 0; c < peaks.length; c++) {
    const ch = data[c];
    if (!ch) continue;
    let p = peaks[c]!;
    for (let i = skip; i < skip + take; i++) p = Math.max(p, Math.abs(ch[i]!));
    peaks[c] = p;
  }
  frames += take;
  const now = performance.now();
  if (now - lastPost > 33) {
    lastPost = now;
    const out = peaks;
    peaks = new Float32Array(out.length);
    post({ type: 'level', frames, peaks: out }, [out.buffer]);
  }
  if (frames >= init.longest) finish('length');
  else if (frames >= until) finish('stop');
}

onmessage = (e: MessageEvent<ToBackground>) => {
  const m = e.data;
  if (m.type === 'init') {
    init = m;
    peaks = new Float32Array(m.channels);
    chain = chain
      .then(async () => {
        files = [];
        for (const [i, spec] of m.tracks.entries())
          files.push({ file: await WavFile.open(m.dir, `${m.prefix}_${String(i + 1).padStart(2, '0')}_${safe(spec.name)}.wav`, m.format, spec.channels.length, m.rate), spec });
        m.audio.onmessage = (a: MessageEvent<Block>) => {
          chain = chain.then(() => block(a.data)).catch(failed);
        };
      })
      .catch(failed);
  } else if (m.type === 'stop')
    chain = chain
      .then(() => {
        if (m.at === undefined || !init) return finish('stop');
        until = Math.max(0, m.at - init.start);
        if (frames >= until) finish('stop');
      })
      .catch(failed);
};

function failed(err: unknown): void {
  post({ type: 'error', message: String(err) });
}
