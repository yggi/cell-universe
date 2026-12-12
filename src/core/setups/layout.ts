// Where a setup's graph draws its nodes (decisions 051 and 053, cell-universe#80): the signal runs left to right, from
// the devices that only play, through the audio interfaces, to the computer at the right, drawn once. Its own audio
// interfaces are its ports and its USB a socket, all on its left edge; each device's USB cable is one line from a USB
// row on its right; any other input on a device's left and output on its right. What only plays stands below the
// interfaces, so its own wires to the computer pass them by. A place the person kept on the setup's page wins.
import { isHost, type Place } from '../format/library';
import type { Anchor } from '../devices/jacks';
import type { Node, Wire } from './setup';

/** The distance between columns, and between nodes in a column, in the graph's units (pixels at zoom 1). */
export const COLUMN = 480;
export const GAP = 48;
/** A node's height: its head, and a row for each stream on its taller side. */
export const HEAD = 52;
/** A node's width, and a node's that draws what passes inside it between its sides (cell-universe#282). */
export const NODE_WIDTH = 250;
export const NODE_WIDE = 330;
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

/** The column a node stands in: 0 a device that only plays or listens, 1 an audio interface, 2 the computer. */
export function columnOf(node: string, wires: readonly Wire[]): 0 | 1 | 2 {
  if (isHost(node)) return 2;
  return wires.some((w) => w.signal === 'audio' && w.via === 'usb' && (w.from === node || w.to === node)) ? 1 : 0;
}

/**
 * Each node's place: kept, else its column, its row by title, each column centred on the computer's line, the first
 * below the second; `below` is what hangs under a node and moves with it (its settings, cell-universe#282), room kept for it.
 */
export function placesOf(
  nodes: readonly Node[],
  wires: readonly Wire[],
  kept: readonly Place[] = [],
  below: (node: string) => number = () => 0,
): ReadonlyMap<string, { readonly x: number; readonly y: number }> {
  const columns: Node[][] = [[], [], []];
  for (const n of nodes) columns[columnOf(n.id, wires)]!.push(n);
  const high = (n: Node) => heightOf(n) + below(n.id);
  const tall = (column: readonly Node[]) => column.reduce((h, n) => h + high(n), 0) + GAP * Math.max(0, column.length - 1);
  const at = new Map<string, { x: number; y: number }>();
  columns.forEach((column, c) => {
    column.sort((a, b) => a.title.localeCompare(b.title));
    let y = -tall(column) / 2 + (c === 0 && columns[1]!.length ? tall(columns[1]!) / 2 + GAP + tall(column) / 2 : 0);
    for (const n of column) {
      at.set(n.id, { x: c * COLUMN, y: Math.round(y) });
      y += high(n) + GAP;
    }
  });
  for (const p of kept) if (at.has(p.node)) at.set(p.node, { x: p.x, y: p.y });
  return at;
}
