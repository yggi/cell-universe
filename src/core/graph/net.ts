/**
 * A graph as a net (decision 207): its nodes in columns by where their signals go, its jacks at either side, a row at
 * each port, and where every wire ends. A row that is another by another name is counted at its router's foot, effects one
 * after another are one node, a step a row (cell-universe#442). Laid from the edges alone:
 * it knows no device and no value. Pure.
 */
import { edgesOf, type Column, type Edge, type End, type FeatureRole, type Graph, type GraphNode, type Row } from './graph';
import type { SignalKind } from './signals';

export interface NetRow {
  /** Its id on this node: a row's own, or in a chain the step's node. */
  readonly id: string;
  readonly label: string;
  /** The graph's node and row it draws; none for what stands for several (`strands`) or a jack's. */
  readonly of?: { readonly node: string; readonly row: string };
  /** Where its ports are, from the node's top: the middle of its line. */
  readonly y: number;
  /** How high it stands: its line, and a strip under it where it shows what it holds. */
  readonly h: number;
  readonly strip?: true;
  /** Where only what comes in or goes out has a line: it shares its height with one on the other side (`NetOptions.facing`). */
  readonly side?: 'in' | 'out';
  /** One of the nodes a chain stands for, not a line of its own. */
  readonly step?: true;
  readonly in?: SignalKind;
  readonly out?: SignalKind;
  /** One of the row over it: drawn a step in. */
  readonly inner?: true;
  /** The row over it, by id, where it is one of that and has no way in or out of its own. */
  readonly within?: string;
  readonly cells: Readonly<Record<string, string>>;
  /** A word on it where no column tells it. */
  readonly note?: string;
  /** The switch it passes by. */
  readonly when?: Row['when'];
}

export interface NetColumn extends Column {
  readonly wide: number;
}

export interface NetNode {
  readonly id: string;
  readonly title: string;
  readonly role?: FeatureRole;
  /** A jack of what the graph is inside of, by its id, and the side it stands on. */
  readonly jack?: { readonly id: string; readonly side: 'in' | 'out' };
  /** One line through it, on its title: a jack of one signal, an effect of its own. */
  readonly plain?: true;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The column it was given (`NetOptions.ranks`): what stands in one is one column of the grid. */
  readonly rank?: number;
  readonly columns: readonly NetColumn[];
  readonly rows: readonly NetRow[];
  /** Whether a graph is inside it. */
  readonly opens?: true;
  /** Whether it is several nodes in turn, a row each; where they have a line for each of the same rows, those under them. */
  readonly chain?: true;
  /** How high its lines are, where not `NET_ROW`. */
  readonly line?: number;
  /** Room at its foot for what else is said of it (`NetOptions.room`). */
  readonly foot?: number;
  /** Room at its foot for what it holds, where it is one line itself. */
  readonly strip?: true;
  /** What its foot says of the rows that are others by another name: how many are left out, or that they are shown. */
  readonly aliases?: string;
}

export interface NetWire {
  readonly id: string;
  readonly kind: SignalKind;
  readonly from: string;
  readonly fromRow: string;
  readonly to: string;
  readonly toRow: string;
  /** The switch it is heard by, from the row at either end. */
  readonly when?: Row['when'];
  /** One of several ends of one edge here: it parts, or they meet. */
  readonly parts?: true;
  readonly meets?: true;
  readonly unsure?: string;
}

export interface Net {
  readonly nodes: readonly NetNode[];
  readonly wires: readonly NetWire[];
  readonly width: number;
  readonly height: number;
}

