// The lamps the person has looked at (decision 089): one asking to look pulses until acknowledged, then stands steady
// until what it says changes. Kept for the session alone; a warning is never acknowledged away, only fixed.
import type { Lamp } from './contrib';

const keyOf = (l: Lamp) => `${l.id}:${l.value ?? ''}`;

class Seen {
  #keys = $state.raw<ReadonlySet<string>>(new Set());
  seen(l: Lamp): boolean {
    return this.#keys.has(keyOf(l));
  }
  /** Whether any of these asks to be looked at still. */
  waiting(ls: readonly Lamp[]): boolean {
    return ls.some((l) => l.state === 'look' && !this.seen(l));
  }
  acknowledge(ls: readonly Lamp[]): void {
    this.#keys = new Set([...this.#keys, ...ls.filter((l) => l.state === 'look').map(keyOf)]);
  }
}

export const seenLamps = new Seen();
