/**
 * What a play's net says beyond its nodes (decision 207, step 4): whose each wire is and where a processor put on it
 * goes, what a part passes on its way, and where a processor dragged lands. Read from the play's places and the net's
 * own wires; nothing of it is kept. Pure.
 */
import { NET_ROW } from '../graph';
import type { Net, NetNode, NetWire } from '../graph';
import type { PlayGraph, PlayPlace } from './play-graph';
import type { ChainPlace } from './stage-graph';

/** What is known of a place of the play, by a node's id and a row's. */
export const placeIn = (p: PlayGraph, node: string, row?: string): PlayPlace | undefined => p.places[row === undefined ? node : `${node}/${row}`];

/** Whose a wire is: a part's, or a group's past its mixer; its colour; where a processor put on it goes, where one can be. */
export interface PlayWire {
  readonly part?: string;
  readonly colour?: string;
  readonly at?: ChainPlace;
}

/**
 * What passes on a wire, by what it comes out of (decision 189): notes, past one of a part's processors or the play's own
 * (`after`) or as they come from the score; what a controller plays; or sound: out of a part's instruments or its
 * recording, a group's or the play's mixer, a shared effect, or past the processors of any of them.
 */
export type WirePassage =
  | { readonly is: 'notes'; readonly part?: string; readonly after?: ChainPlace }
  | { readonly is: 'played'; readonly part?: string; readonly page?: string; readonly node: string }
  | { readonly is: 'sound'; readonly of: 'part' | 'group'; readonly part: string; readonly past: boolean }
  | { readonly is: 'sound'; readonly of: 'send'; readonly send: number; readonly past: boolean }
  | { readonly is: 'sound'; readonly of: 'main'; readonly past: boolean };

/** What passes on each wire of a play's net, by its id: what lights it as it plays. */
export function playPassages(p: PlayGraph, net: Net, wires: ReadonlyMap<string, PlayWire>): ReadonlyMap<string, WirePassage> {
  const by = new Map(net.nodes.map((n) => [n.id, n]));
  return new Map(
    net.wires.flatMap((w): [string, WirePassage][] => {
      const part = wires.get(w.id)?.part;
      const from = by.get(w.from);
      // (the step it comes out of: the last of a chain's, else the node itself)
      const last = from?.rows.find((r) => r.id === w.fromRow)?.of?.node ?? w.from;
      const place = placeIn(p, last);
      const of = part === undefined ? {} : { part };
      if (w.kind !== 'audio') {
        if (place?.kind === 'source') return [[w.id, { is: 'played', ...of, node: last, ...(place.page === undefined ? {} : { page: place.page }) }]];
        return [[w.id, { is: 'notes', ...of, ...(place?.at ? { after: place.at } : {}) }]];
      }
      const send = /^send-(\d+)/.exec(w.from === 'mix' ? w.fromRow : last)?.[1];
      if (send !== undefined) return [[w.id, { is: 'sound', of: 'send', send: Number(send), past: w.from !== 'mix' }]];
      if (w.from === 'mix' || place?.at?.chain === 'main') return [[w.id, { is: 'sound', of: 'main', past: w.from !== 'mix' }]];
      if (part === undefined) return [];
      const group = place?.kind === 'bus' || place?.at?.chain === 'group';
      return [[w.id, { is: 'sound', of: group ? 'group' : 'part', part, past: place?.at !== undefined }]];
    }),
  );
}

/** What a row of the net is of: a step's own place, a line's, else its node's. */
const rowPlace = (p: PlayGraph, n: NetNode | undefined, row: string): PlayPlace | undefined => {
  const of = n?.rows.find((r) => r.id === row)?.of;
  return of ? (placeIn(p, of.node, of.row) ?? placeIn(p, of.node)) : undefined;
};

/** The place at the end of a wire's chain, by where it goes in: before a processor, else past the last of what it comes from. */
function wirePlace(p: PlayGraph, net: Net, w: NetWire): ChainPlace | undefined {
  // (a controller comes in beside the part's own notes, and a send goes where it is sent: nothing is put on either)
  if (w.from.startsWith('input-') || w.fromRow.startsWith('send-') || w.toRow.startsWith('send-')) return undefined;
  const nodeOf = (id: string) => net.nodes.find((n) => n.id === id);
  const to = nodeOf(w.to);
  const step = to?.rows.find((r) => r.id === w.toRow)?.of?.node;
  const first = to?.chain ? to.rows[0]!.of!.node : step;
  const before = first !== undefined ? placeIn(p, first)?.at : undefined;
  if (before) return before;
  const from = nodeOf(w.from);
  const last = from?.rows.find((r) => r.id === w.fromRow)?.of?.node;
  const after = last !== undefined ? placeIn(p, last)?.at : undefined;
  const kind = placeIn(p, w.to)?.kind;
  const part = rowPlace(p, from, w.fromRow)?.part ?? rowPlace(p, to, w.toRow)?.part;
  const chain: ChainPlace['chain'] | undefined =
    // (one of several instruments has a place an instrument, none of its own)
    kind === 'device' || w.to.startsWith('voice-')
      ? 'events'
      : kind === 'output'
        ? 'main'
        : (kind === 'mix' || kind === 'bus') && part !== undefined
          ? p.places[w.from]?.kind === 'bus' || after?.chain === 'group'
            ? 'group'
            : 'audio'
          : undefined;
  if (!chain) return undefined;
  return { chain, ...(chain !== 'main' && part !== undefined ? { part } : {}), index: after?.chain === chain ? after.index + 1 : 0 };
}