export interface NetOptions {
  /** Rows that are another by another name, each to that one's id: a channel with no instrument of its own. Left out and counted, but where `all`. */
  readonly alias?: Readonly<Record<string, string>>;
  /** The aliases drawn too, on what takes them apart, each wired to what it plays. */
  readonly all?: boolean;
  /** Nodes with nothing in them now, by id: a wire goes on where each stood. */
  readonly passed?: ReadonlySet<string>;
  /** Columns shown though no row has a parameter there, `node/column`: something else says what they hold. */
  readonly columns?: ReadonlySet<string>;
  /** What a row says now in place of its own word, by `node/row`. */
  readonly notes?: Readonly<Record<string, string>>;
  /** What a node is called now, by its id. */
  readonly titles?: Readonly<Record<string, string>>;
  /** The column of each node, by its id, where what it is says more of that than how far its signal has come: a play's instruments in one, however many processors a part has. */
  readonly ranks?: Readonly<Record<string, number>>;
  /** Each node's rows in at its left and rows out at its right, side by side in lines this high: a device's jacks. */
  readonly facing?: number;
  /** Room each node needs besides its rows, by its id: in its head beside its title, between its two sides, at its foot. */
  readonly room?: Readonly<Record<string, { readonly head?: number; readonly between?: number; readonly foot?: number }>>;
  /** Where nodes were put by hand, by id; the others stand where the net says. */
  readonly placed?: Readonly<Record<string, { readonly x: number; readonly y: number }>>;
  /** Room between two columns at least: what is said on a wire. */
  readonly gap?: number;
  /** What shows what it holds, in a strip under its line: a node of one line or a step by its id, a row by `node/row`. */
  readonly strips?: ReadonlySet<string>;
}

/** Sizes, in the graph's units (pixels at zoom 1). */
export const NET_HEAD = 46;
export const NET_ROW = 30;
export const NET_COLUMNS = 18;
export const NET_FOLD = 22;
export const NET_STRIP = 34;
const FOOT = 8;
/** Between two columns: what the wires that turn there need, a lane each beside what is kept clear (the kit's router). */
const GAP = { clear: 36, lane: 8, most: 84 };
const GAP_Y = 26;
/** How wide words are drawn, a character of a label, of a note and of a title; what a node is at least, a jack always. */
const WORDS = { label: 6.9, note: 6.1, title: 7.4 };
const SIDES = 24;
const LEAST = 116;
/** How wide a chain is at least, its head said on one line, and what shows what it holds: held notes, a sequence's steps. */
const CHAIN = 150;
const HOLDS = 210;
const JACK = 136;
const WIDE: Record<Column['is'], number> = { level: 54, pan: 38, amount: 50, switch: 38, choice: 84, patch: 104, sample: 84, steps: 120, channel: 44 };

/** A step inside: every node a wire may join, a jack a node of its own on each side. */
interface Draft {
  readonly id: string;
  readonly title: string;
  readonly role?: FeatureRole;
  readonly jack?: NetNode['jack'];
  readonly columns: readonly Column[];
  rows: Omit<NetRow, 'y' | 'h'>[];
  opens?: true;
  chain?: true;
  aliases?: string;
}
type Line = Omit<NetWire, 'id'>;

/** The edges as drawn: an alias's left out or led to what it plays, what stood in a passed node's place joined over it. */
function edgesLeft(g: Graph, alias: Readonly<Record<string, string>>, all: boolean, passed: ReadonlySet<string>): Edge[] {
  const nodeOf = (e: End) => g.nodes.find((n) => n.id === e.node);
  const out = (e: End) => (e.node === undefined ? e.path.some((p) => p in alias) : e.row in alias || (nodeOf(e)?.rows.find((r) => r.id === e.row)?.of ?? '') in alias);
  let edges = edgesOf(g)
    .map((e) => ({ ...e, from: e.from.filter((x) => !out(x)), to: e.to.filter((x) => !out(x)) }))
    .filter((e) => e.from.length && e.to.length);
  if (all)
    for (const n of g.nodes.filter((x) => x.role === 'router'))
      for (const r of n.rows.filter((x) => x.id in alias)) {
        const plays = edges.findIndex((e) => e.to.some((x) => x.row === alias[r.id] && nodeOf(x)?.role === 'instrument'));
        if (plays >= 0) edges[plays] = { ...edges[plays]!, from: [...edges[plays]!.from, { node: n.id, row: r.id, path: ['notes'] }] };
      }
  for (const id of passed) {
    const into = edges.filter((e) => e.to.some((x) => x.node === id));
    const on = edges.filter((e) => e.from.some((x) => x.node === id));
    edges = [
      ...edges.filter((e) => !into.includes(e) && !on.includes(e)),
      ...into.map((e) => ({ ...e, to: [...e.to.filter((x) => x.node !== id), ...on.flatMap((o) => o.to)] })).filter((e) => e.to.length),
    ];
  }
  return edges;
}

