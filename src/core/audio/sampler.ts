/**
 * The sample recorder's session (decision 090, cell-universe#115): an input's blocks into a rolling buffer and a take
 * machine that is never armed (the spotter), so every slice the trigger and the release find is named and drawn
 * whatever the mode; and, by the mode, what to write:
 *
 * - **preview**: nothing; a slice still in the ring may be kept by hand (`hand`), its margin with it.
 * - **armed**: each slice from `margin` before its first frame to `margin` after its end, those whose margins meet one
 *   take; the ring runs on after the last.
 * - **direct**: one take from now until stopped or its length, nothing let go, each slice that starts in it a cut.
 *
 * Paused (decision 110), it holds the ring as it is: blocks pass it by, nothing goes in, nothing is found or let go,
 * until it is let go or armed. Every frame is named by its place since the input opened (decision 086), a paused one
 * not counted. Pure: blocks in, writes and slices out.
 */

import { RollingBuffer, ROLLING_DEFAULTS, type FrameSpan } from './rolling';
import { TakeMachine, type TakeSettings, type TakeState } from './take';

export type SamplerMode = 'preview' | 'armed' | 'direct';

/** A slice the spotter found: from its first frame (its pre-roll's) to its end, open while it sounds. */
export interface SliceSeen extends FrameSpan {
  readonly id: number;
  readonly trigger: number;
  /** The take it went into, armed or direct, or kept by hand. */
  readonly take?: number;
}

/** What the worker does with its files, in order. */
export type SamplerWrite =
  | { readonly op: 'open'; readonly take: number; readonly from: number; readonly trigger: number; readonly direct: boolean }
  | { readonly op: 'append'; readonly take: number; readonly data: readonly Float32Array[] }
  | {
      readonly op: 'close';
      readonly take: number;
      readonly to: number;
      readonly why: 'release' | 'length' | 'disarm';
      /** A direct take's cuts: each slice's first frame in it, from the take's start (`directCuts`). */
      readonly cuts: readonly number[];
    };

export interface SamplerStep {
  readonly writes: readonly SamplerWrite[];
  readonly state: TakeState;
  /** Whether a slice or a take changed: the page's list is sent again. */
  readonly changed: boolean;
}

export const SAMPLER_BOUNDS = {
  /** MiB the ring may take: 300 s of stereo at 48 kHz is 110 MiB of 32-bit floats; past this the ring is shorter. */
  ringMiB: 128,
  /** Slices remembered: the oldest let go once they are out of the ring and past this many. */
  slices: 64,
} as const;

/** The longest ring that fits `SAMPLER_BOUNDS.ringMiB` at a rate and a count of channels, at most `seconds`. */
export function ringSeconds(seconds: number, rate: number, channels: number): number {
  const fits = Math.floor((SAMPLER_BOUNDS.ringMiB * 2 ** 20) / (rate * Math.max(1, channels) * 4));
  return Math.max(5, Math.min(seconds, fits));
}

interface Writing {
  readonly take: number;
  readonly from: number;
  readonly trigger: number;
  readonly direct: boolean;
  /** The next frame to write. */
  at: number;
  /** Where it ends, once its last slice has: that slice's end and the margin. */
  until?: number;
  why: 'release' | 'length' | 'disarm';
  readonly cuts: number[];
  readonly slices: Set<number>;
}

export class Sampler {
  readonly ring: RollingBuffer;
  readonly rate: number;
  private readonly spot: TakeMachine;
  private settings: TakeSettings;
  mode: SamplerMode = 'preview';
  /** Holding the ring: what comes in passes it by (decision 110). */
  paused = false;
  /** Frames of margin either side of an armed slice and of a slice kept by hand. */
  margin: number;
  readonly slices: SliceSeen[] = [];
  private writing: Writing | undefined;
  private takes = 0;
  private ids = 0;

