/**
 * A device's inside as a graph (decision 207), declared by its driver as data (`Driver.graph`): its features and the
 * wires between them, down to what its jacks carry, which are the graph's ports and put there from the driver's `jacks`.
 * What a control holds is named by its parameter's id. What else the app knows of the device's sound (its mix, what
 * passes through it, its effects) is read from the graph, never declared beside it (decision 198). Pure.
 */
import { audio, channel, clock, data, edgesOf, follow, graphProblems, midi, network, usb, type Graph, type GraphNode, type Row, type Signal } from '../graph';
import { nrpnNumber } from '../midi/controls';
import { channelsFor, controlsOn, midiPartsOf, playsBy, type Driver } from './driver';
import type { ControlRef, DeviceMix, EffectPassage } from './flows';
import { streamKey, type Direction, type JackStream, type Through } from './jacks';

/** Where a place of a graph was read, and what only its source knows of it. */
export interface PlaceRead {
  readonly seen: string;
  /** Of an input: the effect it is documented to reach an output by, where nothing more is said of it. */
  readonly by?: string;
  /** Of an effect: the jacks it comes back into the mix of, where that is not all of them. */
  readonly to?: readonly string[];
}

/** What a driver declares of its device's inside. */
export interface DeviceGraph extends Omit<Graph, 'ports'> {
  /** Where it was read. */
  readonly seen: string;
  /**
   * Its places with a source of their own: an input's jack (`#inputs`), whose sound is then known to pass to every output
   * it reaches; the mixer; an effect that comes back into the mix, then known as a passage of its own.
   */
  readonly read?: Readonly<Record<string, PlaceRead>>;
}

/** What sound goes in and out of a row as. */
export const SOUND: readonly Signal[] = [audio()];

/** Something the sound passes, by the parameters that set it: `type`, the one that chooses what it is; `now`, a word on what it is; `says`, what its face says where nothing sets it. */
export const effectNode = (
  id: string,
  title: string,
  parameters: readonly string[],
  more: { readonly type?: string; readonly now?: string; readonly says?: string } = {},
): GraphNode => ({
  id,
  title,
  role: 'effect',
  ...(more.type ? { columns: [{ id: 'type', label: 'Type', is: 'choice' }] } : {}),
  rows: [{ id: 'audio', label: 'Audio', in: SOUND, out: SOUND, ...(more.type ? { cells: { type: more.type } } : {}), ...(more.now ? { says: more.now } : {}) }],
  ...(parameters.length ? { parameters } : {}),
  ...(more.says ? { says: more.says } : {}),
});

/** What takes the MIDI coming in apart: a row a part, the channel it is on in its cell (a part's id, or the channel's number where it is always the same). */
export const channelRouter = (rows: readonly Row[], more: Partial<Pick<GraphNode, 'title' | 'says'>> = {}): GraphNode => ({
  id: 'channels',
  title: 'Channels',
  role: 'router',
  columns: [{ id: 'channel', label: 'Ch', is: 'channel' }],
  ...more,
  rows: [{ id: 'midi', label: 'MIDI', in: [midi()] }, ...rows],
});

/** What a row's cell says of the channel it is on: the device's part on it, or its number. */
export const channelCells = (g: Pick<Graph, 'nodes'>): [string, string][] =>
  g.nodes.flatMap((n) => {
    const c = n.columns?.find((x) => x.is === 'channel');
    return c ? n.rows.flatMap((r) => (r.cells?.[c.id] === undefined ? [] : [[r.id, r.cells[c.id]!] as [string, string]])) : [];
  });
/** A channel cell that is the channel's own number. */
export const fixedChannel = (cell: string): number | undefined => (/^\d+$/.test(cell) ? Number(cell) : undefined);
const ownChannels = (g: Driver['graph']) => (g && g !== 'setup' ? channelCells(g).flatMap(([row, cell]) => (fixedChannel(cell) === undefined ? [] : [row])) : []);
/** The device's part a row is played as: the one its channel is set for, else the row's own. */
export function partOfRow(g: Pick<Graph, 'nodes'>, row: string): string {
  const cell = channelCells(g).find(([id]) => id === row)?.[1];
  return cell === undefined || fixedChannel(cell) !== undefined ? row : cell;
}

/** The place of a device's inside a voice plays at: the row its own channel always has, else its part's. */
export function rowOfVoice(g: Pick<Graph, 'nodes'>, v: { readonly part: string; readonly channel: number }): string {
  const cells = channelCells(g);
  if (cells.some(([, cell]) => cell === v.part)) return v.part;
  return cells.find(([, cell]) => fixedChannel(cell) === v.channel)?.[0] ?? v.part;
}