/** What stands in turn as one node, and what that is called. */
const IN_TURN: Partial<Record<FeatureRole, string>> = { effect: 'Effects', processor: 'Processors' };

/** Effects, or processors, one after another, by the first: drawn as one node. Each row of the one goes on to the same row of the next (of one row, whatever it is called), and nothing else comes between. */
function chainsOf(g: Graph, edges: readonly Edge[], passed: ReadonlySet<string>): string[][] {
  const through = (r: Row) => !!r.in && !!r.out;
  const able = new Map(
    g.nodes
      .filter((n) => !passed.has(n.id) && !n.graph && n.role && IN_TURN[n.role] && n.rows.some(through) && n.rows.every((r) => through(r) || (!r.in && !r.out)))
      .map((n) => [n.id, n]),
  );
  const alike = (a: GraphNode, b: GraphNode) =>
    a.role === b.role && a.rows.length === b.rows.length && (a.rows.length === 1 || a.rows.every((r, i) => r.id === b.rows[i]!.id && through(r) === through(b.rows[i]!)));
  const next = new Map<string, string>();
  for (const a of able.values()) {
    const on = edges.filter((e) => e.from.some((x) => x.node === a.id));
    const to = able.get(on[0]?.to[0]?.node ?? '');
    if (!to || to === a || !alike(a, to) || on.length !== a.rows.filter(through).length) continue;
    if (on.every((e) => e.from.length === 1 && e.to.length === 1 && e.to[0]!.node === to.id && (a.rows.length === 1 || e.from[0]!.row === e.to[0]!.row))) next.set(a.id, to.id);
  }
  const fed = new Set(next.values());
  return [...next.keys()].filter((id) => !fed.has(id)).map((id) => {
    const chain = [id];
    for (let at = next.get(id); at !== undefined; at = next.get(at)) chain.push(at);
    return chain;
  }); // prettier-ignore
}

