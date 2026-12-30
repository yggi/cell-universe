/**
 * One structure under setups, a device's inside and plays (decision 207): nodes with rows and columns, a port at either
 * end of a row, edges with one end or more at each side, and a node that may hold a graph of its own. It is declared as
 * data, its wires as text (`sequencer > synths, samples`), so a driver, a page and a layer write it the same way; the
 * views, the check and the follower read it and know no device. Pure.
 */
import { foldList } from '../layers';
import { meet, overlap, pathsNamed, signalAt, type Path, type Signal } from './signals';

/** The interface a node promises. A router sends each thing on where it belongs: by its channel, by its note, by a switch. */
export type FeatureRole = 'sequencer' | 'instrument' | 'processor' | 'effect' | 'mixer' | 'router' | 'controller' | 'recorder';

/** One thing told of every row: what kind of thing it is chooses its control. */
export interface Column {
  readonly id: string;
  readonly label: string;
  readonly is: 'level' | 'pan' | 'amount' | 'switch' | 'choice' | 'patch' | 'sample' | 'steps' | 'channel';
}

/** A line through a node: a port in, a port out, or both. A port may carry several signals (a transport and its clock). */
export interface Row {
  readonly id: string;
  readonly label: string;
  readonly in?: readonly Signal[];
  readonly out?: readonly Signal[];
  /** The row it is one of, by id, here or on the node before: a drum of the one drum track, an effect’s return into the main mix. */
  readonly of?: string;
  /** The parameter each column shows here, by the column's id; a channel's, the part of the device's that is on it. */
  readonly cells?: Readonly<Record<string, string>>;
  /** What else is set on it alone, by parameter. */
  readonly parameters?: readonly string[];
  /** The switch it passes by, and which way: one of two things a router hears. */
  readonly when?: { readonly parameter: string; readonly on: boolean };
  /** What it says where no parameter tells it. */
  readonly says?: string;
}

export interface GraphNode {
  readonly id: string;
  readonly title: string;
  /** None for a device in a setup, whose roles are its features'. */
  readonly role?: FeatureRole;
  readonly rows: readonly Row[];
  readonly columns?: readonly Column[];
  /** What is set on the whole of it, by parameter. */
  readonly parameters?: readonly string[];
  readonly says?: string;
  /** What is inside it, whose ports are its rows. */
  readonly graph?: Graph;
}

/** An address of a node that is a page, or of a row of it, as a wire names it. */
export const addressOf = (page: string, row?: string): string => `[[${page}${row === undefined ? '' : `#${row}`}]]`;

/** A wire, as text; `unsure`, why it is drawn as not known. */
export type Wire = string | { readonly wire: string; readonly unsure: string };

export interface Graph {
  /** Its own ports, named `#id` in its wires: a device's jacks. What comes `in` leaves from here inside. */
  readonly ports: readonly Row[];
  readonly nodes: readonly GraphNode[];
  readonly wires: readonly Wire[];
}

/** An end of an edge: a node's row (none, the graph's own port), and which branch of its signal it takes. */
export interface End {
  readonly node?: string;
  readonly row: string;
  readonly path: Path;
}

/** One signal between ports: several ends after it copy it, several before it merge. */
export interface Edge {
  readonly from: readonly End[];
  readonly to: readonly End[];
  readonly signal: Signal;
  readonly unsure?: string;
}

/** An end in text: `#midi-in/midi/synth1/notes`, `mixer/drum1/audio`. */
export const endText = (e: End): string => [e.node === undefined ? `#${e.row}` : `${e.node}/${e.row}`, ...e.path].join('/');
/** The port an end is on, without its branch. */
export const portText = (e: Pick<End, 'node' | 'row'>): string => endText({ ...e, path: [] });

/** A signal at a port, with what the wire said of it: `row`, whether it named the row. */
interface Place extends End {
  readonly signal: Signal;
}

const side = (r: Row, s: 'in' | 'out') => r[s] ?? [];
const placesOf = (r: Row, s: 'in' | 'out', node?: string): Place[] =>
  side(r, s).map((signal) => ({ ...(node === undefined ? {} : { node }), row: r.id, path: [signal.id], signal }));

