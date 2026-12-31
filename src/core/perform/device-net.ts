/**
 * A device's inside as its net shows it (decision 207): what each cell of its graph says from what is known of the device
 * now, which rows are another by another name, what its places are called, and what the setup has plugged into its jacks.
 * The graph says where; the driver and the values come in; nothing here is drawn or sent. Pure.
 */
import { channelsFor, type Driver } from '../devices/driver';
import { streamKey } from '../devices/jacks';
import { deviceGraph, fixedChannel } from '../devices/graph';
import { programName, valueWords, type DeviceParameter } from '../devices/state';
import { isHost } from '../format/library';
import type { Column, GraphNode, NetOptions, Row } from '../graph';
import type { Wire } from '../setups/setup';

/** What is known of the device and of the setup it stands in. */
export interface DeviceStageKnows {
  /** Its page, as the setup's wires name it. */
  readonly id: string;
  /** A parameter's value as its state knows it; undefined where nothing told it. */
  readonly value: (parameter: string) => number | undefined;
  /** The channels its page sets for its parts, by part id. */
  readonly channels?: Readonly<Record<string, unknown>>;
  readonly wires: readonly Wire[];
  /** What a part's processor is, where its own piece says more than the choice of it, by part; `steps`, that it has some to show. */
  readonly processors?: Readonly<Record<string, { readonly title?: string; readonly steps?: boolean }>>;
  /** What a part's own instrument holds now, where its driver reads it (a group's pads), by part. */
  readonly voices?: Readonly<Record<string, string>>;
  /** What stands in a place of its main chain now, where that changes (a pedal's patch), by the effect's id; `none` where nothing does. */
  readonly effects?: Readonly<Record<string, { readonly title: string; readonly sub?: string } | 'none'>>;
  /** What the device keeps in program slots of its own, by the parameter that chooses them: names no driver knows. */
  readonly programs?: Readonly<Record<string, Readonly<Record<number, string>>>>;
  /** The controllers the setup's live parts play into it (decision 202), each on its channel; none named, on any. */
  readonly controllers?: readonly { readonly from: string; readonly channel?: number | readonly number[] }[];
  /** What the device at a wire's end is called. */
  readonly title: (end: string) => string;
}

/** Which program a parameter's value chooses, and its name; `assumed` where only what it ships with is known. */
export function programNow(
  p: DeviceParameter,
  k: Pick<DeviceStageKnows, 'value' | 'programs'>,
): { readonly program: number; readonly name: string; readonly assumed: boolean } | undefined {
  const known = k.value(p.id);
  const value = known ?? p.initial;
  if (!p.programs || p.domain.kind !== 'range' || value === undefined) return undefined;
  const program = Math.round((value / p.domain.hi) * p.programs.last);
  return {
    program,
    name: programName(p, program) ?? k.programs?.[p.id]?.[program] ?? (p.programs.named ? `program ${program + 1}` : `slot ${program}`),
    assumed: known === undefined,
  };
}

/** Where a parameter stands in its range, 0 to 1; undefined where it isn't known. */
function shareOf(d: Driver, parameter: string, k: DeviceStageKnows): number | undefined {
  const domain = d.parameters?.find((p) => p.id === parameter)?.domain;
  const value = k.value(parameter);
  return value === undefined || domain?.kind !== 'range' ? undefined : (value - domain.lo) / (domain.hi - domain.lo || 1);
}

/** Whether a switch is known to be on. */
function isOn(d: Driver, parameter: string | undefined, k: DeviceStageKnows): boolean {
  const domain = d.parameters?.find((p) => p.id === parameter)?.domain;
  return domain?.kind === 'switch' && (k.value(parameter!) ?? 0) >= domain.on;
}

/** What a cell shows: how far up it stands (`centre`, from the middle), a word on it (`ships`, only as it ships), a switch; or that nothing told it. */
export type NetCell =
  | { readonly is: 'bar'; readonly share: number; readonly centre?: true }
  | { readonly is: 'words'; readonly words: string; readonly ships?: true }
  | { readonly is: 'switch'; readonly on: boolean }
  | { readonly is: 'unread' }
  /** Drawn by whoever draws the graph (`NetView.own`): a knob of a row's. */
  | { readonly is: 'own' };

/** The channel a cell names: always the same one, or a part's, as its page says or as it ships. */
function channelCell(d: Driver, cell: string, k: DeviceStageKnows): NetCell {
  const channel = fixedChannel(cell) ?? channelsFor(d, k.channels)[cell];
  return channel === undefined ? { is: 'unread' } : { is: 'words', words: String(channel) };
}