/** Its nodes and jacks with their rows, and a line for each pair of ends, before anything has a place. */
function drafted(g: Graph, o: NetOptions): { readonly nodes: Draft[]; readonly lines: Line[] } {
  const alias = o.alias ?? {};
  const passed = o.passed ?? new Set();
  const edges = edgesLeft(g, alias, !!o.all, passed);
  const chains = chainsOf(g, edges, passed);
  const chainOf = new Map(chains.flatMap((c) => c.map((id) => [id, c] as const)));
  const nodes = new Map<string, Draft>();
  const title = (n: GraphNode) => o.titles?.[n.id] ?? n.title;
  const label = (id: string) => g.nodes.flatMap((n) => n.rows).find((r) => r.id === id)?.label ?? id;

  const rowsOf = (n: GraphNode): Draft['rows'] =>
    n.rows
      .filter((r) => !(r.id in alias || (r.of ?? '') in alias) || (o.all && n.role === 'router'))
      .map((r) => ({ r, note: o.notes?.[`${n.id}/${r.id}`] ?? r.says }))
      .map(({ r, note }) => ({
        id: r.id,
        label: r.label,
        of: { node: n.id, row: r.id },
        ...(r.in ? { in: r.in[0]!.kind } : {}),
        ...(r.out ? { out: r.out[0]!.kind } : {}),
        ...(r.of !== undefined && n.rows.some((x) => x.id === r.of) ? { inner: true as const, ...(r.in || r.out ? {} : { within: r.of }) } : {}),
        cells: r.cells ?? {},
        ...(note ? { note } : {}),
        ...(r.when ? { when: r.when } : {}),
      }));
  for (const n of g.nodes) {
    if (passed.has(n.id)) continue;
    const chain = chainOf.get(n.id);
    if (chain && chain[0] !== n.id) continue;
    if (chain) {
      const steps = chain.map((id) => g.nodes.find((x) => x.id === id)!);
      const columns = steps.flatMap((s) => s.columns ?? []).filter((c, i, all) => all.findIndex((x) => x.id === c.id) === i);
      nodes.set(n.id, {
        id: `chain-${n.id}`,
        title: IN_TURN[n.role!]!,
        role: n.role!,
        columns,
        rows:
          n.rows.length === 1
            ? steps.map((s) => ({ ...rowsOf(s)[0]!, id: s.id, label: title(s), step: true as const }))
            : [
                ...steps.map((s) => ({ id: s.id, label: title(s), of: { node: s.id, row: s.rows[0]!.id }, cells: {}, step: true as const, ...(s.says ? { note: s.says } : {}) })),
                // (a line for each row they share, by the last of them, each step's cells on it)
                ...rowsOf(steps.at(-1)!).map((r) => ({ ...r, cells: Object.assign({}, ...steps.map((s) => s.rows.find((x) => x.id === r.id)!.cells ?? {})) as NetRow['cells'] })),
              ],
        chain: true,
      });
      continue;
    }
    const gone = n.role === 'router' ? n.rows.filter((r) => r.id in alias) : [];
    const as = [...new Set(gone.map((r) => label(alias[r.id]!)))].join(', ');
    nodes.set(n.id, {
      id: n.id,
      title: title(n),
      ...(n.role ? { role: n.role } : {}),
      columns: n.columns ?? [],
      rows: rowsOf(n),
      ...(n.graph ? { opens: true as const } : {}),
      ...(gone.length ? { aliases: o.all ? `${gone.length} as ${as}: leave them out` : `${gone.length} more, as ${as}` } : {}),
    });
  }

  /** Where an end is drawn: a jack's row made as it is come to. */
  const at = (e: End, side: 'in' | 'out', kind: SignalKind): { readonly node: string; readonly row: string } => {
    if (e.node !== undefined) {
      const chain = chainOf.get(e.node);
      return chain ? { node: `chain-${chain[0]}`, row: g.nodes.find((n) => n.id === e.node)!.rows.length === 1 ? e.node : e.row } : { node: e.node, row: e.row };
    }
    const id = `${side}:${e.row}`;
    const port = g.ports.find((p) => p.id === e.row);
    if (!nodes.has(id)) nodes.set(id, { id, title: port?.label ?? e.row, jack: { id: e.row, side }, columns: [], rows: [] });
    const jack = nodes.get(id)!;
    const row = e.path.join('/');
    if (!jack.rows.some((r) => r.id === row)) {
      const said = e.path.filter((p) => !['usb', 'midi', 'audio', 'notes'].includes(p));
      jack.rows.push({ id: row, label: said.length ? said.map(label).join(' ') : kind, [side === 'in' ? 'out' : 'in']: kind, cells: {} });
    }
    return { node: id, row };
  };
  const switchAt = (e: End) => g.nodes.find((n) => n.id === e.node)?.rows.find((r) => r.id === e.row)?.when;
  const pairs = edges.flatMap((e) => {
    return e.from.flatMap((a) =>
      e.to.map((b): Line => {
        const [from, to] = [at(a, 'in', e.signal.kind), at(b, 'out', e.signal.kind)];
        const when = switchAt(b) ?? switchAt(a);
        return {
          kind: e.signal.kind,
          from: from.node,
          fromRow: from.row,
          to: to.node,
          toRow: to.row,
          ...(when ? { when } : {}),
          ...(e.to.length > 1 ? { parts: true as const } : {}),
          ...(e.from.length > 1 ? { meets: true as const } : {}),
          ...(e.unsure ? { unsure: e.unsure } : {}),
        };
      }),
    );
  });

  // (between two steps of a chain nothing is drawn: they stand one under the other)
  const lines = pairs.filter((l) => l.from !== l.to);

  // (a cable's other MIDI, by its name, no wire on it: what sets the device, its updates)
  for (const n of nodes.values()) {
    if (n.jack?.side !== 'in') continue;
    const port = g.ports.find((p) => p.id === n.jack!.id);
    for (const s of port?.in ?? [])
      if (s.kind === 'usb')
        for (const x of s.holds ?? [])
          if (x.kind === 'midi' && !n.rows.some((r) => r.id.startsWith(`${s.id}/${x.id}`)))
            n.rows.push({ id: `${s.id}/${x.id}`, label: `${x.id} MIDI`.replace(/^midi MIDI$/, 'MIDI'), cells: {} });
  }
  return { nodes: [...nodes.values()], lines };
}

