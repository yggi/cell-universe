/**
 * What is worth marking on a recording's picture (decision 083): its loudest moment, where it clips, where it falls
 * silent, where a sound starts, and an offset from zero. Each a marker at a frame (a span where it lasts), with a word
 * and what was measured, so the editor draws, lists and jumps to them; nothing here changes the recording.
 */
import { onsets } from './slicing';

export type MarkerKind = 'peak' | 'clip' | 'silence' | 'onset' | 'dc';
export const MARKER_KINDS: readonly MarkerKind[] = ['peak', 'clip', 'silence', 'onset', 'dc'];

export interface Marker {
  readonly kind: MarkerKind;
  /** Frame. */
  readonly at: number;
  /** Frame it lasts to, for a span. */
  readonly to?: number;
  readonly label: string;
}

const db = (v: number) => (v > 0 ? 20 * Math.log10(v) : -Infinity);
const said = (v: number) => (Number.isFinite(v) ? `${v.toFixed(1)} dBFS` : '−∞');

export interface MarkerOptions {
  /** The kinds looked for; all by default. */
  readonly kinds?: readonly MarkerKind[];
  /** How small a rise counts as a sound starting, 0 to 1. */
  readonly sensitivity?: number;
  /** A stretch this far under the loudest counts as silence, dB. */
  readonly silenceDb?: number;
  /** And at least this long, ms. */
  readonly silenceMs?: number;
  /** The level silence is under, as a sample's size, in place of `silenceDb` under this stretch's peak. */
  readonly silenceUnder?: number;
}

/** The markers of `[start, end)` of a mono recording, in order of their frame. */
export function markersOf(mono: Float32Array, rate: number, start = 0, end = mono.length, o: MarkerOptions = {}): Marker[] {
  const kinds = new Set(o.kinds ?? MARKER_KINDS);
  const a = Math.max(0, Math.min(start, mono.length));
  const b = Math.max(a, Math.min(end, mono.length));
  const out: Marker[] = [];
  if (b - a < 2) return out;
  let peak = 0;
  let peakAt = a;
  let sum = 0;
  // clipping: runs of three or more samples at one rail, those within 10 ms of each other one span
  const clips: [number, number][] = [];
  const near = Math.round(rate * 0.01);
  let run = 0;
  for (let i = a; i < b; i++) {
    const v = mono[i]!;
    const m = Math.abs(v);
    sum += v;
    if (m > peak) {
      peak = m;
      peakAt = i;
    }
    if (m >= 0.999 && (run === 0 || Math.sign(v) === Math.sign(mono[i - 1]!))) run++;
    else {
      if (run >= 3) {
        const last = clips.at(-1);
        if (last && i - run - last[1] <= near) last[1] = i;
        else clips.push([i - run, i]);
      }
      run = m >= 0.999 ? 1 : 0;
    }
  }
  if (run >= 3) clips.push([b - run, b]);
  if (kinds.has('peak') && peak > 0) out.push({ kind: 'peak', at: peakAt, label: `Peak ${said(db(peak))}` });
  if (kinds.has('clip')) for (const [x, y] of clips) out.push({ kind: 'clip', at: x, to: y, label: `Clipped, ${(((y - x) / rate) * 1000).toFixed(1)} ms at full scale` });
  if (kinds.has('silence') && (peak > 0 || o.silenceUnder !== undefined)) {
    // 10 ms hops under the loudest by `silenceDb`, at least `silenceMs` of them in a row
    const floor = o.silenceUnder ?? peak * 10 ** (-(o.silenceDb ?? 50) / 20);
    const hop = Math.max(1, Math.round(rate * 0.01));
    const least = Math.max(1, Math.round((o.silenceMs ?? 200) / 10));
    let from = -1;
    const close = (to: number) => {
      if (from >= 0 && (to - from) / hop >= least)
        out.push({ kind: 'silence', at: from, to, label: `Silent ${((to - from) / rate).toFixed(2)} s, under ${o.silenceDb ?? 50} dB from its peak` });
      from = -1;
    };
    for (let h = a; h < b; h += hop) {
      let m = 0;
      for (let i = h; i < Math.min(b, h + hop); i++) m = Math.max(m, Math.abs(mono[i]!));
      if (m < floor) from < 0 && (from = h);
      else close(h);
    }
    close(b);
  }
  if (kinds.has('onset')) for (const f of onsets(mono, rate, a, b, o.sensitivity ?? 0.5)) out.push({ kind: 'onset', at: f, label: 'A sound starts' });
  const mean = sum / (b - a);
  if (kinds.has('dc') && Math.abs(mean) >= 0.01) out.push({ kind: 'dc', at: a, to: b, label: `Offset from zero, ${(mean * 100).toFixed(1)} % of full scale` });
  return out.sort((x, y) => x.at - y.at);
}