/** A cell's parameter as its column shows it, from what is known. */
export function cellOf(d: Driver, column: Pick<Column, 'is'>, parameter: string, k: DeviceStageKnows): NetCell {
  if (column.is === 'channel') return channelCell(d, parameter, k);
  const p = d.parameters?.find((x) => x.id === parameter);
  if (!p) return { is: 'unread' };
  const known = k.value(parameter);
  const now = programNow(p, k);
  if (now) return { is: 'words', words: now.name, ...(now.assumed ? { ships: true as const } : {}) };
  if (p.domain.kind === 'switch') return known === undefined ? { is: 'unread' } : { is: 'switch', on: known >= p.domain.on };
  if (p.domain.kind === 'range' && column.is !== 'patch' && column.is !== 'sample' && column.is !== 'choice') {
    const share = shareOf(d, parameter, k);
    return share === undefined ? { is: 'unread' } : { is: 'bar', share, ...(column.is === 'pan' ? { centre: true as const } : {}) };
  }
  const value = known ?? p.initial;
  return value === undefined ? { is: 'unread' } : { is: 'words', words: valueWords(p, value), ...(known === undefined ? { ships: true as const } : {}) };
}

/** The parameter that chooses what an instrument's row plays, where one does. */
const programOf = (d: Driver, n: GraphNode, r: Row) => d.parameters?.find((p) => p.id === r.cells?.[n.columns?.find((c) => c.is === 'patch')?.id ?? '']);

/** The rows of a device's instruments that play another's now, each by the row it plays. */
export function aliasesOf(d: Driver, k: Pick<DeviceStageKnows, 'value' | 'programs'>): Readonly<Record<string, string>> {
  const instruments = (deviceGraph(d)?.nodes ?? []).filter((n) => n.role === 'instrument');
  return Object.fromEntries(
    instruments.flatMap((n) =>
      n.rows.flatMap((r) => {
        const p = programOf(d, n, r);
        return p?.programs?.as !== undefined && programNow(p, k)?.program === p.programs.none ? [[r.id, p.programs.as] as const] : [];
      }),
    ),
  );
}

/** A device's places now, for its net: the parts that play another's instrument as that one by another name, an empty place of a chain passed, and what its pieces are called. */
export function deviceNet(
  d: Driver,
  k: DeviceStageKnows,
): Required<Pick<NetOptions, 'alias' | 'passed' | 'notes' | 'titles' | 'columns'>> & {
  /** What a cell says in place of its parameter's own word, by `node/row/column`: a user unit's name, a piece's. */
  readonly words: Readonly<Record<string, string>>;
} {
  const nodes = deviceGraph(d)?.nodes ?? [];
  const instruments = nodes.filter((n) => n.role === 'instrument');
  const alias = aliasesOf(d, k);
  const words: Record<string, string> = {};
  const notes: Record<string, string> = {};
  const titles: Record<string, string> = {};
  for (const [part, said] of Object.entries(k.voices ?? {})) {
    const n = instruments.find((x) => x.rows.some((r) => r.id === part && programOf(d, x, r)));
    if (n) words[`${n.id}/${part}/${n.columns!.find((c) => c.is === 'patch')!.id}`] = said;
    else notes[`voices/${part}`] = said;
  }
  for (const [part, p] of Object.entries(k.processors ?? {})) if (p.title) words[`processors/${part}/processor`] = p.title;
  for (const [id, e] of Object.entries(k.effects ?? {})) {
    if (e === 'none') continue;
    titles[id] = e.title;
    if (!e.sub) continue;
    if (nodes.find((n) => n.id === id)?.columns?.some((c) => c.id === 'type')) words[`${id}/audio/type`] = e.sub;
    else notes[`${id}/audio`] = e.sub;
  }
  return {
    alias,
    passed: new Set(Object.entries(k.effects ?? {}).flatMap(([id, e]) => (e === 'none' ? [id] : []))),
    columns: new Set(Object.values(k.processors ?? {}).some((p) => p.steps) ? ['processors/steps'] : []),
    notes,
    titles,
    words,
  };
}

/** Whether what passes by a switch is heard now; what has none always is. */
export const heardNow = (d: Driver, when: Row['when'], k: DeviceStageKnows): boolean => !when || isOn(d, when.parameter, k) === when.on;

/** What the setup has at a jack, on a side of it: a device by its page, or this computer; and a controller played into it through this computer. */
export interface PluggedIn {
  readonly title: string;
  readonly page?: string;
}
export function pluggedIn(d: Driver, jack: string, side: 'in' | 'out', k: DeviceStageKnows): PluggedIn[] {
  const keys = new Set((d.jacks ?? []).filter((j) => j.id === jack).flatMap((j) => j.modes.flatMap((m) => m.streams.map((s) => streamKey(j.id, s)))));
  const at = (stream: string | undefined) => stream !== undefined && keys.has(stream);
  const wires = side === 'in' ? k.wires.filter((w) => w.to === k.id && at(w.in)) : k.wires.filter((w) => w.from === k.id && at(w.out));
  const ends = [...new Set(wires.map((w) => (side === 'in' ? w.from : w.to)))];
  const midi = side === 'in' && wires.some((w) => w.signal === 'midi' && isHost(w.from));
  const played = midi ? [...new Set((k.controllers ?? []).map((c) => c.from).filter((c) => !isHost(c) && !ends.includes(c)))] : [];
  return [...ends, ...played].map((e) => ({ title: k.title(e), ...(isHost(e) ? {} : { page: e }) }));
}