/** The lines that go back round a loop (an effect's return): the ones that end at a node they were reached from. */
function returns(nodes: readonly Draft[], lines: readonly Line[]): ReadonlySet<Line> {
  const back = new Set<Line>();
  const seen = new Map<string, 'on' | 'done'>();
  const visit = (id: string) => {
    seen.set(id, 'on');
    for (const l of lines) {
      if (l.from !== id) continue;
      if (seen.get(l.to) === 'on') back.add(l);
      else if (!seen.has(l.to)) visit(l.to);
    }
    seen.set(id, 'done');
  };
  const fed = new Set(lines.map((l) => l.to));
  for (const n of [...nodes.filter((x) => !fed.has(x.id)), ...nodes]) if (!seen.has(n.id)) visit(n.id);
  return back;
}

/** Each node's column: one past the furthest that feeds it; what nothing feeds just before the first it feeds, the jacks out last. */
function columnsBy(nodes: readonly Draft[], lines: readonly Line[], given: NetOptions['ranks']): Map<string, number> {
  if (given) {
    const of = (n: Draft) => (n.jack ? (n.jack.side === 'in' ? -1 : Infinity) : (given[n.chain ? n.rows[0]!.id : n.id] ?? 0));
    const used = [...new Set(nodes.map(of))].sort((a, b) => a - b);
    return new Map(nodes.map((n) => [n.id, used.indexOf(of(n))]));
  }
  const back = returns(nodes, lines);
  const on = lines.filter((l) => !back.has(l));
  const rank = new Map(nodes.map((n) => [n.id, 0]));
  for (let i = 0; i < nodes.length; i++) for (const l of on) rank.set(l.to, Math.max(rank.get(l.to)!, rank.get(l.from)! + 1));
  for (const n of nodes) {
    if (on.some((l) => l.to === n.id)) continue;
    const to = on.filter((l) => l.from === n.id).map((l) => rank.get(l.to)!);
    if (to.length) rank.set(n.id, Math.min(...to) - 1);
  }
  const last = Math.max(0, ...rank.values());
  for (const n of nodes) if (n.jack?.side === 'out') rank.set(n.id, last);
  return rank;
}

/** Whether a row's note is drawn beside its name: not where a column says more of it than its channel. */
export const noteShown = (r: Pick<NetRow, 'note' | 'cells'>, columns: readonly Column[]): boolean =>
  !!r.note && Object.keys(r.cells).every((c) => columns.find((x) => x.id === c)?.is === 'channel');

