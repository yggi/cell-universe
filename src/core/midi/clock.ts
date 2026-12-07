/**
 * A MIDI clock followed (the sidebar's MIDI tab, decision 076): what a device sends as its clock, its Start and Stop and where it is, read and
 * never sent. Twenty-four clocks a quarter note give a tempo, Start, Continue and Stop say whether it runs, Song Position
 * where it is, in sixteenths (six clocks each). Times are handed in, in milliseconds, so nothing here keeps time itself.
 */

/** How many intervals between clocks a tempo is read over: two quarter notes. */
const WINDOW = 48;
/** A tempo is said once this many intervals came, so a first jittery few don't show. */
const ENOUGH = 12;
/** A clock silent this long has stopped sending, whatever its Start said. */
export const CLOCK_GONE_MS = 1000;

/** A clock as followed, at a moment. */
export interface ClockState {
  /** Quarter notes a minute, to a tenth, while clocks come; undefined before enough have, or once they stopped. */
  readonly bpm?: number;
  /** Whether it runs: a Start or a Continue since its last Stop. */
  readonly running: boolean;
  /** Where it is, in sixteenths from the song's start, once a Start or a Song Position said; counted on by clocks while it runs. */
  readonly position?: number;
  /** When it last sent anything this follows, in ms. */
  readonly at: number;
  /**
   * Its grid while it runs and its tempo is known (decision 079): when its tick 0 fell, in ms, so a note can be placed
   * on its beat; tick 0 is where it last started, or where its last Song Position put it.
   */
  readonly origin?: number;
}

export class ClockFollower {
  #times: number[] = [];
  #running = false;
  #position: number | undefined;
  #ticks = 0;
  #at = 0;
  /** Ticks since tick 0 of the place (a Start, or a Song Position's), and when the last one came. */
  #count = 0;
  #lastTick: number | undefined;

  /** A message heard at a time: whether it was one this follows (a clock, Start, Continue, Stop, Song Position). */
  take(data: ArrayLike<number>, time: number): boolean {
    const status = data[0];
    if (status === 0xf8) {
      this.#times.push(time);
      if (this.#running) {
        this.#count++;
        this.#lastTick = time;
      }
      if (this.#times.length > WINDOW + 1) this.#times.shift();
      if (this.#running && this.#position !== undefined && ++this.#ticks === 6) {
        this.#ticks = 0;
        this.#position++;
      }
    } else if (status === 0xfa) {
      this.#running = true;
      this.#position = 0;
      this.#ticks = 0;
      this.#count = -1;
      this.#lastTick = undefined;
    } else if (status === 0xfb) {
      this.#running = true;
    } else if (status === 0xfc) {
      this.#running = false;
    } else if (status === 0xf2 && data.length >= 3) {
      this.#position = (data[1]! & 0x7f) | ((data[2]! & 0x7f) << 7);
      this.#ticks = 0;
      this.#count = this.#position * 6 - 1;
      this.#lastTick = undefined;
    } else return false;
    this.#at = time;
    return true;
  }

  /** What it is at `now`: a clock silent past `CLOCK_GONE_MS` has no tempo, and its intervals are forgotten. */
  state(now: number): ClockState {
    const lastClock = this.#times[this.#times.length - 1];
    if (lastClock !== undefined && now - lastClock > CLOCK_GONE_MS) this.#times = [];
    const base = { running: this.#running, at: this.#at, ...(this.#position !== undefined ? { position: this.#position } : {}) };
    const bpm = tempoOf(this.#times);
    if (bpm === undefined) return base;
    // the first clock after a Start is tick 0 (MIDI's), so its time less the ticks counted since is where tick 0 fell
    const origin = this.#running && this.#lastTick !== undefined && this.#count >= 0 ? this.#lastTick - (this.#count * 60_000) / (24 * bpm) : undefined;
    return { ...base, bpm, ...(origin !== undefined ? { origin } : {}) };
  }
}

/** The tempo clocks at these times give, by the median interval so a late one doesn't swing it; undefined under `ENOUGH`. */
export function tempoOf(times: readonly number[]): number | undefined {
  if (times.length <= ENOUGH) return undefined;
  const gaps = times
    .slice(1)
    .map((t, i) => t - times[i]!)
    .sort((a, b) => a - b);
  const mid = gaps[gaps.length >> 1]!;
  return mid > 0 ? Math.round((60_000 / (24 * mid)) * 10) / 10 : undefined;
}

/** A position in sixteenths as bars, beats and sixteenths in 4/4, each from 1: `3.2.4`. */
export const positionText = (sixteenths: number): string => `${Math.floor(sixteenths / 16) + 1}.${(Math.floor(sixteenths / 4) % 4) + 1}.${(sixteenths % 4) + 1}`;
