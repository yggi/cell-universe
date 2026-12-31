// A setup's page as tables (cell-universe#233), beside its graph: its devices, its routes and its settings, the three
// tiers of decision 139. Each table is a view of the page and of what is plugged in now, with its overlap and its gaps:
// a device of the setup away, one online the setup leaves out, a route declared and never heard, one a check found and
// the page lacks. Pure: what is online, each wire's state and what each device loads are given.
import type { Driver } from '../devices/driver';
import { rolesOf, type HeldRole } from '../devices/roles';
import { isHost, SIGNAL_NAMES, type DevicePage, type Route, type SetupPage, type Signal } from '../format/library';
import type { LoadPlan } from './loads';
import type { Anchor } from '../devices/jacks';
import { cablesOf, type Cable } from '../format/cables';
import { endSaid, graphJacks, routeEnd, type Node, type Wire, type WireState } from './setup';

/** Where a device stands against a setup: in it and here, in it and away, here and left out, or only a page. */
export type DeviceStanding = 'here' | 'away' | 'outside' | 'idle';

/** A row of a setup's devices: one device of the setup, online now, or with a page in the library. */
export interface DeviceRow {
  readonly name: string;
  readonly title: string;
  readonly inSetup: boolean;
  readonly online: boolean;
  /** It has a device page: a name the setup holds with none is a gap. */
  readonly declared: boolean;
  readonly driver?: Driver;
  readonly roles: readonly HeldRole[];
  /** Its jacks a route of the setup takes, of all its jacks (USB aside). */
  readonly jacks: { readonly used: number; readonly of: number };
  readonly standing: DeviceStanding;
}

/** Each device of the setup, then each one online it leaves out, then each other page: in the setup's order, then by title. */
export function deviceRows(
  setup: Pick<SetupPage, 'devices' | 'routes'>,
  graph: { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] },
  pages: readonly DevicePage[],
  online: (name: string) => boolean,
  driverFor: (page: DevicePage) => Driver | undefined,
): DeviceRow[] {
  const byName = new Map(pages.map((p) => [p.name, p]));
  const inSetup = new Set(setup.devices.filter((n) => !isHost(n)));
  // the jacks a cable of the setup takes, by node: its stream key's first segment
  const used = new Map<string, Set<string>>();
  for (const w of graph.wires) {
    if (w.via !== 'cable') continue;
    for (const [node, key] of [
      [w.from, w.out],
      [w.to, w.in],
    ] as const) {
      if (!key) continue;
      // at one of the computer's own interfaces, that interface's jack (`<page>#<jack>.audio.in`)
      const [at, jack] = isHost(node) ? (w.port && key.includes('#') ? [w.port, key.slice(key.indexOf('#') + 1)] : [undefined, undefined]) : [node, key];
      if (!at || !jack) continue;
      (used.get(at) ?? used.set(at, new Set()).get(at)!).add(jack.split('.')[0]!);
    }
  }
  const row = (name: string): DeviceRow => {
    const page = byName.get(name);
    const driver = page ? driverFor(page) : undefined;
    const node = graph.nodes.find((n) => n.id === name);
    const jacks = (node?.jacks ?? driver?.jacks ?? []).filter((j) => !j.usb);
    const here = online(name);
    const member = inSetup.has(name);
    return {
      name,
      title: page?.title ?? name.split('/').pop()!,
      inSetup: member,
      online: here,
      declared: !!page,
      ...(driver ? { driver } : {}),
      roles: rolesOf(driver, page?.roles ?? []),
      jacks: { used: used.get(name)?.size ?? 0, of: jacks.length },
      standing: member ? (here ? 'here' : 'away') : here ? 'outside' : 'idle',
    };
  };
  const byTitle = (a: DeviceRow, b: DeviceRow) => a.title.localeCompare(b.title);
  const members = [...inSetup].map(row);
  const others = pages.filter((p) => !inSetup.has(p.name) && !isHost(p.name)).map((p) => row(p.name));
  return [...members, ...others.filter((r) => r.online).sort(byTitle), ...others.filter((r) => !r.online).sort(byTitle)];
}

/** What a route carries, as the routes table groups it: a cable's signal, or the USB a device reaches the computer on. */
export type RouteKind = 'midi' | 'audio' | 'sync' | 'usb';
export const ROUTE_KINDS: readonly RouteKind[] = ['audio', 'midi', 'sync', 'usb'];
export const ROUTE_KIND_WORDS: Readonly<Record<RouteKind, string>> = { audio: SIGNAL_NAMES.audio, midi: SIGNAL_NAMES.midi, sync: SIGNAL_NAMES.clock, usb: 'USB' };

/**
 * A route's state, in the issue's words: `heard`, a check got a signal through it; `declared`, on the page and plugged
 * in, never checked; `failed`, a check heard nothing; `missing`, an end of it not plugged in; `found`, a check found it
 * and the page lacks it.
 */