/** What a wire's reference names, as signals leaving it or coming into it. Inside, a graph's own ports face the other way. */
function placesAt(g: Graph, ref: string, leaving: boolean): Place[] {
  const own = ref.startsWith('#');
  // (an address keeps its page's name whole, slashes and all: `[[devices/ep-133#outputs]]/1`)
  const link = /^\[\[([^\]#]+)(?:#([^\]]+))?\]\](?:\/(.+))?$/.exec(ref);
  const [head, ...rest] = link ? [link[1]!, ...(link[2] === undefined ? [] : [link[2]]), ...(link[3]?.split('/') ?? [])] : (own ? ref.slice(1) : ref).split('/');
  const s = leaving === own ? 'in' : 'out';
  const rows = own ? g.ports.filter((r) => r.id === head) : (g.nodes.find((n) => n.id === head)?.rows ?? []);
  const row = own ? head : rest[0];
  const within = own ? rest : rest.slice(1);
  const found = (row === undefined ? rows : rows.filter((r) => r.id === row)).flatMap((r) => placesOf(r, s, own ? undefined : head));
  if (!within.length) return found;
  return found.flatMap((p) => {
    // (a branch by its full path, or by its name alone where that is held once)
    const whole = signalAt({ kind: p.signal.kind, id: '', holds: [p.signal] }, within);
    if (whole) return [{ ...p, path: within, signal: whole }];
    const named = within.length === 1 ? pathsNamed(p.signal, within[0]!) : [];
    return named.length === 1 ? [{ ...p, path: [...p.path, ...named[0]!], signal: signalAt(p.signal, named[0]!)! }] : [];
  });
}

const deeper = (p: Place, path: Path): Place => ({ ...p, path: [...p.path, ...path], signal: signalAt(p.signal, path)! });
const oneNamed = (p: Place, id: string): Place | undefined => {
  const [path, more] = pathsNamed(p.signal, id);
  return path && !more ? deeper(p, path) : undefined;
};

/**
 * Where a place out and a place in join: row to row by name, else a row and the branch of its name (a track and its
 * MIDI channel), else the one branch of its kind. `alone`: neither side has another place, so no name is needed.
 */
function join(a: Place, b: Place, alone: boolean): readonly [Place, Place] | undefined {
  const at = (x: Place, y: Place) => {
    const m = meet(x.signal, y.signal);
    return m && ([deeper(x, m.from), deeper(y, m.to)] as const);
  };
  if (a.row === b.row) return at(a, b);
  const out = oneNamed(a, b.row);
  if (out) return at(out, b);
  const into = oneNamed(b, a.row);
  if (into) return at(a, into);
  if (alone) return at(a, b);
  // (the one clock of a cable needs no name; the one channel it has is not every track's)
  const unnamed = (x: Signal, y: Signal) => (x.kind === 'notes' || x.kind === 'controls') && (y.kind === 'midi' || y.kind === 'usb');
  return a.signal.kind === b.signal.kind || unnamed(a.signal, b.signal) || unnamed(b.signal, a.signal) ? undefined : at(a, b);
}

/** What a wire's text is cut at, but not within an address. */
const cut = (s: string, at: ',' | '>') => s.split(new RegExp(`${at}(?![^[]*\\]\\])`));
const refs = (s: string) => cut(s, ',').map((x) => x.trim());
const wireText = (w: Wire) => (typeof w === 'string' ? w : w.wire);

/** One wire's edges, and the references of it that join nothing. */
function edgesOfWire(g: Graph, w: Wire): { readonly edges: Edge[]; readonly loose: string[] } {
  const [left = '', right = ''] = cut(wireText(w), '>');
  const as = refs(left).map((ref) => ({ ref, places: placesAt(g, ref, true) }));
  const bs = refs(right).map((ref) => ({ ref, places: placesAt(g, ref, false) }));
  const joined = new Set<string>();
  // (by where each comes in, then by where they leave from: several into one port merge, one to several copies)
  const into = new Map<string, { readonly to: Place; readonly from: Place[] }>();
  for (const a of as)
    for (const b of bs)
      for (const x of a.places)
        for (const y of b.places) {
          const pair = join(x, y, a.places.length === 1 && b.places.length === 1);
          if (!pair) continue;
          joined.add(a.ref).add(b.ref);
          const key = endText(pair[1]);
          const at = into.get(key) ?? { to: pair[1], from: [] };
          at.from.push(pair[0]);
          into.set(key, at);
        }
  const edges = new Map<string, { readonly from: Place[]; readonly to: Place[] }>();
  for (const { to, from } of into.values()) {
    const key = from.map(endText).join(' ');
    const at = edges.get(key);
    if (at) at.to.push(to);
    else edges.set(key, { from, to: [to] });
  }
  const end = ({ node, row, path }: Place): End => ({ ...(node === undefined ? {} : { node }), row, path });
  return {
    edges: [...edges.values()].map((e) => ({ from: e.from.map(end), to: e.to.map(end), signal: e.from[0]!.signal, ...(typeof w === 'string' ? {} : { unsure: w.unsure }) })),
    loose: [...as, ...bs].map((x) => x.ref).filter((ref) => !joined.has(ref)),
  };
}

/** A graph's edges, read from its wires. */
export const edgesOf = (g: Graph): Edge[] => g.wires.flatMap((w) => edgesOfWire(g, w).edges);

/** What merges by itself: notes, controls and time; sound needs a mixer. */
const merges = (s: Signal) => !(['audio', 'mono', 'usb'] as const).some((k) => k === s.kind);
const twice = (ids: readonly string[]) => [...new Set(ids.filter((x, i) => ids.indexOf(x) !== i))];

/**
 * What is wrong with a graph, in words; empty where it stands: a wire that joins nothing, a port two edges take, sound
 * merged without a mixer, a cell of no column, what is inside a node reaching a port the node hasn't. `parameters`: those
 * there are, where that is known.
 */
export function graphProblems(g: Graph, parameters?: ReadonlySet<string>): string[] {
  const problems = [...twice(g.ports.map((p) => p.id)).map((id) => `two ports are #${id}`), ...twice(g.nodes.map((n) => n.id)).map((id) => `two nodes are ${id}`)];
  const wires = g.wires.map((w) => ({ text: wireText(w), ...edgesOfWire(g, w) }));
  for (const w of wires) for (const ref of w.loose) problems.push(`${ref} joins nothing in "${w.text}"`);
  for (const s of ['from', 'to'] as const) {
    const taken: End[] = [];
    for (const e of wires.flatMap((w) => w.edges))
      for (const end of e[s]) {
        if (taken.some((t) => portText(t) === portText(end) && overlap(t.path, end.path))) problems.push(`${endText(end)} has two edges ${s === 'from' ? 'out' : 'in'}`);
        taken.push(end);
      }
  }
  for (const e of wires.flatMap((w) => w.edges)) if (e.from.length > 1 && !merges(e.signal)) problems.push(`${e.from.map(endText).join(' and ')} merge without a mixer`);
  for (const n of g.nodes) {
    problems.push(...twice(n.rows.map((r) => r.id)).map((id) => `two rows of ${n.id} are ${id}`));
    const columns = new Set(n.columns?.map((c) => c.id));
    const named = parametersOfNode(n);
    for (const r of n.rows) for (const c of Object.keys(r.cells ?? {})) if (!columns.has(c)) problems.push(`${n.id}/${r.id} has no column ${c}`);
    if (parameters) for (const p of named) if (!parameters.has(p)) problems.push(`parameter ${p} of ${n.id} is not its own`);
    if (!n.graph) continue;
    for (const p of n.graph.ports) if (!n.rows.some((r) => r.id === p.id)) problems.push(`${n.id} has no row for its inner port #${p.id}`);
    problems.push(...graphProblems(n.graph, parameters).map((x) => `in ${n.id}: ${x}`));
  }
  return problems;
}

/** A row's cells that show a parameter, by column: all but the channel it is on, which no message tells. */
export const parameterCells = (n: GraphNode, r: Row): [string, string][] => Object.entries(r.cells ?? {}).filter(([c]) => n.columns?.find((x) => x.id === c)?.is !== 'channel');

/** Every parameter a node and its rows name, what is inside it left out. */
export const parametersOfNode = (n: GraphNode): string[] => [
  ...(n.parameters ?? []),
  ...n.rows.flatMap((r) => [...parameterCells(n, r).map(([, id]) => id), ...(r.parameters ?? []), ...(r.when ? [r.when.parameter] : [])]),
];

/** Every parameter a graph shows, at any depth. */
export const parametersIn = (g: Graph): string[] => [...new Set(g.nodes.flatMap((n) => [...parametersOfNode(n), ...(n.graph ? parametersIn(n.graph) : [])]))];

/**
 * Graphs laid over one another, bottom first: a node, a port or a wire above takes the place of the same one below, by
 * its id (a wire's, its text); `without`, what a layer takes away.
 */
export function layGraphs(layers: readonly { readonly layer: string; readonly graph?: Partial<Graph>; readonly without?: readonly string[] }[]): Graph & {
  /** The layer each node came from. */ readonly placed: ReadonlyMap<string, string>;
} {
  const fold = <T>(of: (g: Partial<Graph>) => readonly T[] | undefined, key: (x: T) => string, ref: (x: T) => string) =>
    foldList(
      layers.map((l, i) => ({
        layer: l.layer,
        items: (l.graph && of(l.graph))?.filter((x) => !layers.slice(i + 1).some((above) => above.without?.includes(ref(x)))),
      })),
      key,
    );
  const nodes = fold((g) => g.nodes, (n) => n.id, (n) => n.id); // prettier-ignore
  const ports = fold((g) => g.ports, (p) => p.id, (p) => `#${p.id}`); // prettier-ignore
  return { ports: ports.items, nodes: nodes.items, wires: fold((g) => g.wires, wireText, wireText).items, placed: nodes.from };
}
