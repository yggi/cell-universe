// The column each device of a setup stands in (decisions 051 and 053, cell-universe#80, #282): the signal runs left to
// right, each device a column after the devices whose sound or notes it takes, this computer at the right, drawn once; a
// device on no route in the column next to it, its USB cable short. Where in its column a node stands is the net's
// (`netOf`, decision 207).
import { isHost } from '../format/library';
import type { Node, Wire } from './setup';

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