  constructor(rate: number, channels: number, settings: TakeSettings, o: { readonly seconds?: number; readonly marginMs?: number } = {}) {
    this.rate = rate;
    this.ring = new RollingBuffer(rate, channels, ringSeconds(o.seconds ?? ROLLING_DEFAULTS.seconds, rate, channels));
    this.settings = settings;
    this.spot = new TakeMachine(rate, channels, settings);
    this.margin = Math.round(((o.marginMs ?? ROLLING_DEFAULTS.margin) / 1000) * rate);
  }

  set(settings: TakeSettings): void {
    this.settings = settings;
    this.spot.set(settings);
  }

  setMargin(ms: number): void {
    this.margin = Math.round((ms / 1000) * this.rate);
  }

  /** The take being written, if any: its number and first frame. */
  get current(): { readonly take: number; readonly from: number; readonly direct: boolean } | undefined {
    const w = this.writing;
    return w && { take: w.take, from: w.from, direct: w.direct };
  }

  get state(): TakeState {
    return this.writing ? (this.writing.until === undefined ? 'recording' : 'releasing') : this.spot.state;
  }

  /**
   * Preview, armed or direct, from the next block: a take under way is ended (`disarm`) unless it is armed again; armed
   * with no trigger is direct, as it was (decision 024). Armed while a slice sounds keeps that slice from its start, if
   * the ring still holds it.
   */
  setMode(mode: SamplerMode): SamplerWrite[] {
    const next: SamplerMode = mode === 'armed' && this.settings.trigger === null ? 'direct' : mode;
    if (next !== 'preview') this.paused = false;
    if (next === this.mode && !(next === 'direct' && !this.writing)) return [];
    const writes: SamplerWrite[] = [];
    if (this.writing) this.finish(writes, this.ring.end, 'disarm');
    this.mode = next;
    if (next === 'direct') this.open(writes, this.ring.end, this.ring.end, true);
    else if (next === 'armed') {
      const sounding = this.slices.at(-1);
      if (sounding && sounding.to === undefined) {
        this.open(writes, Math.max(this.ring.start, sounding.from - this.margin), sounding.trigger, false);
        this.claim(sounding);
        this.flush(writes);
      }
    }
    return writes;
  }

  /** The ring held, or let go on: only while previewing, a take under way is never paused. */
  pause(on: boolean): boolean {
    this.paused = on && this.mode === 'preview' && !this.writing;
    return this.paused;
  }

  push(block: readonly Float32Array[]): SamplerStep {
    if (this.paused) return { writes: [], state: this.state, changed: false };
    const writes: SamplerWrite[] = [];
    this.ring.push(block);
    const step = this.spot.push(block);
    let changed = step.events.length > 0;
    for (const e of step.events) {
      if (e.kind === 'start') {
        const s: SliceSeen = { id: ++this.ids, from: Math.max(0, e.from), trigger: e.trigger };
        this.slices.push(s);
        const w = this.writing;
        if (this.mode === 'armed') {
          // a slice inside the last one's tail joins its take; else a take of its own from its margin
          if (w && !w.direct && w.until !== undefined && s.from - this.margin <= w.until) w.until = undefined;
          else if (!w) this.open(writes, Math.max(this.ring.start, s.from - this.margin), e.trigger, false);
          this.claim(s);
        } else if (this.mode === 'direct' && w) {
          if (s.from > w.from) w.cuts.push(s.from - w.from);
          this.claim(s);
        }
      } else {
        let i = this.slices.length - 1;
        while (i >= 0 && this.slices[i]!.to !== undefined) i--;
        if (i >= 0) this.slices[i] = { ...this.slices[i]!, to: e.to };
        const w = this.writing;
        if (this.mode === 'armed' && w && !w.direct) ((w.until = e.to + this.margin), (w.why = e.why === 'length' ? 'length' : 'release'));
      }
    }
    // a direct take ends at its length
    const w = this.writing;
    if (w?.direct) {
      const most = w.from + Math.round(this.settings.length * this.rate);
      if (this.ring.end >= most) ((w.until = most), (w.why = 'length'));
    }
    const before = writes.length;
    this.flush(writes);
    changed ||= writes.length > before && writes.some((x) => x.op !== 'append');
    changed ||= this.forget();
    return { writes, state: this.state, changed };
  }

