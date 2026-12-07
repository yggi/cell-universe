/**
 * The sample recorder's rolling buffer (decisions 086 and 090, used by `sampler.ts`): the input's newest seconds kept in a ring,
 * so the waveform previews them, the take machine's triggers mark slices over them, and a slice still in the ring can
 * be kept by hand. Every frame is named by its place since the input opened, so a slice keeps its name as the ring
 * moves; `dropsIn` says how long a frame has before the ring lets it go (the gentle warning). Armed, each triggered
 * slice is kept with a safety margin on either side, margins that meet joined into one; direct, nothing is let go and
 * the triggers only cut. Pure: blocks in, spans and copies out.
 */

/** A span of frames since the input opened, `to` exclusive; open while a slice is still sounding. */
export interface FrameSpan {
  readonly from: number;
  readonly to?: number;
}

export const ROLLING_BOUNDS = {
  /** s the ring holds: 5 to 300; 30 by default. */
  seconds: [5, 300],
  /** ms of safety kept either side of an armed slice: 0 to 2000; 250 by default. */
  margin: [0, 2000],
} as const;

export const ROLLING_DEFAULTS = { seconds: 30, margin: 250 } as const;

export class RollingBuffer {
  readonly rate: number;
  readonly capacity: number;
  private readonly ring: Float32Array[];
  /** Frames seen since the input opened. */
  end = 0;

  constructor(rate: number, channels: number, seconds: number = ROLLING_DEFAULTS.seconds) {
    const [lo, hi] = ROLLING_BOUNDS.seconds;
    if (!(seconds >= lo && seconds <= hi)) throw new Error(`a rolling buffer of ${seconds} s is outside ${lo} to ${hi}`);
    this.rate = rate;
    this.capacity = Math.round(seconds * rate);
    this.ring = Array.from({ length: Math.max(1, channels) }, () => new Float32Array(this.capacity));
  }

  get channels(): number {
    return this.ring.length;
  }

  /** The oldest frame still held. */
  get start(): number {
    return Math.max(0, this.end - this.capacity);
  }

  /** A block of the input, one array a channel, all one length. */
  push(block: readonly Float32Array[]): void {
    const n = block[0]?.length ?? 0;
    // only the newest `capacity` frames of a block longer than the ring matter
    const skip = Math.max(0, n - this.capacity);
    for (let c = 0; c < this.ring.length; c++) {
      const src = block[Math.min(c, block.length - 1)]!;
      const ring = this.ring[c]!;
      let at = (this.end + skip) % this.capacity;
      let i = skip;
      while (i < n) {
        const run = Math.min(n - i, this.capacity - at);
        ring.set(src.subarray(i, i + run), at);
        i += run;
        at = 0;
      }
    }
    this.end += n;
  }

  /** Whether every frame of `[from, to)` is still held. */
  holds(from: number, to: number): boolean {
    return from >= this.start && to <= this.end && from <= to;
  }

  /** A copy of `[from, to)`, one array a channel, if the ring still holds all of it. */
  read(from: number, to: number): Float32Array[] | undefined {
    if (!this.holds(from, to)) return undefined;
    return this.ring.map((ring) => {
      const out = new Float32Array(to - from);
      let at = from % this.capacity;
      let o = 0;
      while (o < out.length) {
        const run = Math.min(out.length - o, this.capacity - at);
        out.set(ring.subarray(at, at + run), o);
        o += run;
        at = 0;
      }
      return out;
    });
  }

  /** Seconds until frame `f` is let go at the input's pace; 0 once it is gone. */
  dropsIn(f: number): number {
    return Math.max(0, (f - this.start) / this.rate);
  }

  /**
   * The gentle warning for a span someone is looking at or a take still under way: `soon` when what is left of its
   * first frame's time in the ring is under a quarter of the ring, `gone` once its first frame is let go.
   */
  warning(f: number): 'none' | 'soon' | 'gone' {
    if (f < this.start) return 'gone';
    return this.end - f > this.capacity * 0.75 ? 'soon' : 'none';
  }
}

/**
 * Armed: the slices to keep, each widened by `margin` frames either side within `[lo, hi)`, those that then meet or
 * overlap joined; an open slice's end is `hi`, so it stays open.
 */
export function withMargins(spans: readonly FrameSpan[], margin: number, lo: number, hi: number): { from: number; to: number; open: boolean }[] {
  const grown = spans
    .map((s) => ({ from: Math.max(lo, s.from - margin), to: s.to === undefined ? hi : Math.min(hi, s.to + margin), open: s.to === undefined }))
    .filter((s) => s.to > s.from)
    .sort((a, b) => a.from - b.from);
  const out: { from: number; to: number; open: boolean }[] = [];
  for (const s of grown) {
    const last = out.at(-1);
    if (last && s.from <= last.to) ((last.to = Math.max(last.to, s.to)), (last.open ||= s.open));
    else out.push({ ...s });
  }
  return out;
}

/**
 * Direct: one take from arming, nothing let go, the triggers only cutting it. The cuts are each slice's first frame
 * after the take's, relative to the take's start, in order; a slice before the take starts makes none.
 */
export function directCuts(spans: readonly FrameSpan[], takeFrom: number): number[] {
  return [...new Set(spans.map((s) => s.from - takeFrom).filter((f) => f > 0))].sort((a, b) => a - b);
}
