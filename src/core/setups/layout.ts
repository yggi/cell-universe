// Where a setup's graph draws its nodes (decisions 051 and 053, cell-universe#80, #282): the signal runs left to right,
// each device a column after the devices whose sound or notes it takes (its rank along the routes, audio first), the
// computer at the right, drawn once. Its own audio interfaces are its ports and its USB a socket, all on its left edge;
// each device's USB cable is one line from a USB row on its right; any other input on a device's left and output on its
// right. A device with no route stands in the column next to the computer, its USB cable short. Within a column the
// devices stand in the order of what feeds them, so wires cross as little as they can; between columns there is room
// for the wires' lanes and a USB cable's label. A place the person kept on the setup's page wins.
import { isHost, type Place } from '../format/library';
import type { Anchor } from '../devices/jacks';
import { insideOf } from './flow';
import type { Node, Wire } from './setup';

/** The room between nodes in a column, in the graph's units (pixels at zoom 1). */
export const GAP = 40;
/** Between columns: a wire's lane's width, the clearance its lanes keep from a node (the graph kit's router's, src/ui/graph/route.ts), and the room a USB cable's label takes beside its device. */
export const LANE = 8;
export const CLEAR = 14;
export const LABEL_ROOM = 120;
/** A node's height: its head, and a row for each stream on its taller side. */
export const HEAD = 52;
/** A node's width, and a node's that draws what passes inside it between its sides (cell-universe#282). */
export const NODE_WIDTH = 250;
export const NODE_WIDE = 310;
export const ROW = 20;

/** The row a node's USB cable is drawn from: one for all its streams over USB, whichever way they go. */
export const USB_ROW = 'usb';

/** A row of a node as the graph draws it: a stream's anchor, or (none) its USB. */
export interface Row {
  readonly key: string;
  readonly anchor?: Anchor;
}

/** A node's rows on its left and its right: the computer's all on its left, its USB first; a device's inputs on its left, its USB and outputs on its right. */
export function sidesOf(node: Node): { readonly left: readonly Row[]; readonly right: readonly Row[] } {
  const usb: Row[] = node.anchors.some((a) => a.jack.usb) ? [{ key: USB_ROW }] : [];
  const plain = node.anchors.filter((a) => !a.jack.usb).map((a): Row => ({ key: a.key, anchor: a }));
  if (isHost(node.id)) return { left: [...usb, ...plain], right: [] };
  return { left: plain.filter((r) => r.anchor!.stream.direction === 'in'), right: [...usb, ...plain.filter((r) => r.anchor!.stream.direction === 'out')] };
}

/** A node's height as the graph draws it. */
export function heightOf(node: Node): number {
  const { left, right } = sidesOf(node);
  return HEAD + ROW * Math.max(left.length, right.length);
}

/** A node's width: wider where it draws what passes inside it. */
export const widthOf = (node: Node): number => (insideOf(node).length ? NODE_WIDE : NODE_WIDTH);

/** Whether a wire is a route between two nodes (a cable), not a USB cable to the computer. */
const routeOf = (w: Wire) => w.via === 'cable' && w.from !== w.to;

/**
 * Each node's column: the computer last; a device after every device whose audio it takes (its longest path along
 * the audio routes), then after those whose MIDI or clock it takes where that makes no loop; a device on no route
 * in the column next to the computer.
 */
export function columnsOf(nodes: readonly Node[], wires: readonly Wire[]): ReadonlyMap<string, number> {
  const ids = nodes.filter((n) => !isHost(n.id)).map((n) => n.id);
  const rank = new Map(ids.map((id) => [id, 0]));
  const routes = wires.filter((w) => routeOf(w) && rank.has(w.from) && rank.has(w.to));
  const relax = (edges: readonly Wire[]) => {
    // longest paths, at most as many rounds as nodes so a loop stops
    for (let round = 0; round < ids.length; round++) {
      let moved = false;
      for (const w of edges)
        if (rank.get(w.to)! < rank.get(w.from)! + 1 && rank.get(w.from)! + 1 < ids.length) {
          rank.set(w.to, rank.get(w.from)! + 1);
          moved = true;
        }
      if (!moved) return;
    }
  };
  relax(routes.filter((w) => w.signal === 'audio'));
  // MIDI and the clock only where they run forward of what audio says, never back into a loop
  const audioRank = new Map(rank);
  relax(routes.filter((w) => w.signal !== 'audio' && audioRank.get(w.from)! <= audioRank.get(w.to)!));
  const routed = new Set(routes.flatMap((w) => [w.from, w.to]));
  const last = Math.max(0, ...ids.filter((id) => routed.has(id)).map((id) => rank.get(id)!));
  const out = new Map<string, number>();
  for (const id of ids) out.set(id, routed.has(id) ? rank.get(id)! : last);
  for (const n of nodes) if (isHost(n.id)) out.set(n.id, last + 1);
  return out;
}

