// A device's outside (decision 214): of the setup's graph, the device and what a cable joins it to, each other device
// with the jacks in use alone; and what else each jack of it may be joined to. Pure of the views that draw it.
import { isHost, routeEnd, type Anchor, type Node, type Route, type Signal, type Wire } from '../../core';

/** The device's own jacks and the cables on them, from the setup's whole graph. */
export function outsideOf(nodes: readonly Node[], all: readonly Wire[], id: string): { readonly nodes: readonly Node[]; readonly wires: readonly Wire[] } {
  const wires = all.filter((w) => w.from === id || w.to === id);
  const used = (n: Node, a: Anchor) => a.jack.usb || wires.some((w) => (w.from === n.id && w.out === a.key) || (w.to === n.id && w.in === a.key));
  return {
    nodes: nodes
      .filter((n) => n.id === id || wires.some((w) => w.from === n.id || w.to === n.id))
      .map((n) => (n.id === id ? n : { ...n, anchors: n.anchors.filter((a) => used(n, a)) })),
    wires,
  };
}

/** Where a jack may be cabled: every other jack that takes what it gives, or gives what it takes, a device at a time. */
export function joinable(nodes: readonly Node[], id: string, at: Anchor): { readonly node: Node; readonly anchors: readonly Anchor[] }[] {
  const way = at.stream.direction === 'out' ? 'in' : 'out';
  return nodes
    .filter((n) => n.id !== id)
    .map((node) => ({ node, anchors: node.anchors.filter((a) => !a.jack.usb && a.stream.signal === at.stream.signal && a.stream.direction === way) }))
    .filter((x) => x.anchors.length);
}

/** The cable between two jacks as a setup writes it: from the one that gives to the one that takes. */
export function cableOf(a: { readonly node: Node; readonly anchor: Anchor }, b: { readonly node: Node; readonly anchor: Anchor }): Route {
  const [from, to] = a.anchor.stream.direction === 'out' ? [a, b] : [b, a];
  const [x, y] = [routeEnd(from.node, from.anchor), routeEnd(to.node, to.anchor)];
  return { from: x.node, to: y.node, signal: from.anchor.stream.signal as Signal, out: x.words, in: y.words };
}

/** The end of a wire that isn't the device's, as its page is named: an interface of this computer's its own. */
export const otherEnd = (w: Wire, id: string): string => {
  const end = w.from === id ? w.to : w.from;
  return isHost(end) && w.port && w.via !== 'usb' ? w.port : end;
};
