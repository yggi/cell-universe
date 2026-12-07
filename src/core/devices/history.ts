/**
 * A device's history, from its snapshots (decision 087, cell-universe#60). A snapshot is what a device held over a span:
 * from when it was first seen so (`taken`) to when it was last seen unchanged (`until`). What it holds is its facts, its
 * slots' placements and its parameters' values as the device's state knew them (decision 074). A snapshot that holds what
 * the one before held only moves that one's `until`; one that differs starts a new span, and what changed between two
 * spans is the device's timeline. Pure: the app writes the pages and draws the timeline.
 */
import type { BundlePage, LibraryPage, Placement } from '../format/library';
import { isSnapshot } from '../format/library';
import type { YamlValue } from '../format/yaml';
import { valueWords, type DeviceParameter } from './state';

/** What a device held at a time: its facts by label, its placements by slot, its parameters' values by id. */
export interface Holds {
  readonly facts: Readonly<Record<string, string>>;
  readonly placements: readonly Placement[];
  readonly parameters: Readonly<Record<string, number>>;
}

/** One thing that changed between two spans; `was` or `now` absent where it wasn't there or isn't known. */
export type HeldChange =
  | { readonly kind: 'slot'; readonly slot: string; readonly was?: Placement; readonly now?: Placement }
  | { readonly kind: 'fact'; readonly label: string; readonly was?: string; readonly now?: string }
  | { readonly kind: 'parameter'; readonly id: string; readonly was?: number; readonly now: number };

/** A span of a device's history: a snapshot, when it began and was last seen so, and what changed from the span before. */
export interface Span {
  readonly snapshot: string;
  readonly from: string;
  readonly until: string;
  readonly held: Holds;
  /** What changed from the span before; empty for the first. */
  readonly changes: readonly HeldChange[];
}

export type Snapshot = BundlePage & { readonly device: string; readonly taken: string };

const text = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v));

/** What a snapshot says its device held. */
export function holdsOf(snapshot: BundlePage): Holds {
  const facts = snapshot.meta.facts && typeof snapshot.meta.facts === 'object' ? (snapshot.meta.facts as Record<string, unknown>) : {};
  return {
    facts: Object.fromEntries(Object.entries(facts).map(([k, v]) => [k, text(v)])),
    placements: snapshot.placements,
    parameters: snapshot.parameters ?? {},
  };
}

const samePlacement = (a: Placement, b: Placement): boolean =>
  a.slot === b.slot && (a.item ?? '') === (b.item ?? '') && (a.name ?? '') === (b.name ?? '') && (a.crc ?? '') === (b.crc ?? '');

/**
 * What changed from `was` to `now`: slots added, taken away or holding another thing; facts said otherwise; parameters
 * known to be otherwise. A parameter no longer known is no change: unknown is not a value (decision 074).
 */
export function changesBetween(was: Holds, now: Holds): HeldChange[] {
  const out: HeldChange[] = [];
  const before = new Map(was.placements.map((p) => [p.slot, p]));
  const after = new Map(now.placements.map((p) => [p.slot, p]));
  for (const slot of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(slot);
    const b = after.get(slot);
    if (a && b && samePlacement(a, b)) continue;
    out.push({ kind: 'slot', slot, ...(a ? { was: a } : {}), ...(b ? { now: b } : {}) });
  }
  for (const label of new Set([...Object.keys(was.facts), ...Object.keys(now.facts)])) {
    const a = was.facts[label];
    const b = now.facts[label];
    if (a !== b) out.push({ kind: 'fact', label, ...(a !== undefined ? { was: a } : {}), ...(b !== undefined ? { now: b } : {}) });
  }
  for (const [id, value] of Object.entries(now.parameters)) {
    const a = was.parameters[id];
    if (a !== value) out.push({ kind: 'parameter', id, ...(a !== undefined ? { was: a } : {}), now: value });
  }
  return out;
}

/** Whether a device holds what a snapshot said it held. */
export const holdsTheSame = (was: Holds, now: Holds): boolean => changesBetween(was, now).length === 0;

/** A device's snapshots, the oldest first. */
export const snapshotsOf = (device: string, pages: Iterable<LibraryPage>): Snapshot[] =>
  [...pages].filter((p): p is Snapshot => isSnapshot(p) && p.device === device).sort((a, b) => a.taken.localeCompare(b.taken));

/** A device's history as spans, the newest first, each with what changed from the one before. */
export function historyOf(snapshots: readonly Snapshot[]): Span[] {
  const ordered = [...snapshots].sort((a, b) => a.taken.localeCompare(b.taken));
  const spans: Span[] = [];
  let before: Holds | undefined;
  for (const s of ordered) {
    const held = holdsOf(s);
    spans.push({ snapshot: s.name, from: s.taken, until: s.until ?? s.taken, held, changes: before ? changesBetween(before, held) : [] });
    before = held;
  }
  return spans.reverse();
}

/** A snapshot's `parameters` as frontmatter: each known value by id, in id order. */
export const parametersFrontmatter = (values: Readonly<Record<string, number>>): { [key: string]: YamlValue } =>
  Object.fromEntries(
    Object.keys(values)
      .sort()
      .map((k) => [k, values[k]!]),
  );

/** A change in words: a slot's, a fact's or a parameter's, the parameter by its name and its values as its domain says them. */
export function changeWords(change: HeldChange, parameters: readonly DeviceParameter[]): string {
  const of = (p: Placement | undefined) => p?.name ?? (p?.item ? p.item.slice(7, 15) : 'something');
  if (change.kind === 'slot') {
    if (!change.was) return `${change.slot}: ${of(change.now)} put in`;
    if (!change.now) return `${change.slot}: ${of(change.was)} taken out`;
    return `${change.slot}: ${of(change.was)} → ${of(change.now)}`;
  }
  if (change.kind === 'fact') return `${change.label}: ${change.was ?? 'not said'} → ${change.now ?? 'not said'}`;
  const p = parameters.find((x) => x.id === change.id);
  const words = (v: number) => (p ? valueWords(p, v) : String(v));
  return `${p?.name ?? change.id}: ${change.was !== undefined ? `${words(change.was)} → ` : ''}${words(change.now)}`;
}