/** Each wire of a play's net, by its id. */
export function playWires(p: PlayGraph, net: Net): ReadonlyMap<string, PlayWire> {
  const by = new Map(net.nodes.map((n) => [n.id, n]));
  return new Map(
    net.wires.map((w) => {
      const a = rowPlace(p, by.get(w.from), w.fromRow);
      const b = rowPlace(p, by.get(w.to), w.toRow);
      const of = a?.part !== undefined ? a : b;
      const at = wirePlace(p, net, w);
      return [w.id, { ...(of?.part !== undefined ? { part: of.part } : {}), ...(of?.colour ? { colour: of.colour } : {}), ...(at ? { at } : {}) }];
    }),
  );
}

/** Every node and wire a part's notes or sound pass, by id: what is lit as it is followed (decision 189), up to the mixer it ends in. */
export function playPath(p: PlayGraph, net: Net, wires: ReadonlyMap<string, PlayWire>, part: string): { readonly nodes: ReadonlySet<string>; readonly wires: ReadonlySet<string> } {
  const on = new Set(net.wires.filter((w) => wires.get(w.id)?.part === part).map((w) => w.id));
  const nodes = new Set(net.nodes.filter((n) => p.places[n.id]?.part === part || n.rows.some((r) => r.step && r.of && placeIn(p, r.of.node)?.part === part)).map((n) => n.id));
  for (const w of net.wires) if (on.has(w.id)) (nodes.add(w.from), nodes.add(w.to));
  // (the groups it is in, their sound on to the mixer: round after round, a group standing in another)
  const buses = new Set(Object.values(p.places).flatMap((x) => (x.kind === 'bus' ? [x.part] : [])));
  const further = net.wires.filter((w) => buses.has(wires.get(w.id)?.part));
  for (let k = 0; k < buses.size * 2; k++) for (const w of further) if (nodes.has(w.from)) (on.add(w.id), nodes.add(w.to));
  if (nodes.has('arrange')) for (const w of net.wires) if (w.to === 'arrange') (on.add(w.id), nodes.add(w.from));
  return { nodes, wires: on };
}

/**
 * Where a processor or an effect dragged lands, its top let go at `y` (decision 189 step 4): in its own chain at the place
 * its middle falls among the others', or in the chain of the same kind of the part it was let go nearest to; undefined
 * where it can't go or stays put.
 */
export function playDrop(p: PlayGraph, net: Net, id: string, y: number): ChainPlace | undefined {
  const at = placeIn(p, id)?.at;
  if (!at) return undefined;
  /** Each step of a chain of this kind, as it is laid. */
  const laid = net.nodes.flatMap((n) =>
    (n.chain ? n.rows.filter((r) => r.step) : n.plain ? n.rows : []).flatMap((r) => {
      const place = r.of && placeIn(p, r.of.node)?.at;
      const [top, high] = n.chain ? [n.y + r.y - NET_ROW / 2, r.h] : [n.y, n.h];
      return place?.chain === at.chain ? [{ id: r.of!.node, part: place.part, top, low: top + high }] : [];
    }),
  );
  const own = laid.find((x) => x.id === id);
  if (!own) return undefined;
  const middle = y + (own.low - own.top) / 2;
  /** How far from where a part's chain of this kind stands: its steps, or the wire one would go on. */
  const by = new Map(net.nodes.map((n) => [n.id, n]));
  const spans = new Map<string | undefined, { top: number; low: number }>();
  const stand = (part: string | undefined, top: number, low: number) => {
    const had = spans.get(part);
    spans.set(part, { top: Math.min(top, had?.top ?? top), low: Math.max(low, had?.low ?? low) });
  };
  for (const x of laid) if (x.part !== at.part || x.id !== id) stand(x.part, x.top, x.low);
  const alone = !spans.has(at.part);
  if (at.chain === 'events' || at.chain === 'audio') {
    const wires = playWires(p, net);
    for (const w of net.wires) {
      const on = wires.get(w.id)?.at;
      if (on?.chain !== at.chain || on.part === at.part || laid.some((x) => x.part === on.part)) continue;
      const n = by.get(w.from)!;
      const end = n.y + n.rows.find((r) => r.id === w.fromRow)!.y;
      stand(on.part, end, end);
    }
  }
  stand(at.part, own.top + (alone ? (own.low - own.top) / 2 : 0), alone ? (own.top + own.low) / 2 : own.low);
  const far = (s: { top: number; low: number }) => Math.max(0, s.top - middle, middle - s.low);
  const part = [...spans].reduce((best, x) => (far(x[1]) < far(spans.get(best)!) ? x[0] : best), at.part);
  // (its place counted among the others, as the chain will be once it is taken out of it)
  const index = laid.filter((x) => x.id !== id && x.part === part && (x.top + x.low) / 2 < middle).length;
  return part === at.part && index === at.index ? undefined : { chain: at.chain, ...(part !== undefined ? { part } : {}), index };
}