export type RouteState = 'heard' | 'declared' | 'failed' | 'missing' | 'found';
const STATE_OF: Readonly<Record<WireState, RouteState>> = { verified: 'heard', unverified: 'declared', failed: 'failed', absent: 'missing' };

/** A row of a setup's routes: a wire of its graph, its ends in words. */
export interface RouteRow {
  readonly key: string;
  readonly kind: RouteKind;
  readonly from: string;
  readonly to: string;
  /** Its ends' jacks in their own words, where known. */
  readonly out?: string;
  readonly in?: string;
  /** How its channels meet (decision 127), where they are known. */
  readonly channels?: string;
  readonly problem?: string;
  /** What a USB cable carries, each way, in words. */
  readonly carries?: string;
  /** The splitter it is one way through, where the cable has more plugs than two at its ends (decision 209). */
  readonly splitter?: Cable;
  readonly state: RouteState;
  readonly wire: Wire;
}

const kindOf = (w: Pick<Wire, 'via' | 'signal'>): RouteKind => (w.via === 'usb' ? 'usb' : w.signal === 'clock' ? 'sync' : w.signal);

/** How bad a state is, for a USB cable's rows folded into one: its worst. */
const WORSE: readonly RouteState[] = ['heard', 'declared', 'found', 'failed', 'missing'];

/**
 * Each wire of a setup's graph as a row: the found ones (`found`, by key) marked so, the rest by their state. A device's
 * USB cable is one row, whatever it carries each way (`carries`), at its worst wire's state: it is plugged in or pulled
 * as a whole.
 */
export function routeRows(
  graph: { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] },
  stateOf: (w: Wire) => WireState,
  found: ReadonlySet<string> = new Set(),
): RouteRow[] {
  // the routes one cable makes, a splitter's (decision 209): they stand together, each saying so
  const made = cablesOf(
    graph.wires.flatMap((w) => (w.route ? [w.route] : [])),
    graphJacks(graph.nodes),
  );
  const cableOf = (w: Wire) => made.findIndex((c) => c.routes.includes(w.route!));
  const rows: RouteRow[] = [];
  const cables = new Map<string, Wire[]>();
  const routed = graph.wires.filter((w) => w.route).sort((a, b) => cableOf(a) - cableOf(b));
  for (const w of [...graph.wires.filter((w) => !w.route), ...routed]) {
    if (w.via === 'usb') {
      (cables.get(w.cable) ?? cables.set(w.cable, []).get(w.cable)!).push(w);
      continue;
    }
    const out = endSaid(graph.nodes, w, 'out', true);
    const inn = endSaid(graph.nodes, w, 'in', true);
    const cable = w.route ? made[cableOf(w)] : undefined;
    rows.push({
      key: w.key,
      kind: kindOf(w),
      from: isHost(w.from) && w.port ? w.port : w.from,
      to: isHost(w.to) && w.port ? w.port : w.to,
      ...(out ? { out } : {}),
      ...(inn ? { in: inn } : {}),
      ...(w.channels?.words ? { channels: w.channels.words } : {}),
      ...(w.channels?.problem ? { problem: w.channels.problem } : {}),
      ...(cable && cable.routes.length > 1 ? { splitter: cable } : {}),
      state: found.has(w.key) ? 'found' : STATE_OF[stateOf(w)],
      wire: w,
    });
  }
  for (const [cable, ws] of cables) {
    const device = ws.map((w) => (isHost(w.from) ? w.to : w.from))[0]!;
    const signals = [...new Set(ws.map((w) => w.signal))];
    const both = (s: Signal) => ws.some((w) => w.signal === s && !isHost(w.from)) && ws.some((w) => w.signal === s && isHost(w.from));
    const carries = signals.map((s) => `${SIGNAL_NAMES[s]} ${both(s) ? 'both ways' : ws.some((w) => w.signal === s && isHost(w.from)) ? 'to it' : 'from it'}`).join(', ');
    const state = ws.map((w) => STATE_OF[stateOf(w)]).reduce((a, b) => (WORSE.indexOf(b) > WORSE.indexOf(a) ? b : a), 'heard' as RouteState);
    rows.push({ key: cable, kind: 'usb', from: device, to: ws.find((w) => isHost(w.to))?.to ?? ws[0]!.to, out: 'USB', carries, state, wire: ws[0]! });
  }
  return rows;
}

/** A group of the routes table: its key, its heading and its rows. */
export interface RouteGroup {
  readonly key: string;
  readonly label: string;
  readonly rows: readonly RouteRow[];
}

