// What passes on each MIDI port just now, for a device's icon (cell-universe#60): the note last played or heard, lit for a
// moment, and whether anything else (a control, a program) passed. Followed from the MIDI log's tap (decision 027), both
// ways, by port id; the clock's ticks and active sensing are left out, so a running clock doesn't keep an icon lit.
import { SvelteMap } from 'svelte/reactivity';
import type { Tapped } from '../web/local/midi';
import { devices } from './devices.svelte';

const LIT_MS = 180;

export interface Passing {
  /** The note played or heard, while it is lit. */
  readonly note?: number;
  /** Which way it went. */
  readonly dir: 'tx' | 'rx';
}

class Activity {
  #now = new SvelteMap<string, Passing>();
  #timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor() {
    $effect.root(() => {
      $effect(() => {
        const midi = devices.midi;
        return midi ? devices.tap((m) => this.#take(m)) : undefined;
      });
    });
  }

  /** What passes now on any of these ports, by id. */
  on(ids: readonly (string | undefined)[]): Passing | undefined {
    for (const id of ids) {
      const p = id && this.#now.get(id);
      if (p) return p;
    }
    return undefined;
  }

  #take(m: Tapped): void {
    const status = m.data[0] ?? 0;
    if (status >= 0xf8) return;
    const type = status & 0xf0;
    const on = type === 0x90 && (m.data[2] ?? 0) > 0;
    if (type === 0x80 || (type === 0x90 && !on)) return;
    this.#now.set(m.id, { dir: m.dir, ...(on ? { note: m.data[1]! } : {}) });
    clearTimeout(this.#timers.get(m.id));
    this.#timers.set(
      m.id,
      setTimeout(() => this.#now.delete(m.id), LIT_MS),
    );
  }
}

export const activity = new Activity();
