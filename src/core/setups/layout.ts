// Where a setup's graph draws its nodes, and how its wires between the same two nodes keep apart (decision 050): the
// signal runs left to right, from the devices that only play, through the audio interfaces, to the computer; parallel
// wires take lanes either side of the line between their nodes. What only plays stands below the interfaces' line, so
// its own wires to the computer pass them by.
import { COMPUTER } from '../format/library';
import type { Node, Wire } from './setup';

/** The distance between columns and between rows, in the graph's units (pixels at zoom 1). */
export const COLUMN = 340;
export const ROW = 120;
/** The distance between lanes of wires between the same two nodes. */
export const LANE = 18;

/** The column a node stands in: 0 a device that only plays or listens, 1 an audio interface, 2 the computer. */
export function columnOf(node: string, wires: readonly Wire[]): 0 | 1 | 2 {
  if (node === COMPUTER) return 2;
  return wires.some((w) => w.signal === 'audio' && w.via === 'usb' && (w.from === node || w.to === node)) ? 1 : 0;
}

/** Each node's place: its column, then its row by title, each column centred on the computer's line, the first below it when the interfaces stand on it. */
export function placesOf(nodes: readonly Node[], wires: readonly Wire[]): ReadonlyMap<string, { readonly x: number; readonly y: number }> {
  const columns: Node[][] = [[], [], []];
  for (const n of nodes) columns[columnOf(n.id, wires)]!.push(n);
  const at = new Map<string, { x: number; y: number }>();
  columns.forEach((column, c) => {
    column.sort((a, b) => a.title.localeCompare(b.title));
    const below = c === 0 && columns[1]!.length ? (columns[1]!.length / 2 + 0.75) * ROW : 0;
    column.forEach((n, r) => at.set(n.id, { x: c * COLUMN, y: below + (r - (column.length - 1) / 2) * ROW }));
  });
  return at;
}

/**
 * Each wire's lane: its offset from the line between its two nodes, measured to the left of the way from the earlier
 * name to the later, so a wire and its return take different sides; wires alone between their nodes take the line.
 */
export function lanesOf(wires: readonly Wire[]): ReadonlyMap<string, number> {
  const pairs = new Map<string, Wire[]>();
  for (const w of wires) {
    const pair = [w.from, w.to].sort().join('|');
    pairs.set(pair, [...(pairs.get(pair) ?? []), w]);
  }
  const lanes = new Map<string, number>();
  for (const group of pairs.values()) {
    group.forEach((w, i) => {
      const offset = (i - (group.length - 1) / 2) * LANE;
      // measured from the earlier name's side: a wire the other way flips, so its offset reads the same on the page
      lanes.set(w.key, w.from <= w.to || offset === 0 ? offset : -offset);
    });
  }
  return lanes;
}

/** A node's box in the graph: its top left corner and its size. */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/**
 * A wire drawn from one box to the other in its lane: a curve that leaves the line between the boxes' centres by its
 * offset (to the left of its way, as `lanesOf` measures), its ends on the boxes' edges; where its label sits, and its
 * path as SVG draws it.
 */
export function wirePath(from: Box, to: Box, lane: number): { readonly path: string; readonly x: number; readonly y: number } {
  const a = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const b = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  // the left of the way from `from` to `to`, on a page whose y runs down
  const n = { x: dy / len, y: -dx / len };
  const shift = (p: { x: number; y: number }, by: number) => ({ x: p.x + n.x * by, y: p.y + n.y * by });
  const s = edge(from, shift(a, lane / 2), dx, dy);
  const t = edge(to, shift(b, lane / 2), -dx, -dy);
  const c = shift({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, lane);
  const r = (v: number) => Math.round(v * 10) / 10;
  return { path: `M ${r(s.x)} ${r(s.y)} Q ${r(c.x)} ${r(c.y)} ${r(t.x)} ${r(t.y)}`, x: r(0.25 * s.x + 0.5 * c.x + 0.25 * t.x), y: r(0.25 * s.y + 0.5 * c.y + 0.25 * t.y) };
}

/** Where a ray from a point inside a box, going (dx, dy), leaves it. */
function edge(box: Box, p: { x: number; y: number }, dx: number, dy: number): { x: number; y: number } {
  const ts = [
    dx > 0 ? (box.x + box.width - p.x) / dx : dx < 0 ? (box.x - p.x) / dx : Infinity,
    dy > 0 ? (box.y + box.height - p.y) / dy : dy < 0 ? (box.y - p.y) / dy : Infinity,
  ].filter((t) => t >= 0);
  const t = ts.length ? Math.min(...ts) : 0;
  return { x: p.x + dx * t, y: p.y + dy * t };
}