/**
 * The markers of a long recording found a stretch at a time (each `step` reads `chunk` frames), so no task holds the
 * page: spans that meet across two stretches joined, the loudest stretch's peak the peak, the offset from all of it.
 */
export class MarkerJob {
  readonly found: Marker[] = [];
  private at: number;
  private sum = 0;
  constructor(
    private readonly mono: Float32Array,
    private readonly rate: number,
    private readonly o: MarkerOptions = {},
    private readonly chunk = Math.round(rate * 5),
  ) {
    this.at = 0;
    // the loudest sample, read in strides, sets one level for silence across every stretch
    let loud = 0;
    for (let i = 0; i < mono.length; i += 4) loud = Math.max(loud, Math.abs(mono[i]!));
    this.under = loud * 10 ** (-(o.silenceDb ?? 50) / 20);
  }
  private readonly under: number;
  /** Reads the next stretch; true while some is left, the markers in `found` in order once none is. */
  step(): boolean {
    const { mono, rate } = this;
    if (this.at >= mono.length) return false;
    const a = this.at;
    const b = Math.min(mono.length, a + this.chunk);
    const kinds = (this.o.kinds ?? MARKER_KINDS).filter((k) => k !== 'dc');
    for (let i = a; i < b; i++) this.sum += mono[i]!;
    const peaks = this.found.filter((m) => m.kind === 'peak');
    for (const m of markersOf(mono, rate, a, b, { ...this.o, kinds, silenceUnder: this.under, silenceMs: 10 })) {
      const last = [...this.found].reverse().find((x) => x.kind === m.kind);
      if (m.kind === 'peak') {
        const was = peaks[0];
        if (was && Math.abs(mono[was.at]!) >= Math.abs(mono[m.at]!)) continue;
        if (was) this.found.splice(this.found.indexOf(was), 1);
      } else if (last?.to !== undefined && m.to !== undefined && m.at - last.to <= Math.round(rate * 0.01)) {
        this.found[this.found.indexOf(last)] = { ...last, to: m.to };
        continue;
      }
      this.found.push(m);
    }
    this.at = b;
    if (b < mono.length) return true;
    // silences joined, then the short ones let go
    const least = ((this.o.silenceMs ?? 200) / 1000) * rate;
    for (let i = this.found.length - 1; i >= 0; i--) {
      const m = this.found[i]!;
      if (m.kind !== 'silence') continue;
      if (m.to! - m.at < least) this.found.splice(i, 1);
      else this.found[i] = { ...m, label: `Silent ${((m.to! - m.at) / rate).toFixed(2)} s, under ${this.o.silenceDb ?? 50} dB from its peak` };
    }
    const mean = this.sum / Math.max(1, mono.length);
    if ((this.o.kinds ?? MARKER_KINDS).includes('dc') && Math.abs(mean) >= 0.01)
      this.found.push({ kind: 'dc', at: 0, to: mono.length, label: `Offset from zero, ${(mean * 100).toFixed(1)} % of full scale` });
    this.found.sort((x, y) => x.at - y.at);
    return false;
  }
}