/** Many channels of sound as the stereo pairs they are used in, each of two (`1-2`). */
const pairs = (channels: number, id: string): Signal => ({
  kind: 'audio',
  id,
  holds: Array.from({ length: channels / 2 }, (_, i) => audio([String(2 * i + 1), String(2 * i + 2)], pairAt(2 * i + 1))),
});
const pairAt = (channel: number) => `${channel}-${channel + 1}`;

/** What a stream carries, opened: MIDI to its device's parts and the clock where that is known to be on this jack, sound to its channels. */
function signalOf(d: Driver, jack: string, s: JackStream): Signal {
  const id = s.id ?? s.signal;
  if (s.signal === 'audio') return !s.names && (s.channels ?? 2) > 2 && s.channels! % 2 === 0 ? pairs(s.channels!, id) : audio(s.names ?? s.channels ?? 2, id);
  if (s.signal === 'midi') {
    const clocked = (s.direction === 'in' ? d.clock?.takes : d.clock?.sends)?.jacks.includes(jack);
    const channels = new Set([...midiPartsOf(d).map((p) => p.id), ...ownChannels(d.graph)]);
    return midi([...[...channels].map(channel), ...(clocked ? [clock] : [])], id);
  }
  return s.signal === 'clock' ? clock : s.signal === 'network' ? network : data;
}

/**
 * The MIDI cables in a device's USB beside the one its notes are played on (`midi`), by what each is for: where a sibling
 * port plays (decision 164), its driver's own only sets it. None where the jack names its cables itself.
 */
const cablesOf = (d: Driver, there: readonly Signal[]): Signal[] =>
  there.filter((s) => s.kind === 'midi').length === 1 ? [...(playsBy(d) ? ['settings'] : []), ...(d.siblings ?? []).filter((s) => !s.plays).map((s) => s.role)].map((id) => midi(undefined, id)) : []; // prettier-ignore

/** A device's jacks as its graph's ports, a jack a row; a USB jack holds its streams, as its cable does. */
export function jackPorts(d: Driver): Row[] {
  return (d.jacks ?? []).map((j) => {
    const ways = (way: Direction) => {
      const streams = new Map(j.modes.flatMap((m) => m.streams.filter((s) => s.direction === way).map((s) => [streamKey(j.id, s), s] as const)));
      const signals = [...streams.values()].map((s) => signalOf(d, j.id, s));
      return signals.length ? (j.usb ? [usb([...signals, ...cablesOf(d, signals)])] : signals) : undefined;
    };
    const [into, out] = [ways('in'), ways('out')];
    return { id: j.id, label: j.label, ...(into ? { in: into } : {}), ...(out ? { out } : {}) };
  });
}

/** A device's inside, its jacks its ports; none where its driver declares none, or a setup fills it (this computer's, decision 184). */
export const deviceGraph = (d: Driver): Graph | undefined => (d.graph && d.graph !== 'setup' ? { nodes: d.graph.nodes, wires: d.graph.wires, ports: jackPorts(d) } : undefined);

/** The parts of a device that sound in it: the rows of its instruments that take notes. */
export const soundingParts = (g: Pick<Graph, 'nodes'>): string[] => g.nodes.flatMap((n) => (n.role === 'instrument' ? n.rows.flatMap((r) => (r.in ? [r.id] : [])) : []));

/** What is wrong with a driver's graph, in words; empty where it stands or there is none. */
export function deviceGraphProblems(d: Driver): string[] {
  const g = deviceGraph(d);
  if (!g || !d.graph || d.graph === 'setup') return [];
  const parts = new Set((d.remoteControl?.parts ?? d.parts ?? []).map((p) => p.id));
  const own = new Set((d.parameters ?? []).map((p) => p.id));
  return [
    ...(g.nodes.length ? [] : ['nothing is in it']),
    ...graphProblems(g, own),
    ...channelCells(g).flatMap(([row, cell]) => (fixedChannel(cell) !== undefined || parts.has(cell) ? [] : [`${row} is on the channel of ${cell}, which is no part of it`])),
    ...Object.entries(d.graph.read ?? {}).flatMap(([at, { by, to }]) =>
      [at, ...(by ? [by] : []), ...(to ?? [])]
        .filter((x) => !(x.startsWith('#') ? g.ports.some((p) => `#${p.id}` === x) : g.nodes.some((n) => n.id === x)))
        .map((x) => `${x} was read and is not in it`),
    ),
  ];
}

/** The control a parameter is, as its driver names it: the one of its part's channel and its number; none where the driver names none. */
function controlOfParameter(d: Driver, id: string | undefined): ControlRef | undefined {
  const address = d.parameters?.find((p) => p.id === id)?.address;
  if (address?.kind !== 'cc' && address?.kind !== 'nrpn') return undefined;
  const channels = channelsFor(d);
  const number = address.kind === 'cc' ? address.number : nrpnNumber(address.msb, address.lsb);
  const c = controlsOn(d, channels).find((x) => x.kind === address.kind && x.number === number && x.channel === channels[address.part]);
  return c?.part === undefined ? undefined : { part: c.part, name: c.name };
}