/** How many wires pass each gap between columns (gap `c` after column `c`), and whether a USB cable leaves from column `c`. */
function gapsOf(columns: ReadonlyMap<string, number>, wires: readonly Wire[], count: number): { readonly lanes: number[]; readonly usb: boolean[] } {
  const lanes = Array.from({ length: count }, () => 0);
  const usb = Array.from({ length: count }, () => false);
  const cables = new Set<string>();
  for (const w of wires) {
    const a = columns.get(w.from);
    const b = columns.get(w.to);
    if (a === undefined || b === undefined) continue;
    if (w.via === 'usb') {
      if (cables.has(w.cable)) continue;
      cables.add(w.cable);
      usb[Math.min(a, b)] = true;
    }
    const [lo, hi] = a < b ? [a, b] : [b - 1, a];
    for (let g = Math.max(0, lo); g < hi && g < count; g++) lanes[g]!++;
  }
  return { lanes, usb };
}

/**
 * Each node's place: kept, else its column, each column centred on the computer's line, a device under the devices
 * that feed it as near as their order allows; `below` is what hangs under a node and moves with it (its settings,
 * cell-universe#282), room kept for it.
 */
export function placesOf(
  nodes: readonly Node[],
  wires: readonly Wire[],
  kept: readonly Place[] = [],
  below: (node: string) => number = () => 0,
): ReadonlyMap<string, { readonly x: number; readonly y: number }> {
  const at = new Map<string, { x: number; y: number }>();
  if (!nodes.length) return at;
  const col = columnsOf(nodes, wires);
  const count = Math.max(...col.values()) + 1;
  const columns: Node[][] = Array.from({ length: count }, () => []);
  for (const n of nodes) columns[col.get(n.id)!]!.push(n);
  // each column in the order of what feeds it, then of what it feeds: the mean place of its neighbours, its title last
  const order = new Map<string, number>();
  const neighbours = (id: string, before: boolean) =>
    wires
      .filter((w) => routeOf(w) && (before ? w.to === id : w.from === id))
      .map((w) => order.get(before ? w.from : w.to))
      .filter((x): x is number => x !== undefined);
  const mean = (xs: readonly number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : Infinity);
  for (const pass of [true, false])
    (pass ? columns : [...columns].reverse()).forEach((column) => {
      column.sort((a, b) => mean(neighbours(a.id, pass)) - mean(neighbours(b.id, pass)) || (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0) || a.title.localeCompare(b.title));
      column.forEach((n, i) => order.set(n.id, i));
    });
  const { lanes, usb } = gapsOf(col, wires, count);
  const high = (n: Node) => heightOf(n) + below(n.id);
  const tall = (column: readonly Node[]) => column.reduce((h, n) => h + high(n), 0) + GAP * Math.max(0, column.length - 1);
  let x = 0;
  columns.forEach((column, c) => {
    let y = -tall(column) / 2;
    for (const n of column) {
      at.set(n.id, { x, y: Math.round(y) });
      y += high(n) + GAP;
    }
    const width = Math.max(NODE_WIDTH, ...column.map(widthOf));
    x += width + Math.max(2 * CLEAR + LANE * lanes[c]!, usb[c] ? LABEL_ROOM : 0, 80);
  });
  for (const p of kept) if (at.has(p.node)) at.set(p.node, { x: p.x, y: p.y });
  return at;
}
