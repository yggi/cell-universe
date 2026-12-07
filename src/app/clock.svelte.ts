// The MIDI clocks heard (decision 076): each input's clock, Start, Stop and place followed by core's `ClockFollower`, read while
// something watches (the MIDI tab) and said four times a second. It only listens: nothing here sends a clock or a Start.
import { ClockFollower, type ClockState } from '../core';
import type { Tapped } from '../web/local/midi';
import { devices } from './devices.svelte';

/** A clock heard on an input port. */
export interface HeardClock extends ClockState {
  readonly port: string;
}

const SAY_MS = 250;

class Clocks {
  heard = $state.raw<readonly HeardClock[]>([]);
  #followers = new Map<string, ClockFollower>();
  #watchers = 0;
  #untap: (() => void) | null = null;
  #tick: ReturnType<typeof setInterval> | undefined;

  /** Followed while the returned function hasn't been called; the first watcher starts listening, the last stops it. */
  watch(): () => void {
    if (this.#watchers++ === 0) this.#start();
    let done = false;
    return () => {
      if (done) return;
      done = true;
      if (--this.#watchers === 0) this.#stop();
    };
  }

  #start(): void {
    const midi = devices.midi;
    if (!midi) return;
    this.#untap = midi.tap((m) => this.#take(m));
    this.#tick = setInterval(() => this.#say(), SAY_MS);
  }

  #stop(): void {
    this.#untap?.();
    this.#untap = null;
    clearInterval(this.#tick);
    this.#tick = undefined;
  }

  #take(m: Tapped): void {
    if (m.dir !== 'rx' || m.data[0]! < 0xf0) return;
    let f = this.#followers.get(m.port);
    if (!f) {
      f = new ClockFollower();
      if (!f.take(m.data, m.time)) return;
      this.#followers.set(m.port, f);
      return;
    }
    f.take(m.data, m.time);
  }

  #say(): void {
    const now = performance.now();
    this.heard = [...this.#followers].map(([port, f]) => ({ port, ...f.state(now) }));
  }
}

export const clocks = new Clocks();
