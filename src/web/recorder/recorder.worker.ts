// The recorder worker (decisions 024 and 090): the sample recorder's session (core/audio/sampler.ts) over the worklet's
// blocks, its rolling buffer previewed as peaks, and each take it writes to OPFS as it is recorded (one writer,
// `wavfile.ts`), so a stalled page loses nothing and a crashed tab leaves its take on disk. The page gets the state at
// most 30 times a second, latest wins, and a slice's change at once.

import { PEAK_BLOCK, Sampler, type SamplerWrite, type WavFormat } from '../../core';
import { WavFile } from './wavfile';
import { TAKES_DIR, type Block, type FromRecorder, type LivePeaks, type ToRecorder } from './messages';

/** The min and max of each block of `PEAK_BLOCK` frames of a mono mix, made as frames come. */
class PeakMaker {
  fresh: number[] = [];
  all: number[] | undefined;
  postedFrom: number;
  private lo = Infinity;
  private hi = -Infinity;
  private n = 0;
  constructor(from: number, keepAll: boolean) {
    this.postedFrom = from;
    if (keepAll) this.all = [];
  }
  add(chunk: readonly Float32Array[]): void {
    const len = chunk[0]?.length ?? 0;
    for (let i = 0; i < len; i++) {
      let v = 0;
      for (const ch of chunk) v += ch[i]!;
      v /= chunk.length;
      if (v < this.lo) this.lo = v;
      if (v > this.hi) this.hi = v;
      if (++this.n === PEAK_BLOCK) this.end();
    }
  }
  private end(): void {
    this.fresh.push(this.lo, this.hi);
    this.all?.push(this.lo, this.hi);
    this.lo = Infinity;
    this.hi = -Infinity;
    this.n = 0;
  }
  /** The last, short block, for a take's whole peaks. */
  last(): void {
    if (this.n) this.all?.push(this.lo, this.hi);
  }
  take(id: number): LivePeaks {
    const minmax = Float32Array.from(this.fresh);
    const out = { take: id, from: this.postedFrom, minmax };
    this.postedFrom += this.fresh.length / 2;
    this.fresh = [];
    return out;
  }
}

interface Writing {
  file: WavFile;
  trigger: number;
  from: number;
  direct: boolean;
  peaks: PeakMaker;
}

const post = (m: FromRecorder, transfer: Transferable[] = []) => postMessage(m, { transfer });
let sampler: Sampler | undefined;
let format: WavFormat = 'float32';
let rate = 48000;
let channels = 1;
const writing = new Map<number, Writing>();
/** The take whose peaks the page draws as it records. */
let drawn: number | undefined;
let input = new PeakMaker(0, false);
let lastPost = 0;
let arming = 0;
let slicesChanged = true;
/** Slices copied out of the ring while chosen (decision 110): heard and kept from here once the ring lets them go. */
const held = new Map<number, { readonly from: number; readonly data: Float32Array[]; readonly trigger: number }>();

/** A slice's frames with its margin: from the ring while it holds them, else from what was held. */
function framesOf(id: number): { readonly from: number; readonly data: Float32Array[]; readonly trigger: number } | { readonly problem: string } {
  const s = sampler;
  const slice = s?.slices.find((x) => x.id === id);
  if (s && slice) {
    const got = s.hand(slice.from, slice.to);
    if (!('problem' in got)) return { ...got, trigger: slice.trigger };
  }
  return held.get(id) ?? { problem: slice ? 'it has left the rolling buffer' : 'it is no longer remembered' };
}

const fileName = () => `take-${new Date().toISOString().replace(/[:.]/g, '-')}.wav`;

async function write(ws: readonly SamplerWrite[]): Promise<void> {
  for (const w of ws) {
    if (w.op === 'open') {
      writing.set(w.take, {
        file: await WavFile.open(TAKES_DIR, fileName(), format, channels, rate),
        trigger: w.trigger,
        from: w.from,
        direct: w.direct,
        peaks: new PeakMaker(0, true),
      });
      drawn = w.take;
      slicesChanged = true;
    } else if (w.op === 'append') {
      const t = writing.get(w.take);
      if (t) (t.file.append(w.data), t.peaks.add(w.data));
    } else {
      const t = writing.get(w.take);
      if (!t) continue;
      writing.delete(w.take);
      closeTake(w.take, t, w.why, w.cuts);
      slicesChanged = true;
    }
  }
}

