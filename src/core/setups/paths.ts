/**
 * The ways a signal can go from one node of a setup to another (decision 064): the routes declared, each wire's state and
 * where it is first blocked; and where none works, cables to add proposed from the jacks the drivers declare, a device
 * on the way passing the signal by its `through` (or taken to, where its driver says nothing, and said so). What an agent
 * answers "why doesn't X sound when I play Y?" and "how do I get Y through X's effect?" from. Pure: a graph and its wires'
 * states come in, paths and sentences go out.
 */

import { COMPUTER, type RouteChannels, type Signal } from '../format/library';
import { channelNames } from './channels';
import { passes, type Anchor } from '../devices/jacks';
import type { Node, Wire, WireState } from './setup';

/** At most this many wires a path takes, cables proposed included. */
export const MAX_HOPS = 5;
/** At most this many proposals are given, the fewest cables to add first. */
export const MAX_PROPOSALS = 3;
/** At most this many paths are looked at before they are ranked. */
const MAX_FOUND = 400;
/** At most this many wires are tried in all, so a setup of many devices and jacks still answers at once; what was found by then is ranked as ever. */
const MAX_STEPS = 200_000;

/** A wire of a path: a route there now, or a cable proposed; its ends in the drivers' words. */
export interface PathStep {
  readonly from: string;
  readonly to: string;
  /** The stream it leaves and the one it enters, by key, and in words with the jack's connector. */
  readonly out?: string;
  readonly in?: string;
  /** A cable proposed into, or out of, a jack whose other channels a route takes already (cell-universe#204). */
  readonly channels?: RouteChannels;
  readonly says: string;
  /** A wire that is there: its key and state. A cable proposed has neither, and `add` true. */
  readonly wire?: string;
  readonly state?: WireState;
  readonly add?: true;
}

/** A device a path passes on its way: where it comes in and leaves, and the driver's word for it, or that there is none. */
export interface PassedBy {
  readonly node: string;
  readonly from: string;
  readonly to: string;
  /** Where the driver says it passes; absent where its driver declares nothing and it is taken to. */
  readonly seen?: string;
}

export interface SignalPath {
  readonly steps: readonly PathStep[];
  readonly passes: readonly PassedBy[];
  /** How many cables it adds; 0 for a path of routes there now. */
  readonly adds: number;
  /** The first wire there now that is absent or failed, by its index in `steps`. */
  readonly blocked?: number;
}

export interface Paths {
  /** The paths of routes there now, the shortest first. */
  readonly paths: readonly SignalPath[];
  /** Ways with cables to add, the fewest first, where no path now is clear. */
  readonly proposals: readonly SignalPath[];
  /** What stands in the way, in words: a node missing, a jack no driver declares. */
  readonly problems: readonly string[];
  /** A way through the computer that isn't live (recorded, then played), where there is one. */
  readonly offline?: string;
}

interface Edge {
  readonly from: string;
  readonly to: string;
  readonly out?: string;
  readonly in?: string;
  readonly channels?: RouteChannels;
  readonly wire?: Wire;
}

const WORD: Record<Signal, string> = { audio: 'audio', midi: 'MIDI', clock: 'sync' };

/** What a node declares about passing signals: its driver's `through`, or its jacks' modes'. */
const declares = (n: Node): boolean => n.driver?.through !== undefined || n.jacks.some((j) => j.modes.some((m) => m.through?.length));

function seenFor(n: Node, from: string, to: string): string | undefined {
  const all = [...(n.driver?.through ?? []), ...n.jacks.flatMap((j) => (j.modes.find((m) => m.id === (n.modes[j.id] ?? j.modes[0]!.id)) ?? j.modes[0]!).through ?? [])];
  return all.find((t) => t.from === from && t.to === to)?.seen;
}

/**
 * The paths a signal can take from one node to another, `via` a node where it must pass one: those of the routes there
 * now, each wire's state from `state`; and, where none is clear, cables proposed between jacks the drivers declare,
 * never to a jack a route already takes, nor over USB (the computer is what a USB cable reaches); the computer's own
 * interfaces' jacks are its, and take a cable (cell-universe#80).
 */