/** The routes grouped by kind (audio, MIDI, sync, USB) or by the pair of devices they join, either way round. */
export function groupRoutes(rows: readonly RouteRow[], by: 'kind' | 'pair', title: (n: string) => string): RouteGroup[] {
  if (by === 'kind') return ROUTE_KINDS.map((k) => ({ key: k, label: ROUTE_KIND_WORDS[k], rows: rows.filter((r) => r.kind === k) })).filter((g) => g.rows.length);
  const groups = new Map<string, { label: string; rows: RouteRow[] }>();
  for (const r of rows) {
    const ends = [r.from, r.to].sort((a, b) => (isHost(a) ? 1 : isHost(b) ? -1 : title(a).localeCompare(title(b))));
    const key = ends.join('|');
    (groups.get(key) ?? groups.set(key, { label: ends.map(title).join(' · '), rows: [] }).get(key)!).rows.push(r);
  }
  return [...groups.entries()].map(([key, g]) => ({ key, ...g })).sort((a, b) => a.label.localeCompare(b.label));
}

/**
 * The ends a route can still take on a node, of a signal and a direction, in the words a route writes (`routeEnd`):
 * its jacks' streams no cable of the setup takes whole, USB aside. A cable that takes some channels of a jack leaves it
 * free for another (decision 127).
 */
export function freeEnds(
  graph: { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] },
  node: string,
  signal: Signal,
  direction: 'in' | 'out',
): readonly { readonly anchor: Anchor; readonly words: string }[] {
  // one of the computer's own interfaces is no node: its jacks are the computer's, by its page (cell-universe#80)
  const own = graph.nodes.find((x) => isHost(x.id) && Object.values(x.ports ?? {}).some((p) => p.device === node));
  const n = own ?? graph.nodes.find((x) => x.id === node);
  if (!n) return [];
  const taken = new Set(
    graph.wires
      .filter((w) => w.via === 'cable' && !w.route?.channels)
      .map((w) => (direction === 'out' ? (w.from === n.id ? w.out : undefined) : w.to === n.id ? w.in : undefined))
      .filter((k): k is string => !!k),
  );
  const out: { anchor: Anchor; words: string }[] = [];
  for (const a of n.anchors) {
    if (own && n.ports?.[a.jack.id]?.device !== node) continue;
    if (a.jack.usb || a.stream.signal !== signal || a.stream.direction !== direction || taken.has(a.key)) continue;
    const words = routeEnd(n, a).words;
    if (!out.some((o) => o.words === words)) out.push({ anchor: a, words });
  }
  return out;
}

/** A route as a setup's page writes it, from a row's ends: what a smart add would write. */
export const routeOf = (from: string, to: string, signal: Signal, out?: string, inn?: string): Route => ({
  from,
  to,
  signal,
  ...(out ? { out } : {}),
  ...(inn ? { in: inn } : {}),
});

/** What a settings row is: a device's load, or a capture a check keeps to verify against. */
export type SettingKind = 'load' | 'capture';

/** A row of a setup's settings, in the order they are applied: each load as planned, then each capture to verify. */
export interface SettingRow {
  readonly key: string;
  readonly kind: SettingKind;
  /** The device it is for, or none for the setup as a whole. */
  readonly device?: string;
  readonly part?: string;
  /** What it sets or holds, in words. */
  readonly says: string;
  /** What stops it, in words. */
  readonly problems: readonly string[];
  readonly plan?: LoadPlan;
}

/** A capture a check kept (decision 139's Wire and Device tiers): its page, the device it is of where one, and when. */
export interface Capture {
  readonly page: string;
  readonly device?: string;
  readonly says: string;
}

/** The settings in apply order: the loads as the setup lists them (planned), then the captures to verify. */
export function settingRows(plans: readonly LoadPlan[], captures: readonly Capture[], words: (plan: LoadPlan) => string): SettingRow[] {
  return [
    ...plans.map((p, i) => ({
      key: `load:${i}:${p.device}:${p.load.part ?? ''}`,
      kind: 'load' as const,
      device: p.device,
      ...(p.load.part ? { part: p.load.part } : {}),
      says: words(p),
      problems: p.problems,
      plan: p,
    })),
    ...captures.map((c) => ({ key: `capture:${c.page}`, kind: 'capture' as const, ...(c.device ? { device: c.device } : {}), says: c.says, problems: [] })),
  ];
}

/** Whether a route touches a device: either end, or the computer's own interface it passes through (`port`). */
export const touches = (r: Pick<RouteRow, 'wire'>, device: string): boolean => r.wire.from === device || r.wire.to === device || r.wire.port === device;

/** A device's share of a setup's tables (its row of the Overview's Grid, its own sub-page): its routes and its settings. */
export function ofDevice(device: string, routes: readonly RouteRow[], settings: readonly SettingRow[]): { routes: RouteRow[]; settings: SettingRow[] } {
  return { routes: routes.filter((r) => touches(r, device)), settings: settings.filter((s) => s.device === device) };
}