function closeTake(id: number, t: Writing, why: 'release' | 'length' | 'disarm' | 'hand', cuts: readonly number[]): void {
  t.file.close();
  t.peaks.last();
  const minmax = Float32Array.from(t.peaks.all ?? []);
  post(
    {
      type: 'take',
      take: { path: t.file.path, frames: t.file.frames, rate, channels, format: t.file.format, trigger: t.trigger, from: t.from, why, direct: t.direct, cuts, minmax, id },
    },
    [minmax.buffer],
  );
  if (drawn === id) drawn = undefined;
}

function state(): void {
  const s = sampler!;
  const current = s.current;
  const live = drawn !== undefined ? writing.get(drawn) : undefined;
  post({
    type: 'state',
    state: s.state,
    mode: s.mode,
    paused: s.paused,
    frame: s.ring.end,
    arming,
    ring: { start: s.ring.start, end: s.ring.end, capacity: s.ring.capacity },
    peaks: input.take(0),
    ...(slicesChanged ? { slices: [...s.slices] } : {}),
    ...(current ? { current } : {}),
    ...(live && drawn !== undefined ? { live: live.peaks.take(drawn) } : {}),
  });
  slicesChanged = false;
}

async function block(data: Float32Array[]): Promise<void> {
  if (!sampler) return;
  if (sampler.paused) return; // the ring held: the page's scope and meter read the input's own tap
  input.add(data);
  const step = sampler.push(data);
  slicesChanged ||= step.changed;
  await write(step.writes);
  const now = performance.now();
  if (slicesChanged || now - lastPost > 33) ((lastPost = now), state());
}

/** A slice kept by hand: its frames, its margin with them, from the ring into a take's file of its own. */
async function keep(id: number): Promise<void> {
  const s = sampler!;
  const got = framesOf(id);
  if ('problem' in got) return post({ type: 'error', message: `The slice was not kept: ${got.problem}.` });
  const take = s.nextTake();
  const t: Writing = {
    file: await WavFile.open(TAKES_DIR, fileName(), format, channels, rate),
    trigger: got.trigger,
    from: got.from,
    direct: false,
    peaks: new PeakMaker(0, true),
  };
  t.file.append(got.data);
  t.peaks.add(got.data);
  s.keptByHand(id, take);
  held.delete(id);
  closeTake(take, t, 'hand', []);
  slicesChanged = true;
  state();
}

// One step at a time, in order, whatever a file's opening costs.
let chain = Promise.resolve();
const failed = (err: unknown) => post({ type: 'error', message: String(err) });
const then = (f: () => unknown) => (chain = chain.then(f as () => void).catch(failed));

onmessage = (e: MessageEvent<ToRecorder>) => {
  const m = e.data;
  try {
    if (m.type === 'init') {
      rate = m.rate;
      channels = m.channels;
      sampler = new Sampler(rate, channels, m.settings, { seconds: m.seconds, marginMs: m.margin });
      input = new PeakMaker(0, false);
      m.audio.onmessage = (a: MessageEvent<Block>) => then(() => block(a.data.data));
    } else if (m.type === 'settings')
      then(() => {
        sampler?.set(m.settings);
        sampler?.setMargin(m.margin);
      });
    else if (m.type === 'mode')
      then(async () => {
        format = m.format;
        arming = m.arming;
        if (!sampler) return;
        await write(sampler.setMode(m.mode));
        slicesChanged = true;
        state();
      });
    else if (m.type === 'keep')
      then(() => {
        format = m.format;
        return keep(m.slice);
      });
    else if (m.type === 'hear')
      then(() => {
        const got = framesOf(m.slice);
        if ('problem' in got) post({ type: 'heard', ask: m.ask, problem: got.problem });
        // a copy, so what is held stays whole
        else {
          const data = got.data.map((d) => d.slice());
          post(
            { type: 'heard', ask: m.ask, data },
            data.map((d) => d.buffer),
          );
        }
      });
    else if (m.type === 'pause')
      then(() => {
        sampler?.pause(m.on);
        slicesChanged = true;
        if (sampler) state();
      });
    else if (m.type === 'hold')
      then(() => {
        if (!m.on) return void held.delete(m.slice);
        const s = sampler;
        const slice = s?.slices.find((x) => x.id === m.slice);
        if (!s || !slice || slice.to === undefined || held.has(m.slice)) return;
        const got = s.hand(slice.from, slice.to);
        if (!('problem' in got)) held.set(m.slice, { ...got, trigger: slice.trigger });
      });
    else if (m.type === 'stop')
      // the worker closes even when a step before failed, so it never outlives its capture
      then(async () => {
        if (sampler) await write(sampler.setMode('preview'));
      }).finally(() => {
        sampler = undefined;
        self.close();
      });
  } catch (err) {
    failed(err);
  }
};
