// A sequencer of cells played live by the keys it takes (the family's rules, `../core/perform/play-rules.ts`): in time
// with the transport while a play runs, else, where its keys start it, on a clock of its own from the first of them. Its
// notes are handed on a little ahead, each with its time, to whatever plays them: a device, or an instrument of cells.
import type { Pattern } from '../core/cells/sequencer';
import { PlayRules, type PlayedBy } from '../core/perform/play-rules';
import { ownClock, playClock, type PlayClock } from './play-clock';

/** How far ahead notes are handed on, how often the next are looked at, and how soon a clock of its own starts, in ms. */
const AHEAD = 60;
const EVERY = 10;
const STARTS_IN = 40;

/** What plays its notes: a key down at a velocity, or up (velocity 0), at a time of the page's. */
export type PlaysNote = (key: number, velocity: number, ms: number) => void;

export interface SequencerSetting {
  readonly pattern: Pattern;
  readonly by: PlayedBy;
}

/**
 * What takes its keys while they are written into its steps (decision 204): struck, for how many ticks yet the pattern is
 * not to strike the key itself. They move and start nothing then: each is heard as it is struck, the pattern beside it.
 */
export interface TakesKeys {
  strike(key: number, velocity: number): number;
  letGo(key: number): void;
}

export class SequencerRun {
  #set: SequencerSetting;
  #rules: PlayRules;
  /** What takes its keys now, and whether the pattern is heard with the transport beside them. */
  readonly #recording: (() => TakesKeys | undefined) | undefined;
  readonly #beside: boolean;
  #recorded = false;
  /** The keys heard by hand while recorded, and until when the pattern leaves each to the hand. */
  readonly #byHand = new Set<number>();
  readonly #leaves = new Map<number, number>();
  readonly #play: PlaysNote;
  readonly #bpm: () => number;
  readonly #now: () => number;
  #clock: PlayClock | null = null;
  /** Whether the clock is its own, started by its keys. */
  #own = false;
  /** The next tick to be looked at. */
  #next = 0;
  /** What sounds, and when each is let go. */
  readonly #sounding = new Map<number, number>();
  /** When each was struck last: a little ahead of now, it may be yet to come. */
  readonly #struckAt = new Map<number, number>();
  /** Where the pattern was at the ticks looked at last, by when each is heard. */
  #places: { readonly ms: number; readonly place: number | undefined }[] = [];
  readonly #timer: ReturnType<typeof setInterval>;

  constructor(
    set: SequencerSetting,
    play: PlaysNote,
    bpm: () => number = () => 120,
    now: () => number = () => performance.now(),
    /** What takes its keys, asked as it plays; `beside`, its pattern is played by something else then. */
    recording?: { readonly by: () => TakesKeys | undefined; readonly beside?: boolean },
  ) {
    this.#set = set;
    this.#recording = recording?.by;
    this.#beside = recording?.beside ?? false;
    this.#rules = new PlayRules(set.by, set.pattern.loop);
    this.#play = play;
    this.#bpm = bpm;
    this.#now = now;
    this.#timer = setInterval(() => this.#look(), EVERY);
    this.#look();
  }

  /** Its steps drawn on or a switch turned, as it plays. */
  set(set: SequencerSetting): void {
    this.#set = set;
    this.#rules.set(this.#by(), set.pattern.loop);
  }