  /**
   * A slice (or any span) kept by hand while the ring holds it, its margin with it as far as the ring goes: the frames,
   * or why not. An open slice is kept to now.
   */
  hand(from: number, to: number | undefined): { readonly from: number; readonly data: Float32Array[] } | { readonly problem: string } {
    const a = Math.max(this.ring.start, from - this.margin);
    const b = Math.min(this.ring.end, (to ?? this.ring.end) + this.margin);
    if (from < this.ring.start) return { problem: 'it has left the rolling buffer' };
    const data = this.ring.read(a, b);
    return data && b > a ? { from: a, data } : { problem: 'nothing of it is held' };
  }

  /** Marks a slice as kept by hand in take `take`. */
  keptByHand(id: number, take: number): void {
    const i = this.slices.findIndex((s) => s.id === id);
    if (i >= 0) this.slices[i] = { ...this.slices[i]!, take };
  }

  /** A take's number for a slice kept by hand. */
  nextTake(): number {
    return ++this.takes;
  }

  private preRoll(): number {
    return Math.round((this.settings.preRoll / 1000) * this.rate);
  }

  private claim(s: SliceSeen): void {
    const w = this.writing!;
    w.slices.add(s.id);
    const i = this.slices.findIndex((x) => x.id === s.id);
    this.slices[i] = { ...s, take: w.take };
  }

  private open(writes: SamplerWrite[], from: number, trigger: number, direct: boolean): void {
    const take = ++this.takes;
    this.writing = { take, from, trigger, direct, at: from, why: 'disarm', cuts: [], slices: new Set() };
    writes.push({ op: 'open', take, from, trigger, direct });
  }

  /** What the ring holds of the take under way, written; the take closed where it ends. */
  private flush(writes: SamplerWrite[]): void {
    const w = this.writing;
    if (!w) return;
    const to = Math.min(this.ring.end, w.until ?? this.ring.end);
    if (to > w.at) {
      // a block is far shorter than the ring, so what is unwritten is always held
      const data = this.ring.read(Math.max(w.at, this.ring.start), to);
      if (data) writes.push({ op: 'append', take: w.take, data });
      w.at = to;
    }
    // armed, a take closes only once no slice can still start whose margin would reach back into it: a margin and a
    // pre-roll past its end; a direct take, or one disarmed, at once
    const settled = w.direct || this.mode !== 'armed' || w.why === 'disarm' || this.ring.end >= (w.until ?? Infinity) + this.margin + this.preRoll();
    if (w.until !== undefined && w.at >= w.until && settled) {
      this.writing = undefined;
      writes.push({ op: 'close', take: w.take, to: w.at, why: w.why, cuts: [...w.cuts] });
      // armed with no more to keep, or a direct take done: back to previewing after a direct one
      if (w.direct) this.mode = 'preview';
    }
  }

  private finish(writes: SamplerWrite[], at: number, why: 'disarm'): void {
    const w = this.writing!;
    w.until = Math.min(at, w.until ?? at);
    w.why = why;
    this.flush(writes);
    if (this.writing) {
      this.writing = undefined;
      writes.push({ op: 'close', take: w.take, to: w.at, why, cuts: [...w.cuts] });
    }
  }

  /** Slices out of the ring and past the most remembered let go; whether any were. */
  private forget(): boolean {
    let gone = false;
    while (this.slices.length > SAMPLER_BOUNDS.slices && (this.slices[0]!.to ?? Infinity) < this.ring.start) (this.slices.shift(), (gone = true));
    return gone;
  }
}
