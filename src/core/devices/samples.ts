/**
 * A sampler's samples, as a driver declares them (decision 047): where they sit (its slots), how they come into the
 * library and how they go back, each a route with its standing, and whether a slot can be heard on the device's own
 * speaker. One description for every sampler, so the app's pull, list and stop, its slots, its "hear as" and its "save
 * for" are each written once, for any driver that declares them.
 *
 * A route is `link` (this app over the device's MIDI, by the driver's read), `file` (a file this app builds or reads, the
 * vendor's tool between it and the device) or `vendor` (the vendor's tool alone, from the library's files as they are).
 * Nothing here writes a device: a `link` send waits for decision 004's tier, a trace of the vendor's own tool replayed.
 */
import type { Placement } from '../format/library';
import type { Link, Standing } from './driver';

export interface SampleRoute {
  readonly via: 'link' | 'file' | 'vendor';
  /** How, in words: the commands, the file, the vendor's tool. */
  readonly how: string;
  readonly standing: Standing;
}

export interface SampleStore {
  /** Its slots, first to last, each named as the device shows it. */
  readonly slots: { readonly first: number; readonly last: number; readonly digits: number };
  /** How its samples come into the library. */
  readonly pull: SampleRoute;
  /** How samples from the library reach it. */
  readonly send: SampleRoute;
  /**
   * A slot played on the device's own speaker, a read that writes nothing; a problem in words, or null when it plays.
   * Absent when the device documents no way to.
   */
  readonly audition?: (link: Link, slot: string) => Promise<string | null>;
  /** What `audition` started on a slot, stopped. */
  readonly silence?: (link: Link, slot: string) => Promise<void>;
}

/** A slot's name as the device shows it: `001` for 1 with three digits. */
export const slotName = (store: SampleStore, n: number): string => String(n).padStart(store.slots.digits, '0');

/** Whether a slot's name is one of the store's. */
export function isSlot(store: SampleStore, slot: string): boolean {
  if (!/^\d+$/.test(slot) || slot.length !== store.slots.digits) return false;
  const n = Number(slot);
  return n >= store.slots.first && n <= store.slots.last;
}

/**
 * The placements of a read that named only some slots (`ReadOptions.only`): those slots as read now, every other slot
 * still listed as the last snapshot placed it (its name, its item, its checksum), and a slot no longer listed dropped.
 */
export function mergePlacements(read: readonly Placement[], only: ReadonlySet<string>, before: readonly Placement[]): Placement[] {
  const was = new Map(before.map((p) => [p.slot, p]));
  return read.map((p) => (only.has(p.slot) ? p : (was.get(p.slot) ?? p)));
}