  /** How it is played: as it is set, but while its keys are written with the transport, over C4. */
  #by(): PlayedBy {
    return this.#recorded ? { run: this.#beside ? 'gate' : 'transport', transpose: 'off' } : this.#set.by;
  }

  /** Recording switched on or off since it was last asked: the keys held until then are held no more. */
  #records(): TakesKeys | undefined {
    const takes = this.#recording?.();
    if (!!takes !== this.#recorded) {
      this.#recorded = !!takes;
      for (const key of [...this.#byHand]) this.#lift(key);
      this.#leaves.clear();
      this.#rules = new PlayRules(this.#by(), this.#set.pattern.loop);
      this.#rules.from(this.#next);
    }
    return takes;
  }

  strike(key: number, velocity: number): void {
    const takes = this.#records();
    if (!takes) this.#rules.strike(key, velocity);
    else {
      const now = this.#now();
      const ticks = takes.strike(key, velocity);
      if (this.#clock) this.#leaves.set(key, now + ticks * (this.#clock.msAt(1) - this.#clock.msAt(0)));
      // (what the pattern has of it sounding ends as the hand strikes it)
      const over = (this.#struckAt.get(key) ?? 0) <= now && this.#sounding.delete(key);
      if (over || this.#byHand.has(key)) this.#play(key, 0, now);
      this.#byHand.add(key);
      this.#play(key, velocity, now);
    }
    this.#look();
  }

  letGo(key: number): void {
    const takes = this.#records();
    if (takes) takes.letGo(key);
    else this.#rules.letGo(key);
    this.#lift(key);
  }

  #lift(key: number): void {
    if (this.#byHand.delete(key)) this.#play(key, 0, this.#now());
  }

  /** How many ticks into its pattern it is heard now; undefined while it is silent. */
  place(): number | undefined {
    const now = this.#now();
    return this.#places.filter((p) => p.ms <= now).at(-1)?.place;
  }

  stop(): void {
    clearInterval(this.#timer);
    for (const key of [...this.#byHand]) this.#lift(key);
    for (const key of this.#sounding.keys()) this.#play(key, 0, this.#now());
    this.#sounding.clear();
    this.#places = [];
  }

  #look(): void {
    const now = this.#now();
    this.#records();
    this.#follow(now);
    const until = now + AHEAD;
    const clock = this.#clock;
    while (clock && clock.msAt(this.#next) < until) {
      const tick = this.#next++;
      const heard = this.#rules.tick();
      // (one looked at late, the page asleep or its thread held: past, and not made up for)
      const ms = clock.msAt(tick);
      this.#places.push({ ms, place: heard?.place });
      if (!heard || ms < now - AHEAD) continue;
      for (const n of this.#set.pattern.notes(heard)) {
        const at = Math.max(now, clock.msAt(tick + n.at));
        if (this.#byHand.has(n.key) || at < (this.#leaves.get(n.key) ?? 0)) continue;
        this.#letGoBefore(at, n.key);
        this.#play(n.key, n.velocity, at);
        this.#struckAt.set(n.key, at);
        this.#sounding.set(n.key, Math.max(at + 5, clock.msAt(tick + n.at + n.dur)));
      }
    }
    this.#letGoBefore(until);
    if (this.#places.length > 64) this.#places = this.#places.slice(-32);
  }

  /** What is let go by then, in order, and a key about to be struck again with it. */
  #letGoBefore(ms: number, again?: number): void {
    const due = [...this.#sounding].map(([key, end]) => [key, key === again ? Math.min(end, ms) : end] as const).filter(([, end]) => end <= ms);
    for (const [key, end] of due.sort((a, b) => a[1] - b[1])) {
      this.#play(key, 0, end);
      this.#sounding.delete(key);
    }
  }

  /** The clock it keeps time by: the transport's while it runs, else its own while its keys start it, else none. */
  #follow(now: number): void {
    const transport = playClock();
    if (transport) {
      if (this.#clock === transport) return;
      this.#clock = transport;
      this.#own = false;
      this.#next = Math.max(0, Math.ceil(transport.tickAt(now)));
      return this.#rules.from(this.#next);
    }
    if (this.#own ? this.#rules.starts : !this.#clock && !this.#rules.starts) return;
    this.#clock = this.#rules.starts ? ownClock(this.#bpm(), now + STARTS_IN) : null;
    this.#own = !!this.#clock;
    this.#next = 0;
    this.#rules.from();
    if (!this.#clock) this.#places.push({ ms: now, place: undefined });
  }
}
