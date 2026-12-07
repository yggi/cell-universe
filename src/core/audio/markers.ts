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
  if (kinds.has('silence') && peak > 0) {
    // 10 ms hops under the loudest by `silenceDb`, at least `silenceMs` of them in a row
    const floor = peak * 10 ** (-(o.silenceDb ?? 50) / 20);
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