export function signalPaths(
  graph: { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] },
  state: (wire: Wire) => WireState,
  ask: { readonly from: string; readonly to: string; readonly signal: Signal; readonly via?: string },
): Paths {
  const { nodes, wires } = graph;
  const node = (id: string) => nodes.find((n) => n.id === id);
  // one of the computer's own interfaces asked by its page is the computer, by that interface's jacks alone (cell-universe#80)
  const ports = node(COMPUTER)?.ports ?? {};
  const isOwn = (id: string) => !node(id) && Object.values(ports).some((p) => p.device === id);
  const asked = { from: ask.from, to: ask.to, via: ask.via };
  const own = (id: string) => (isOwn(id) ? COMPUTER : id);
  ask = { ...ask, from: own(ask.from), to: own(ask.to), ...(ask.via ? { via: own(ask.via) } : {}) };
  const title = (id: string) => node(id)?.title ?? id;
  const word = WORD[ask.signal];
  const problems: string[] = [];
  const has = (n: Node, direction: 'in' | 'out', of?: string) =>
    n.anchors.some((a) => a.stream.signal === ask.signal && a.stream.direction === direction && (!of || ports[a.jack.id]?.device === of));
  const jacksSaid = (n: Node, of?: string) => {
    const jacks = of ? Object.values(ports).filter((p) => p.device === of) : n.jacks;
    return jacks.length ? `its jacks: ${jacks.map((j) => j.label).join(', ')}` : 'its driver declares no jacks';
  };
  // each end as asked: a device, or one of the computer's own interfaces, which answers by its own jacks
  const ends: [string, 'in' | 'out', string | undefined][] = [
    [ask.from, 'out', asked.from],
    [ask.to, 'in', asked.to],
    ...(ask.via
      ? ([
          [ask.via, 'in', asked.via],
          [ask.via, 'out', asked.via],
        ] as [string, 'in' | 'out', string | undefined][])
      : []),
  ];
  for (const [id, direction, as] of ends) {
    const n = node(id);
    if (!n) {
      if (!problems.some((p) => p.startsWith(`${id} `))) problems.push(`${id} isn’t in the setup`);
      continue;
    }
    const of = as && isOwn(as) ? as : undefined;
    const name = of ? Object.values(ports).find((p) => p.device === of)!.title : n.title;
    if (!has(n, direction, of)) problems.push(`${name} has no ${word} ${direction === 'out' ? 'output' : 'input'} (${jacksSaid(n, of)})`);
  }
  if (problems.length) return { paths: [], proposals: [], problems };

  // the edges: each wire of the signal there now, and each cable that could be added between jacks no route takes
  // the channels each jack's routes take: a jack is free for a cable while one of its channels is (a stereo input split, cell-universe#204)
  const taken = new Map<string, Set<number> | 'all'>();
  const take = (at: string, cs: readonly number[] | undefined) => {
    const was = taken.get(at);
    if (was === 'all') return;
    if (!cs) return void taken.set(at, 'all');
    taken.set(at, new Set([...(was ?? []), ...cs]));
  };
  for (const w of wires.filter((w) => w.via === 'cable')) {
    take(`${w.from}|${w.out}`, w.channels?.out ?? w.route?.channels?.out);
    take(`${w.to}|${w.in}`, w.channels?.in ?? w.route?.channels?.in);
  }
  // the channels of a stream no route takes: all of them where none is taken, none where all are
  const freeChannels = (n: Node, a: Anchor): number[] | 'all' => {
    const t = taken.get(`${n.id}|${a.key}`);
    if (!t) return 'all';
    if (t === 'all') return [];
    return Array.from({ length: a.stream.channels ?? 1 }, (_, i) => i + 1).filter((c) => !t.has(c));
  };
  const edges: Edge[] = wires
    .filter((w) => w.signal === ask.signal)
    .map((w) => ({ from: w.from, to: w.to, ...(w.out ? { out: w.out } : {}), ...(w.in ? { in: w.in } : {}), wire: w }));
  const free = (n: Node, direction: 'in' | 'out'): { readonly a: Anchor; readonly first?: number }[] =>
    n.anchors.flatMap((a) => {
      if (a.stream.signal !== ask.signal || a.stream.direction !== direction || a.jack.usb) return [];
      const cs = freeChannels(n, a);
      return cs === 'all' ? [{ a }] : cs.length ? [{ a, first: cs[0]! }] : [];
    });
  // the computer's own interfaces' jacks take a cable as a device's do (cell-universe#80); its USB is no jack for one
  for (const a of nodes) {
    for (const b of nodes) {
      if (b.id === a.id) continue;
      for (const o of free(a, 'out'))
        for (const i of free(b, 'in')) {
          const channels = o.first || i.first ? { ...(o.first ? { out: [o.first] } : {}), ...(i.first ? { in: [i.first] } : {}) } : undefined;
          edges.push({ from: a.id, to: b.id, out: o.a.key, in: i.a.key, ...(channels ? { channels } : {}) });
        }
    }
  }

  // every simple path from → to within MAX_HOPS, each device on the way passing the signal from where it came in
  const found: Edge[][] = [];
  const leaving = new Map<string, Edge[]>();
  for (const e of edges) leaving.set(e.from, [...(leaving.get(e.from) ?? []), e]);
  let steps = 0;
  const walk = (path: Edge[], seen: Set<string>) => {
    if (found.length >= MAX_FOUND || steps >= MAX_STEPS) return;
    const at = path.length ? path[path.length - 1]!.to : ask.from;
    if (path.length && at === ask.to) {
      if (!ask.via || path.some((e) => e.to === ask.via)) found.push(path);
      return;
    }
    if (path.length >= MAX_HOPS) return;
    for (const e of leaving.get(at) ?? []) {
      if (++steps > MAX_STEPS) return;
      if (seen.has(e.to)) continue;
      if (path.length) {
        const n = node(at)!;
        // the computer passes nothing live; a device passes what it declares, or anything of the signal where it declares nothing
        if (at === COMPUTER) continue;
        const last = path[path.length - 1]!;
        if (declares(n) && !(last.in && e.out && passes(n.driver?.through, n.jacks, n.modes, last.in, e.out))) continue;
      }
      walk([...path, e], new Set([...seen, e.to]));
    }
  };
  walk([], new Set([ask.from]));

  const anchorOf = (id: string, key: string | undefined): Anchor | undefined => (key ? node(id)?.anchors.find((a) => a.key === key) : undefined);
  const end = (id: string, key: string | undefined, channels?: readonly number[]) => {
    const a = anchorOf(id, key);
    const names = channelNames(a?.stream);
    const which = channels ? ` ${channels.map((c) => names[c - 1] ?? String(c)).join(' ')}` : '';
    // one of the computer's own interfaces is said as itself, as its page names it
    const port = a && node(id)?.ports?.[a.jack.id];
    if (a && port) return `${port.title} ${port.label}${which} (${a.jack.connector})`;
    return a ? `${title(id)} ${a.label}${which}${a.jack.usb ? '' : ` (${a.jack.connector})`}` : title(id);
  };
  const pathOf = (edges: readonly Edge[]): SignalPath => {
    const steps: PathStep[] = edges.map((e) => ({
      from: e.from,
      to: e.to,
      ...(e.out ? { out: e.out } : {}),
      ...(e.in ? { in: e.in } : {}),
      ...(e.channels ? { channels: e.channels } : {}),
      says:
        e.wire?.via === 'usb'
          ? `${title(e.from)} to ${title(e.to)} over ${title(e.from === COMPUTER ? e.to : e.from)}’s USB cable`
          : `${end(e.from, e.out, e.channels?.out)} to ${end(e.to, e.in, e.channels?.in)}`,
      ...(e.wire ? { wire: e.wire.key, state: state(e.wire) } : { add: true as const }),
    }));
    const passed: PassedBy[] = edges.slice(1).map((e, i) => {
      const n = node(e.from)!;
      const from = edges[i]!.in ?? '';
      const to = e.out ?? '';
      const seen = declares(n) ? seenFor(n, from, to) : undefined;
      return { node: n.id, from, to, ...(seen ? { seen } : {}) };
    });
    const blocked = steps.findIndex((s) => s.state === 'absent' || s.state === 'failed');
    return { steps, passes: passed, adds: steps.filter((s) => s.add).length, ...(blocked >= 0 ? { blocked } : {}) };
  };
  const guesses = (p: SignalPath) => p.passes.filter((x) => !x.seen).length;
  const ranked = found.map(pathOf).sort((a, b) => a.adds - b.adds || guesses(a) - guesses(b) || a.steps.length - b.steps.length);
  const paths = ranked.filter((p) => p.adds === 0);
  const clear = paths.some((p) => p.blocked === undefined);
  const proposals: SignalPath[] = [];
  if (!clear)
    for (const p of ranked.filter((x) => x.adds > 0)) {
      // one proposal per set of cables to add
      const cables = (q: SignalPath) =>
        q.steps
          .filter((s) => s.add)
          .map((s) => s.says)
          .join(' + ');
      if (proposals.some((q) => cables(q) === cables(p))) continue;
      proposals.push(p);
      if (proposals.length >= MAX_PROPOSALS) break;
    }
  if (!paths.length && !proposals.length) {
    const usb = (id: string, direction: 'in' | 'out') => !!node(id)?.anchors.some((a) => a.jack.usb && a.stream.signal === ask.signal && a.stream.direction === direction);
    const why =
      ask.to === COMPUTER && !usb(ask.from, 'out')
        ? `: ${title(ask.from)}’s USB carries no ${word}, and no other device here takes it on`
        : ask.from === COMPUTER && !usb(ask.to, 'in')
          ? `: ${title(ask.to)}’s USB carries no ${word}, and no other device here brings it`
          : '';
    problems.push(
      `no way for ${word} from ${title(ask.from)} to ${title(ask.to)}${ask.via ? ` through ${title(ask.via)}` : ''} within ${MAX_HOPS} cables, by the jacks the drivers declare${why}`,
    );
  }

  // the computer: what reaches it can be recorded, then played on to what it reaches, which isn't live
  let offline: string | undefined;
  if (ask.signal === 'audio' && ask.from !== COMPUTER && ask.to !== COMPUTER && !ask.via) {
    const into = wires.some((w) => w.signal === 'audio' && w.from === ask.from && w.to === COMPUTER);
    const outTo = wires.some((w) => w.signal === 'audio' && w.from === COMPUTER && w.to === ask.to);
    if (into && outTo) offline = `Not live: a take recorded from ${title(ask.from)} over its USB cable can be played to ${title(ask.to)} over its own.`;
  }
  return { paths, proposals, problems, ...(offline ? { offline } : {}) };
}
