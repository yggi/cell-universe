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
import type { Held, Kept, Link, ReadOptions, Standing } from './driver';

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

/**
 * A slot as a sampler's listing names it, before its audio is pulled: what decides whether the library already keeps it.
 * `crc` is the device's own checksum of the slot, where it gives one; `frames`, `channels` and `bits` its audio's shape.
 */
export interface Listed {
  readonly slot: string;
  readonly name?: string;
  readonly crc?: string;
  readonly frames?: number;
  readonly channels?: number;
  readonly bits?: number;
}

/**
 * What the library kept of a listed slot, where it is unchanged: the same checksum as when it was kept, or, where either
 * is unknown, the same name, frames, channels and bits. Every sampler's read decides alike (decision 047).
 */
export function keptAs(listed: Listed, kept: ReadonlyMap<string, Kept>): Kept | undefined {
  const k = kept.get(listed.slot);
  if (!k) return undefined;
  const channels = listed.channels ?? 1;
  if (k.crc !== undefined && listed.crc !== undefined) return k.crc === listed.crc && (k.channels ?? 1) === channels ? k : undefined;
  return k.name === listed.name && k.frames === listed.frames && (k.channels ?? 1) === channels && (k.bits ?? 16) === (listed.bits ?? 16) ? k : undefined;
}

/** What a sampler's pull came to: each slot's audio pulled, and what could not be, in words. */
export interface Pulled {
  readonly held: readonly Held[];
  readonly problems: readonly string[];
}

/**
 * The shared half of every sampler's read (decision 047): the slots listed, those the library keeps unchanged left alone,
 * each other pulled by the driver's own `pull` (its protocol, its file), its progress said, stopped between slots when
 * asked. A `pull` gives the slot's audio, or a problem in words.
 */
export async function pullSlots<L extends Listed>(listed: readonly L[], options: ReadOptions, pull: (slot: L) => Promise<Held | string>): Promise<Pulled> {
  const kept = new Map((options.kept ?? []).map((k) => [k.slot, k]));
  const toPull = listed.filter((s) => !keptAs(s, kept));
  const held: Held[] = [];
  const problems: string[] = [];
  const said = (s: L) => (s.name ? `${s.slot} ${s.name}` : s.slot);
  for (const [i, s] of toPull.entries()) {
    if (options.signal?.aborted) break;
    options.onProgress?.({ phase: 'pulling', done: i, total: toPull.length, current: said(s) });
    const got = await pull(s);
    if (typeof got === 'string') problems.push(`slot ${s.slot}: ${got}`);
    else held.push(got);
    options.onProgress?.({ phase: 'pulling', done: i + 1, total: toPull.length, current: said(s) });
  }
  return { held, problems };
}

/**
 * Every slot listed as a placement: its name, its checksum, and the item the library keeps where unchanged; with `only`,
 * the slots not asked for as the last snapshot placed them (`mergePlacements`).
 */
export function slotPlacements(all: readonly Listed[], options: ReadOptions): Placement[] {
  const kept = new Map((options.kept ?? []).map((k) => [k.slot, k]));
  const read: Placement[] = all.map((s) => {
    const k = keptAs(s, kept);
    return { slot: s.slot, ...(s.name ? { name: s.name } : {}), ...(k ? { item: k.item } : {}), ...(s.crc ? { crc: s.crc } : {}) };
  });
  return options.only ? mergePlacements(read, new Set(options.only), options.placed ?? []) : read;
}