type Sized = Omit<NetNode, 'x' | 'y'>;
function sized(n: Draft, o: NetOptions): Sized {
  const { columns: declared, ...rest } = n;
  const room = o.room?.[n.id] ?? {};
  const line = o.facing && !n.jack ? o.facing : NET_ROW;
  // (an effect's one row says nothing its title doesn't, nor does one called as its node is)
  const plain = n.rows.length === 1 && !n.chain && line === NET_ROW && (!!n.jack || n.role === 'effect' || n.rows[0]!.label === n.title);
  const columns = (plain ? [] : declared)
    .filter((c) => o.columns?.has(`${n.id}/${c.id}`) || n.rows.some((r) => r.cells[c.id] !== undefined))
    .map((c) => ({ ...c, wide: WIDE[c.is] }));
  const top = NET_HEAD + (columns.length ? NET_COLUMNS : 0);
  const shows = (id: string) => (o.strips?.has(id) ? { strip: true as const } : {});
  const next = { in: top, out: top };
  const rows = n.rows.map((r) => {
    const strip = plain ? {} : shows(r.step ? r.id : `${r.of?.node}/${r.of?.row}`);
    const h = line + ('strip' in strip ? NET_STRIP : 0);
    const side = o.facing && !r.in !== !r.out ? (r.in ? ('in' as const) : ('out' as const)) : undefined;
    const from = side ? next[side] : Math.max(next.in, next.out);
    if (side !== 'out') next.in = from + h;
    if (side !== 'in') next.out = from + h;
    return { ...r, ...strip, ...(side ? { side } : {}), h, y: plain ? NET_HEAD / 2 : from + line / 2 };
  });
  const under = Math.max(next.in, next.out);
  const foot = plain ? shows(n.id) : {};
  const most = (words: readonly number[]) => Math.ceil(Math.max(0, ...words));
  const labels = (on: readonly { readonly label: string; readonly inner?: true }[]) => most(on.map((r) => r.label.length * WORDS.label + (r.inner ? 14 : 0) + 8));
  const label = plain
    ? 0
    : Math.max(labels(rows.filter((r) => !r.side)), labels(rows.filter((r) => r.side === 'in')) + (room.between ?? 0) + labels(rows.filter((r) => r.side === 'out')));
  const note = plain ? 0 : most(rows.map((r) => (noteShown(r, columns) ? r.note!.length * WORDS.note + 16 : 0)));
  // (a node of one line says what it is beside its title)
  const beside = plain && !n.jack ? Math.max(12, Math.min(22, rows[0]?.note?.length ?? 0)) * WORDS.note + 8 : 0;
  const title = n.title.length * WORDS.title + beside + (n.opens ? 48 : 0) + (room.head ?? 0);
  const w = n.jack
    ? JACK
    : Math.max(
        rows.some((r) => 'strip' in r) || 'strip' in foot ? HOLDS : n.chain ? CHAIN : LEAST,
        SIDES + most([title, (n.aliases?.length ?? 0) * WORDS.note, label + note + columns.reduce((s, c) => s + c.wide, 0)]),
      );
  const h = plain ? NET_HEAD + ('strip' in foot ? NET_STRIP : 0) : under + (n.aliases ? NET_FOLD : 0) + (room.foot ?? 0) + FOOT;
  return { ...rest, ...foot, ...(line === NET_ROW ? {} : { line }), ...(room.foot ? { foot: room.foot } : {}), columns, rows, w, h, ...(plain ? { plain: true as const } : {}) };
}

/** Each wire's id, by its ends: several between the same two rows (two cables taking a channel each) told apart by their order. */
export function wireIds(lines: readonly Pick<NetWire, 'from' | 'fromRow' | 'to' | 'toRow'>[]): string[] {
  const drawn = new Map<string, number>();
  return lines.map((l) => {
    const id = `${l.from}/${l.fromRow}>${l.to}/${l.toRow}`;
    const nth = (drawn.get(id) ?? 0) + 1;
    drawn.set(id, nth);
    return nth > 1 ? `${id} ${nth}` : id;
  });
}

