/**
 * How a step sequencer is played (the family's `sequencer` contract, yggi/music-commons contracts/sequencer, version 1):
 * told the keys held and each tick of a clock, 24 a quarter note, it says whether the pattern is heard there, how far
 * into the pattern that is and the key it is over. microcell's processors keep the same rules. Pure.
 */

/** What plays it: the transport, the transport heard only while a key is held, or the keys, each from its first step. */
export const RUNS = ['transport', 'gate', 'trigger'] as const;
export type Run = (typeof RUNS)[number];
/** When the key struck last of those held transposes it: never, or on the next beat, bar or lap of the pattern. */
export const TRANSPOSES = ['off', 'beat', 'bar', 'loop'] as const;
export type Transpose = (typeof TRANSPOSES)[number];

export interface PlayedBy {
  readonly run: Run;
  readonly transpose: Transpose;
}
/** As a device's sequencer starts: the keys play it and move it. */
export const PLAYED_BY: PlayedBy = { run: 'trigger', transpose: 'beat' };

/** The switches as a stage's values set them; the rest as a sequencer starts. */
export const playedByOf = (values: Readonly<Record<string, unknown>> | undefined): PlayedBy => ({
  run: RUNS.find((r) => r === values?.run) ?? PLAYED_BY.run,
  transpose: TRANSPOSES.find((t) => t === values?.transpose) ?? PLAYED_BY.transpose,
});

/** In ticks: a beat, the grid a pattern is started on, how long its first notes take to be ready, and how close keys are one chord. */
export const BEAT = 24;
const GRID = 6;
const LEAD = 2;
const TOGETHER = 3;

/** What the pattern, written over C4, is over: a MIDI key and its velocity (1 to 127). */
export interface Over {
  readonly key: number;
  readonly velocity: number;
}
/** Where no key says. */
const REST: Over = { key: 60, velocity: 100 };

/** Where the pattern is at a tick: how many ticks from its first step, and what it is over. */
export interface Heard {
  readonly place: number;
  readonly over: Over;
}

export class PlayRules {
  #by: PlayedBy;
  /** How many ticks the pattern takes to come round. */
  #loop: number;
  #held: Over[] = [];
  /** The last tick told; -1 before the clock's first. */
  #last = -1;
  #top = 0;
  #over = REST;
  /** Nothing was heard before the next tick: what it is over is taken there. */
  #opens = false;

  constructor(by: PlayedBy, loop: number) {
    this.#by = by;
    this.#loop = loop;
  }

  get played(): boolean {
    return this.#by.run === 'transport' || this.#held.length > 0;
  }
  /** Whether keys are held that start a clock that stands. */
  get starts(): boolean {
    return this.#by.run === 'trigger' && this.#held.length > 0;
  }

  /** A switch turned, or a pattern of another length, from the next tick on. */
  set(by: PlayedBy, loop = this.#loop): void {
    const was = this.played;
    if (by.run !== this.#by.run && by.run !== 'trigger') this.#top = 0;
    this.#by = by;
    this.#loop = loop;
    this.#opens ||= !was && this.played;
  }

  strike(key: number, velocity: number): void {
    const was = this.played;
    const first = !this.#held.length;
    this.#held = [...this.#held.filter((k) => k.key !== key), { key, velocity }];
    const n = this.#last;
    if (this.#by.run === 'trigger' && (first || n < 0 || n - this.#top >= TOGETHER)) this.#top = n < 0 ? 0 : Math.ceil((n + LEAD) / GRID) * GRID;
    this.#opens ||= !was && this.played;
  }

  letGo(key: number): void {
    this.#held = this.#held.filter((k) => k.key !== key);
  }

  /** The clock stopped, or another in its place: its next tick is this one, 0 where it starts; keys held start the pattern anew there. */
  from(tick = 0): void {
    this.#last = tick - 1;
    this.#top = tick && this.starts ? Math.ceil((tick - 1 + LEAD) / GRID) * GRID : 0;
    this.#opens = true;
  }

  /** The clock's next tick, one after the last; null where nothing starts there. */
  tick(): Heard | null {
    const place = ++this.#last - this.#top;
    if (place < 0) return null;
    const { transpose } = this.#by;
    if (transpose === 'off') this.#over = REST;
    else if (this.#opens || place % (transpose === 'beat' ? BEAT : transpose === 'bar' ? 4 * BEAT : this.#loop) === 0) this.#over = this.#held.at(-1) ?? REST;
    this.#opens = false;
    return this.played ? { place, over: this.#over } : null;
  }
}