/** The stream of sound a jack carries on a side, as a port says it (`#inputs`). */
const soundOf = (d: Driver, port: string, direction: Direction): string[] => {
  const j = (d.jacks ?? []).find((x) => `#${x.id}` === port);
  const s = j?.modes.flatMap((m) => m.streams).find((x) => x.signal === 'audio' && x.direction === direction);
  return j && s ? [streamKey(j.id, s)] : [];
};

/**
 * What a driver's graph says of it (decision 198), as the facts the rest reads: its mix (decision 142), a track a row of
 * its mixer, where a control of its own sets any; what comes into each input it was read of, to every output it reaches,
 * or by the one effect it is documented to; and an effect that comes back into its mix, by each input's own send. None
 * where the graph doesn't show it, which leaves what passes through unknown.
 */
export function graphReadings(d: Driver): { readonly mix?: DeviceMix; readonly through?: readonly Through[]; readonly effects?: readonly EffectPassage[] } {
  const g = deviceGraph(d);
  if (!g || !d.graph || d.graph === 'setup') return {};
  const { read = {}, seen } = d.graph;
  const outs = (at: Parameters<typeof follow>[1]) => follow(g, at).flatMap((x) => soundOf(d, x, 'out'));
  const voices = new Set(midiPartsOf(d).map((p) => p.id));
  const mixer = g.nodes.find((n) => n.role === 'mixer');
  const strips = (mixer?.rows ?? []).filter((r) => r.in && !mixer!.rows.some((x) => x.id === r.of && x.out));
  const heard = mixer ? outs({ node: mixer.id, row: 'main' }) : [];
  const edges = edgesOf(g);
  const from = strips.map((r): { readonly voice?: string; readonly stream?: string; readonly channel?: number } => {
    // (the first thing before it that makes sound or lets it in: an input by a switch, its jack before what may take its place)
    const at = follow(g, { node: mixer!.id, row: r.id }, false).find((x) => x.startsWith('#') || g.nodes.some((n) => n.role === 'instrument' && x.startsWith(`${n.id}/`)));
    if (at?.startsWith('#')) {
      const path = edges.find((e) => e.to.some((x) => x.node === mixer!.id && x.row === r.id))?.from.find((x) => `#${x.row}` === at)?.path;
      const branch = path?.[1] === undefined ? -1 : (g.ports.find((p) => `#${p.id}` === at)?.in?.find((s) => s.id === path[0])?.holds ?? []).findIndex((s) => s.id === path[1]);
      return { stream: soundOf(d, at, 'in')[0]!, ...(branch < 0 ? {} : { channel: branch }) };
    }
    const part = partOfRow(g, r.id);
    return at && voices.has(part) ? { voice: part } : {};
  });
  const tracks = strips.map((r, i) => {
    const level = controlOfParameter(d, r.cells?.['level']);
    const pan = controlOfParameter(d, r.cells?.['pan']);
    return { label: r.label, ...from[i], ...(level ? { level } : {}), ...(pan ? { pan } : {}) };
  });
  const through: Through[] = [];
  const effects: EffectPassage[] = [];
  for (const [at, x] of Object.entries(read)) {
    const label = g.nodes.find((n) => n.id === (x.by ?? at))?.title ?? at;
    if (at.startsWith('#') && x.by) effects.push({ id: x.by, label, from: soundOf(d, at, 'in'), to: heard, seen: x.seen });
    else if (at.startsWith('#')) through.push(...soundOf(d, at, 'in').flatMap((k) => outs({ row: at.slice(1) }).map((to) => ({ from: k, to, seen: x.seen }))));
    else if (at !== mixer?.id) {
      const sent = strips.flatMap((r, i) => {
        const send = controlOfParameter(d, r.cells?.[at]);
        return from[i]!.stream !== undefined && send ? [[from[i]!.stream!, send] as const] : [];
      });
      if (sent.length)
        effects.push({ id: at, label, from: sent.map(([k]) => k), to: x.to?.flatMap((p) => soundOf(d, p, 'out')) ?? heard, sends: Object.fromEntries(sent), seen: x.seen });
    }
  }
  return {
    ...(tracks.some((t) => 'level' in t || 'pan' in t) ? { mix: { tracks, to: heard, seen: (mixer && read[mixer.id]?.seen) ?? seen } } : {}),
    ...(through.length ? { through } : {}),
    ...(effects.length ? { effects } : {}),
  };
}
