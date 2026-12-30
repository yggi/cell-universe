/**
 * A setup said in the one structure (decision 207): each device a node whose rows are its jacks, a line a signal, what
 * comes in at its left and what goes out at its right; each route a wire between two of them, each USB cable one wire
 * into a row of its own on this computer, what it holds inside it; the controls bound a wire from the controller to what
 * they turn. A wire's ends are addresses (`[[devices/ep-133#output.audio.out]]`). What a wire is besides its ends (its
 * check, its clock, what passes on it) stands beside the graph, by the wires of the setup it draws. Pure.
 */
import { isHost, SIGNAL_NAMES, type SetupPage } from '../format/library';
import type { Direction, PortSignal } from '../devices/jacks';
import { addressOf, audio, clock, controls, data, midi, network, usb, wireIds, type Graph, type Row, type Signal } from '../graph';
import { columnsOf } from './layout';
import type { Node, Wire } from './setup';

/** The row a device's USB cable leaves from: one for all it carries, whichever way. */
export const USB_ROW = 'usb';
/** This computer's end of a device's USB cable: a row a cable, as a port takes one. */
export const usbRowOf = (device: string): string => `${USB_ROW} ${device}`;
/** A cable to this computer: MIDI and sound, whatever of them it carries. */
const CABLE = usb([midi(), audio(2)]);
/** Where controls bound leave a controller, and where they enter what they turn. */
export const CONTROLS_ROW = 'controls';
/** Where a route ends whose words no jack is known by. */
const looseRow = (signal: PortSignal, direction: Direction) => `${direction} ${signal}`;

const SAID: Record<PortSignal, (channels?: number) => Signal> = {
  audio: (n) => audio(n ?? 2),
  midi: () => midi(),
  clock: () => clock,
  storage: () => data,
  network: () => network,
};

/** A wire as drawn, and what of the setup it stands for: a USB cable all it carries, a route itself, or controls bound. */
export interface SetupLine {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly wires: readonly Wire[];
  readonly usb?: true;
  readonly controls?: NonNullable<SetupPage['controls']>;
}

export interface SetupGraph {
  readonly graph: Graph;
  readonly lines: readonly SetupLine[];
  /** Each device's column, so its net runs the way its sound does (`columnsOf`). */
  readonly ranks: Readonly<Record<string, number>>;
}

export function setupGraphOf(nodes: readonly Node[], wires: readonly Wire[], bound: SetupPage['controls'] = []): SetupGraph {
  const title = (id: string) => nodes.find((n) => n.id === id)?.title ?? id;
  const lines: (Omit<SetupLine, 'id'> & { readonly fromRow: string; readonly toRow: string })[] = [];
  for (const cable of new Set(wires.filter((w) => w.via === 'usb').map((w) => w.cable))) {
    const held = wires.filter((w) => w.cable === cable);
    const [w] = held;
    const [from, to] = isHost(w!.from) ? [w!.to, w!.from] : [w!.from, w!.to];
    lines.push({ from, fromRow: USB_ROW, to, toRow: usbRowOf(from), wires: held, usb: true });
  }
  for (const w of wires)
    if (w.via === 'cable') lines.push({ from: w.from, fromRow: w.out ?? looseRow(w.signal, 'out'), to: w.to, toRow: w.in ?? looseRow(w.signal, 'in'), wires: [w] });
  const has = (id: string) => nodes.some((n) => n.id === id);
  const turned = bound.filter((c) => has(c.from) && has(c.to) && c.from !== c.to);
  for (const pair of new Set(turned.map((c) => `${c.from}>${c.to}`))) {
    const held = turned.filter((c) => `${c.from}>${c.to}` === pair);
    lines.push({ from: held[0]!.from, fromRow: CONTROLS_ROW, to: held[0]!.to, toRow: CONTROLS_ROW, wires: [], controls: held });
  }

  const rowsOf = (n: Node): Row[] => {
    const at = (s: 'in' | 'out', id: string, label: string, signal: Signal): Row => ({ id, label, [s]: [signal] });
    const jacks = n.anchors.filter((a) => !a.jack.usb).map((a) => at(a.stream.direction, a.key, a.label, SAID[a.stream.signal](a.stream.channels)));
    const cables = lines.filter((l) => l.usb && l.to === n.id).map((l) => at('in', usbRowOf(l.from), `USB · ${title(l.from)}`, CABLE));
    const own = !isHost(n.id) && n.anchors.some((a) => a.jack.usb) ? [at('out', USB_ROW, 'USB', CABLE)] : [];
    const known = [...own, ...cables, ...jacks];
    // (a route to a jack by no known name, or of a device nothing is known of, has a line all the same)
    const loose = wires
      .filter((w) => w.via === 'cable')
      .flatMap((w) => [
        ...(w.from === n.id && !w.out ? [at('out', looseRow(w.signal, 'out'), `${SIGNAL_NAMES[w.signal]}, by no jack known`, SAID[w.signal]())] : []),
        ...(w.to === n.id && !w.in ? [at('in', looseRow(w.signal, 'in'), `${SIGNAL_NAMES[w.signal]}, by no jack known`, SAID[w.signal]())] : []),
      ]);
    const turns = lines.some((l) => l.controls && l.from === n.id);
    const taken = lines.some((l) => l.controls && l.to === n.id);
    const knobs: Row[] = turns || taken ? [{ id: CONTROLS_ROW, label: 'Controls', ...(taken ? { in: [controls] } : {}), ...(turns ? { out: [controls] } : {}) }] : [];
    return [...known, ...loose.filter((r, i) => loose.findIndex((x) => x.id === r.id) === i), ...knobs];
  };
  const ids = wireIds(lines);
  return {
    graph: {
      ports: [],
      nodes: nodes.map((n) => ({ id: n.id, title: n.title, rows: rowsOf(n) })),
      wires: lines.map((l) => `${addressOf(l.from, l.fromRow)} > ${addressOf(l.to, l.toRow)}`),
    },
    lines: lines.map(({ fromRow: _, toRow: __, ...l }, i) => ({ id: ids[i]!, ...l })),
    ranks: Object.fromEntries(columnsOf(nodes, wires)),
  };
}
