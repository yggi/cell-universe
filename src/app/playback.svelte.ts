// The app's one playback (decision 067): whatever plays (a recording, a score through a target, a cells piece rendered,
// a slot on a device's own speaker, a performance) is one thing at a time, said here by what it is and where it goes, its
// readhead read from it, looping as the person says; starting another stops it. The players (audio.ts, player.ts,
// a driver's slot) begin here; the transport in the shell's bar, a page's blocks and the agent read it. The loop is
// what plays' own: each sound begins looping or not as its player says, and the transport's loop turns only it.

import type { TransposeMode } from '../core';

/** What a player hands over while it plays. */
export interface Handle {
  stop(): void;
  /** Seconds from its start, as it plays (a loop's lap folded back by `playback.at`); undefined while it waits to start. */
  at(): number | undefined;
  /** Its length in seconds, a lap's when it loops; 0 where it isn't known (a slot on a device). */
  readonly seconds: number;
  /** Settles once it ends by itself or is stopped. */
  readonly ended: Promise<void>;
  /** Looping turned on or off while it plays, where the player can. */
  loop?(on: boolean): void;
  /** Its speed moved to `rate` times the speed it began at, where the player can (decision 106): whether it moved. */
  retempo?(rate: number, from?: number): boolean;
  /** Its pitched parts moved by semitones while it plays, where the player can (decision 160). */
  transpose?(by: number, mode: TransposeMode): { readonly from: number; readonly inMs: number; readonly backInMs?: number };
}

/** What plays now, as the transport says it. */
export interface Now {
  /** Who started it: a page's name, or a player's own key, so a button knows its sound is the one playing. */
  readonly key: string;
  readonly title: string;
  /** Where it is heard: a target's label (a synth's channel, an instrument of cells'), this browser's output, a device. */
  readonly through?: string;
  /** The page it plays, where there is one, so the transport links to it. */
  readonly page?: string;
  readonly kind: 'recording' | 'notes' | 'render' | 'slot' | 'performance';
  readonly seconds: number;
  /** What `at` adds: where its first second lies in what it plays (a region of a recording). */
  readonly from: number;
}

class Playback {
  now = $state<Now | null>(null);
  /** Whether what plays now comes round at its end: its own, never carried over to what plays next. */
  loop = $state(false);
  /** What is being prepared to play (a render in cells' worker): its key, so its button says so. */
  preparing = $state<string | null>(null);
  #handle: Handle | null = null;
  /** How often Stop was pressed: what is still finding its voices, not yet said to prepare, sees it was meant too (#417). */
  stops = 0;

  /** A player's sound made the one playing: what played before is stopped. */
  begin(now: Omit<Now, 'from'> & { readonly from?: number }, handle: Handle, loop = false): void {
    const was = this.#handle;
    this.#handle = handle;
    if (was && was !== handle) was.stop();
    this.preparing = null;
    this.now = { from: 0, ...now };
    this.loop = loop;
    void handle.ended.then(() => {
      if (this.#handle !== handle) return;
      this.#handle = null;
      this.now = null;
      this.loop = false;
    });
  }

  /** Whether this key's sound plays now. */
  playing(key: string): boolean {
    return this.now?.key === key;
  }

  /** Whatever plays, stopped. */
  stop(): void {
    this.stops++;
    const h = this.#handle;
    this.#handle = null;
    this.now = null;
    this.preparing = null;
    this.loop = false;
    h?.stop();
  }

  /** The readhead: seconds into what plays (a lap's, looping), plus where it starts; undefined when nothing plays yet. */
  at(): number | undefined {
    const h = this.#handle;
    const now = this.now;
    if (!h || !now) return undefined;
    const t = h.at();
    if (t === undefined || t < 0) return undefined;
    const lap = now.seconds > 0 && this.loop ? t % now.seconds : t;
    return now.from + lap;
  }

  /** How far through it is, 0 to 1; undefined where its length isn't known. */
  fraction(): number | undefined {
    const now = this.now;
    const t = this.at();
    if (!now || t === undefined || !(now.seconds > 0)) return undefined;
    return Math.max(0, Math.min(1, (t - now.from) / now.seconds));
  }

  /** What plays under this key moved to `rate` times the speed it began at (decision 106): whether it moved. */
  retempo(key: string, rate: number, from?: number): boolean {
    return this.playing(key) && !!this.#handle?.retempo?.(rate, from);
  }

  /** What plays under this key transposed as it plays (decision 160): when that is heard, or nothing where it can't be. */
  transpose(key: string, by: number, mode: TransposeMode): { readonly from: number; readonly inMs: number; readonly backInMs?: number } | undefined {
    return this.playing(key) ? this.#handle?.transpose?.(by, mode) : undefined;
  }

  /** What plays now looped or not; nothing while nothing plays. */
  setLoop(on: boolean): void {
    if (!this.#handle) return;
    this.loop = on;
    this.#handle?.loop?.(on);
  }

  /** Something about to play, being made (a render): said on its button and in the bar until it begins or fails. */
  prepare(key: string | null): void {
    this.preparing = key;
  }
}

export const playback = new Playback();