/** A graph's net: its nodes placed, a wire for each pair of ends. */
export function netOf(g: Graph, o: NetOptions = {}): Net {
  const { nodes: drafts, lines } = drafted(g, o);
  const rank = columnsBy(drafts, lines, o.ranks);
  const nodes = drafts.map((n) => ({ ...sized(n, o), ...(o.ranks && !n.jack ? { rank: rank.get(n.id)! } : {}) }));
  if (!nodes.length) return { nodes: [], wires: [], width: 0, height: 0 };
  const by = new Map(nodes.map((n) => [n.id, n]));
  const columns: Sized[][] = [];
  for (const n of nodes) (columns[rank.get(n.id)!] ??= []).push(n);
  const full = columns.filter((c) => c.length);
  const pos = new Map<string, { x: number; y: number }>();
  const place = new Map(full.flatMap((c, i) => c.map((n) => [n.id, i] as const)));
  const gaps = full.map((_, i) =>
    Math.max(o.gap ?? 0, Math.min(GAP.most, GAP.clear + GAP.lane * lines.filter((l) => place.get(l.from) === i || place.get(l.to) === i + 1).length)),
  );
  let x = 0;
  for (const [i, c] of full.entries()) {
    const w = Math.max(...c.map((n) => n.w));
    let y = 0;
    for (const n of c) {
      pos.set(n.id, { x: x + (w - n.w) / 2, y });
      y += n.h + GAP_Y;
    }
    x += w + gaps[i]!;
  }
  const portY = (id: string, row: string) => {
    return by.get(id)!.rows.find((r) => r.id === row)!.y;
  };
  const near = new Map(nodes.map((n) => [n.id, [] as { readonly other: string; readonly off: number }[]]));
  for (const l of lines) {
    const off = portY(l.from, l.fromRow) - portY(l.to, l.toRow);
    near.get(l.to)!.push({ other: l.from, off });
    near.get(l.from)!.push({ other: l.to, off: -off });
  }
  // each moved to where its wires run most level, pushed apart in its column, over and over: a few dozen rounds settle it
  for (let k = 0; k < 40; k++)
    for (const c of k % 2 ? full : [...full].reverse()) {
      const want = c
        .map((n) => {
          const to = near.get(n.id)!;
          return { n, y: to.length ? to.reduce((s, t) => s + pos.get(t.other)!.y + t.off, 0) / to.length : pos.get(n.id)!.y };
        })
        .sort((a, b) => a.y - b.y);
      let below = -Infinity;
      const placed = want.map((w) => {
        const y = Math.max(w.y, below);
        below = y + w.n.h + GAP_Y;
        return { ...w, at: y };
      });
      const off = placed.reduce((s, p) => s + p.y - p.at, 0) / placed.length;
      for (const p of placed) pos.get(p.n.id)!.y = p.at + off;
    }
  for (const [id, p] of Object.entries(o.placed ?? {})) if (pos.has(id)) pos.set(id, { ...p });
  const [left, top] = [Math.min(...[...pos.values()].map((p) => p.x)), Math.min(...[...pos.values()].map((p) => p.y))];
  const laid = nodes.map((n) => ({ ...n, x: pos.get(n.id)!.x - left, y: Math.round(pos.get(n.id)!.y - top) }));
  const ids = wireIds(lines);
  return {
    nodes: laid,
    wires: lines.map((l, i) => ({ id: ids[i]!, ...l })),
    width: Math.max(...laid.map((n) => n.x + n.w)),
    height: Math.max(...laid.map((n) => n.y + n.h)),
  };
}

/** Where each wire of a net starts and ends, for a router to draw it between its nodes. */
export function netEnds(net: Net): {
  readonly boxes: { id: string; x: number; y: number; w: number; h: number }[];
  readonly ends: { id: string; from: string; to: string; sx: number; sy: number; tx: number; ty: number }[];
} {
  const by = new Map(net.nodes.map((n) => [n.id, n]));
  const y = (n: NetNode, row: string) => n.y + n.rows.find((r) => r.id === row)!.y;
  return {
    boxes: net.nodes.map(({ id, x, y, w, h }) => ({ id, x, y, w, h })),
    ends: net.wires.map((l) => {
      const [a, b] = [by.get(l.from)!, by.get(l.to)!];
      return { id: l.id, from: l.from, to: l.to, sx: a.x + a.w, sy: y(a, l.fromRow), tx: b.x, ty: y(b, l.toRow) };
    }),
  };
}
