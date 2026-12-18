// What passes on each MIDI port, each way, for the MIDI tab's overview (decision 096): a tally per port and way
// (`src/core/midi/tally.ts`) fed from the log's tap, read by a device as its ports merged. It only listens. The view is
// told at most every `FRAME_MS`, and `now` moves while something watches, so a light fades without a message.
import { mergeWays, NO_TRAFFIC, WayTallier, type Found, type WayTally } from '../core';
import { devices } from './devices.svelte';

const FRAME_MS = 50;
const NOW_MS = 200;

export interface DeviceTraffic {
  readonly rx: WayTally;
  readonly tx: WayTally;
}

class Traffic {
  /** Moves when a tally changed, or time passed while watched: what reads `of` follows it. */
  now = $state(0);
  #tallies = new Map<string, WayTallier>();
  #due: ReturnType<typeof setTimeout> | undefined;
  #watchers = 0;
  #tick: ReturnType<typeof setInterval> | undefined;

  constructor() {
    $effect.root(() => {
      $effect(() => {
        const midi = devices.midi;
        return midi
          ? devices.tap((m) => {
              const key = `${m.dir}|${m.id}`;
              let t = this.#tallies.get(key);
              if (!t) this.#tallies.set(key, (t = new WayTallier()));
              t.take(m.data, m.time);
              this.#soon();
            })
          : undefined;
      });
    });
  }

  #soon(): void {
    if (this.#due || !this.#watchers) return;
    this.#due = setTimeout(() => {
      this.#due = undefined;
      this.now = performance.now();
    }, FRAME_MS);
  }

  /** Followed while the returned function hasn't been called: `now` moves on its own then. */
  watch(): () => void {
    if (this.#watchers++ === 0) {
      this.now = performance.now();
      this.#tick = setInterval(() => (this.now = performance.now()), NOW_MS);
    }
    let done = false;
    return () => {
      if (done) return;
      done = true;
      if (--this.#watchers === 0) clearInterval(this.#tick);
    };
  }

  /** A device's traffic both ways, its ports' merged: what it sends (rx, heard here) and what it is sent (tx). */
  of(found: Found): DeviceTraffic {
    const now = this.now;
    const way = (dir: 'rx' | 'tx', ids: readonly (string | undefined)[]) =>
      ids.reduce<WayTally>((sum, id) => {
        const t = id ? this.#tallies.get(`${dir}|${id}`) : undefined;
        return t ? (sum === NO_TRAFFIC ? t.state(now) : mergeWays(sum, t.state(now))) : sum;
      }, NO_TRAFFIC);
    const others = found.others ?? [];
    return {
      rx: way('rx', [found.input?.id, ...others.map((o) => o.input?.id)]),
      tx: way('tx', [found.output?.id, ...others.map((o) => o.output?.id)]),
    };
  }
}

export const traffic = new Traffic();
