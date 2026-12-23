/**
 * A play's stage as a graph (decision 189): the same play the stage's table draws, its stages as nodes and what passes
 * between them as wires, laid out by columns left to right as the table reads (the sources, the play's own events, each
 * part's events, its instruments, its audio, the mix, the main chain, the output). A column nothing uses is left out (the
 * output a line on the mix's node where there is no main chain);
 * where each node stands is worked out here every time and never kept, so the format knows nothing of it. Pure.
 */
import { busesIn, partsIn, stagesIn, treeOf, voicesIn } from './groups';

/** What readiness says of a stage, a voice or a source, where it is not clear (decision 089's wheel): its verdict and why. */
export interface Ready {
  readonly verdict?: 'look' | 'warn';
  readonly says?: string;
}

/** A stage on the graph: a processor's page (or an engine's stage) and its title. */
export interface GraphStage extends Ready {
  readonly name: string;
  readonly title: string;
  /** A line on how it is set here (Transpose's interval). */
  readonly sub?: string;
  /** Whether it is the page the stage stands on: lit and locked, as on the table. */
  readonly subject?: boolean;
}

/** An instrument a part plays on: its title and a line on it; a device's voices gather on one node, by `device`. */
export interface GraphVoice extends Ready {
  readonly title: string;
  readonly sub?: string;
  /** The page this voice is of, where it is one: its link. */
  readonly page?: string;
  /** The device page it is a voice of: every part that plays that device meets on one node, a row a voice. */
  readonly device?: string;
  readonly deviceTitle?: string;
  /** Whether it is heard through this computer (cells or this browser), so into its audio and the mix; a device's own mix is its own. */
  readonly heard: boolean;
  /** Whether it is the instrument the page it stands on chooses: lit and locked. */
  readonly subject?: boolean;
  /** Its key for the one who drew the graph (a voicing's place): a ✕ names it. */
  readonly key?: string;
  /** A device's: where its sound comes back, in words (`back on the Scarlett 2i2`), from the setup's routes. */
  readonly back?: string;
}

/** What plays a part beside where its notes come from (decision 202): a controller, by its page, or this computer's keys. One that plays several parts is one node. */
export interface GraphInput extends Ready {
  readonly id: string;
  readonly title: string;
  readonly sub?: string;
  readonly page?: string;
}

/** A part as the graph takes it: a score's, a live one or an audio one. */
export interface GraphPart {
  readonly id: string;
  readonly label: string;
  readonly colour: string;
  /** Where its notes or its sound come from: a part of the score (a row on the score's node, through the play's own events), a live source, a recording or an input. */
  readonly from:
    { readonly kind: 'score'; readonly note?: string } | ({ readonly kind: 'live' | 'audio'; readonly title: string; readonly sub?: string; readonly page?: string } & Ready);
  /** The controllers played into it beside that, each into its own events, past the score's split and the play's events. */
  readonly inputs?: readonly GraphInput[];
  readonly events: readonly GraphStage[];
  readonly voices: readonly GraphVoice[];
  /** Whether its notes are split over its voices, each a part of them (decision 193 step 5), not copied to each. */
  readonly split?: boolean;
  /** Its processors of audio, after its voices (the part's, as the table keeps them). */
  readonly audio: readonly GraphStage[];
  /** Its strip, where it is mixed here. */
  readonly strip?: {
    /** None where it isn't known: `note` says so in its place. */
    readonly level?: number;
    readonly mute?: boolean;
    readonly solo?: boolean;
    readonly note?: string;
    /** A device's own (decision 196): its level alone, no mute, solo or meter of ours. */
    readonly plain?: boolean;
  };
}

/** Parts mixed among themselves before the mixer (decision 193 step 5): a drum bus, its processors of audio, its strip. */
export interface GraphGroup {
  readonly id: string;
  readonly label: string;
  readonly colour: string;
  /** Its parts, and the groups in it, by id. */
  readonly parts: readonly string[];
  readonly audio: readonly GraphStage[];
  readonly strip: { readonly level: number; readonly mute?: boolean; readonly solo?: boolean };
}

export interface StageGraphIn {
  /** The score, where the play has one: its title and a line on it. */
  readonly score?: { readonly title: string; readonly sub?: string; readonly page?: string; readonly subject?: boolean };
  /** Where its parts' notes come from instead of a score, each into the one split (a device's sequencer and its jacks, decision 196). */
  readonly sources?: readonly { readonly title: string; readonly sub?: string }[];
  /** What splits its notes into its parts, where it isn't Arrange by part. */
  readonly split?: { readonly title: string; readonly sub: string };
  /** The play's own processors of events, on every part of the score before its own (decision 186). */
  readonly every: readonly GraphStage[];
  readonly parts: readonly GraphPart[];
  /** Its parts mixed in groups of their own. */
  readonly groups?: readonly GraphGroup[];
  /** Whether it has a mix of its own (a setup's live parts haven't: their main chain is a block of its own). */
  readonly mixed: boolean;
  /** What its parts meet in, where it isn't the Mixer. */
  readonly join?: string;
  /** Its one part goes straight into the main chain, no mixer between (a pedal, decision 196). */
  readonly straight?: boolean;
  readonly main: readonly GraphStage[];
  /** Effects its strips share by sends, under the main chain (a device's reverb and delay, decision 196), each with how much every part sends it, a row a part. `back`: into what is past the mixer, beside the parts (a play's, decision 197); without it, where it comes back isn't known, nor drawn. */
  readonly sends?: readonly (GraphStage & { readonly rows?: readonly GraphRow[]; readonly back?: boolean })[];
  /** Where it is heard, in words to follow `out ·`: an interface's title, or the app's output. */
  readonly output?: string;
  /** The interface it is heard on, by its page, where it is one: the output's node its link. */
  readonly outputPage?: string;
}

/** A place in one of the play's chains: what a "+" on a wire inserts at, what a node's ✕ takes off (decision 189 step 3). */
export interface ChainPlace {
  /** The play's own events, a part's events, a part's audio, a group's audio, the main chain. */
  readonly chain: 'every' | 'events' | 'audio' | 'group' | 'main';
  /** The part it is of, for a part's chain; the group, for a group's. */
  readonly part?: string;
  /** Its place among the chain's stages: where an insert goes, which stage a ✕ takes off. */
  readonly index: number;
}

export type NodeKind = 'score' | 'arrange' | 'source' | 'every' | 'events' | 'instrument' | 'device' | 'audio' | 'bus' | 'mix' | 'main' | 'output';

export interface GraphRow extends Ready {
  readonly label: string;
  readonly colour: string;
  /** The part it is of, by id. */
  readonly part: string;
  readonly note?: string;
  readonly dim?: boolean;
  readonly level?: number;
  readonly mute?: boolean;
  readonly solo?: boolean;
  /** Its level alone: no mute, solo or meter (a device's own strip). */
  readonly plain?: boolean;
}

export interface GraphNode extends Ready {
  readonly id: string;
  readonly kind: NodeKind;
  readonly x: number;
  readonly y: number;
  readonly title: string;
  readonly sub?: string;
  readonly colour?: string;
  /** The part it is of, where it is one part's. */
  readonly part?: string;
  /** The page it stands for, where there is one: its link. */
  readonly page?: string;
  /** A row each, with a handle each: the parts Arrange splits a score into, the play's own events on each, a device's voices, a group's or the mix's strips. */
  readonly rows?: readonly GraphRow[];
  /** A chain of two processors or more on one node, first to last from the top (a sequence, where rows stand side by side): each as its own node would be, its place where it is drawn. */
  readonly steps?: readonly GraphNode[];
  /** The page the stage stands on: lit and locked. */
  readonly subject?: boolean;
  /** A stage's place in its chain, for a ✕. */
  readonly at?: ChainPlace;
  /** A voice's key, as the graph was given it, for a ✕. */
  readonly voice?: string;
}

export interface GraphWire {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  /** The row it leaves from or comes into, by place, on a node with rows. */
  readonly fromRow?: number;
  readonly toRow?: number;
  readonly colour: string;
  /** Notes or sound: a thin wire or a thick one. */
  readonly signal: 'events' | 'audio';
  readonly part?: string;
  /** The group whose sound it is, past its mixer. */
  readonly group?: string;
  /** Where a stage put on it goes, where one can be. */
  readonly at?: ChainPlace;
}

export interface StageGraph {
  readonly nodes: readonly GraphNode[];
  readonly wires: readonly GraphWire[];
  /** Each part's band, top to bottom: where a stage dragged onto it lands. */
  readonly bands: readonly { readonly part: string; readonly y: number; readonly high: number }[];
  /** How far it reaches, for the box it is drawn in. */
  readonly width: number;
  readonly height: number;
}

/** A column's step, a node's width, a voice's lane, a node's height, a row's and a head's, in pixels at zoom 1. */
export const GRAPH_COLUMN = 250;
export const GRAPH_NODE_WIDE = 184;
export const GRAPH_LANE = 76;
export const GRAPH_NODE_HIGH = 58;
export const GRAPH_ROW = 30;
export const GRAPH_HEAD = 50;
/** A chain's head and each of its steps, in pixels at zoom 1. */
export const GRAPH_CHAIN_HEAD = 26;
export const GRAPH_STEP = 44;
/** The colour of what is no one part's: the mix's out, the main chain. */
export const GRAPH_MIXED = 'var(--soft)';

const subjectOf = (x: { readonly subject?: boolean }) => (x.subject ? { subject: true } : {});
const readyOf = (x: Ready): Ready => (x.verdict ? { verdict: x.verdict, ...(x.says ? { says: x.says } : {}) } : {});
const stageNode = (s: GraphStage) => ({ title: s.title, page: s.name, ...(s.sub ? { sub: s.sub } : {}), ...subjectOf(s), ...readyOf(s) });
/** The worst of what readiness says of some, the first said of it the why. */
const worstOf = (xs: readonly Ready[]): Ready => readyOf(xs.find((x) => x.verdict === 'warn') ?? xs.find((x) => x.verdict === 'look') ?? {});

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const rowsHigh = (n: number) => GRAPH_HEAD + n * GRAPH_ROW;
/** How high a chain of so many processors stands: one a card, more a node of their own. */
const chainHigh = (n: number) => (n > 1 ? GRAPH_CHAIN_HEAD + n * GRAPH_STEP : GRAPH_NODE_HIGH);

/** A node of a chain, without where it stands. */
type Step = Omit<GraphNode, 'x' | 'y'>;

/** A chain's one node, at `x` about `centre`: its processor alone, or a node of them all, top to bottom, `id` its own; its rows under them. */
function chainNode(id: string, steps: readonly Step[], x: number, centre: number): GraphNode {
  const [first] = steps;
  const rows = first!.rows;
  const high = chainHigh(steps.length) + (rows ? (steps.length > 1 ? 0 : GRAPH_HEAD - GRAPH_NODE_HIGH) + rows.length * GRAPH_ROW : 0);
  const y = centre - high / 2;
  if (steps.length === 1) return { ...first!, x, y };
  const { kind, part, colour } = first!;
  return {
    id,
    kind,
    x,
    y,
    title: `${steps.length} processors`,
    ...(part !== undefined ? { part } : {}),
    ...(colour !== undefined ? { colour } : {}),
    ...(rows ? { rows } : {}),
    steps: steps.map(({ rows: _, ...s }, k) => ({ ...s, x, y: y + GRAPH_CHAIN_HEAD + k * GRAPH_STEP })),
  };
}

/** Every processor, voice and join of a graph, a chain's each by itself: what a face opens for and what a ✕ takes off. */
export const graphStages = (g: Pick<StageGraph, 'nodes'>): GraphNode[] => g.nodes.flatMap((n) => n.steps ?? [n]);

/** A play's stage laid out as a graph: nodes by column, a part's band as high as its voices, wires in its colour. */
export function stageGraphOf(g: StageGraphIn): StageGraph {
  const nodes: GraphNode[] = [];
  const wires: GraphWire[] = [];
  // (the play as its tree of groups, decision 193: its own chain, its parts' chains, the main chain)
  const tree = treeOf(g);
  const chains = partsIn(tree.group).map(({ part, steps }) => ({ p: part!, events: stagesIn(steps, 'events'), voices: voicesIn(steps), audio: stagesIn(steps, 'audio') }));
  const buses = tree.group.join ? busesIn(tree.group) : [];
  const scored = g.parts.filter((p) => p.from.kind === 'score');
  const hasEvery = scored.length > 0 && tree.each.length > 0;
  // (a score of one part has nothing to split: its row stands on its own node)
  const arranged = scored.length > 1 || (scored.length > 0 && !!g.sources);

  // columns, each left out where nothing uses it
  let x = 0;
  const col = (n: number) => {
    const at = x;
    x += n * GRAPH_COLUMN;
    return at;
  };
  const xSource = col(1);
  const xArrange = col(arranged ? 1 : 0);
  const xEvery = col(hasEvery ? 1 : 0);
  const xEvents = col(chains.some((c) => c.events.length) ? 1 : 0);
  const xVoices = col(chains.some((c) => c.voices.length) ? 1 : 0);
  const heardAudio = (c: (typeof chains)[number]) => (c.voices.some((v) => v.heard) || c.p.from.kind === 'audio' ? c.audio.length : 0);
  const xAudio = col(chains.some((c) => heardAudio(c)) ? 1 : 0);
  // (each group in a column past those it holds, its mixer and then its processors)
  const busHigh = (id: string): number => 1 + Math.max(0, ...buses.filter((b) => buses.find((x) => x.id === id)!.bus.parts.includes(b.id)).map((b) => busHigh(b.id)));
  const xBus = Array.from({ length: Math.max(0, ...buses.map((b) => busHigh(b.id))) }, (_, i) => col(buses.some((b) => busHigh(b.id) === i + 1 && b.bus.audio.length) ? 2 : 1));
  const inMix = (p: GraphPart) => !!p.strip || p.voices.some((v) => v.heard) || p.from.kind === 'audio';
  type Row = { readonly part: GraphPart } | { readonly bus: GraphGroup };
  const idOf = (r: Row) => ('part' in r ? r.part.id : r.bus.id);
  const rowsIn = (ids: readonly string[]): Row[] =>
    ids.flatMap((id): Row[] => {
      const b = buses.find((x) => x.id === id);
      if (b) return [{ bus: b.bus }];
      const p = g.parts.find((x) => x.id === id);
      return p && inMix(p) ? [{ part: p }] : [];
    });
  const mixRows = tree.group.join ? rowsIn(tree.group.parts.map((p) => p.id)) : [];
  const straight = !!g.straight && mixRows.length === 1;
  const xMix = col(mixRows.length && !straight ? 1 : 0);
  const sends = mixRows.length ? (g.sends ?? []) : [];
  // (effects that come back stand before what they come back into, a column of their own)
  const back = sends.some((s) => s.back);
  const xSend = back ? col(1) : x;
  const xMain = col(mixRows.length ? (tree.after.length || (sends.length && !back) ? 1 : 0) : 0);
  const outed = tree.after.length > 0 || back || straight;
  // (with no main chain and no effect that comes back, the output is a line on the mix's node, not a column of its own)
  const xOut = col(mixRows.length && outed ? 1 : 0);

  // bands: a part as high as its voices or its longest chain, one lane at least
  const bands = new Map<string, { y: number; high: number }>();
  let y = 0;
  const gap = GRAPH_LANE - GRAPH_NODE_HIGH;
  for (const c of chains) {
    const { p, voices } = c;
    // (the parts the score's sources play at least as high together as those sources, so none stands on the next part's own)
    const sourced = p.from.kind === 'score' ? ((g.sources?.length ?? 0) * GRAPH_LANE) / scored.length : 0;
    const high = Math.max(Math.max(1, voices.length) * GRAPH_LANE, sourced, chainHigh(c.events.length) + gap, chainHigh(heardAudio(c)) + gap);
    bands.set(p.id, { y, high });
    y += high;
  }
  const centre = (id: string) => bands.get(id)!.y + bands.get(id)!.high / 2;
  const centred = (ids: readonly string[], high: number) => (ids.length ? Math.max(0, ids.reduce((s, id) => s + centre(id), 0) / ids.length - high / 2) : 0);
  const one = (id: string) => centre(id) - GRAPH_NODE_HIGH / 2;

  // where each part's notes stand last, to wire on from: a node and, on a node with rows, a row
  const last = new Map<string, { id: string; row?: number }>();
  const wire = (from: { id: string; row?: number }, to: { id: string; row?: number }, p: GraphPart | undefined, signal: 'events' | 'audio', at?: ChainPlace) =>
    wires.push({
      ...(at ? { at } : {}),
      id: `w${wires.length}`,
      from: from.id,
      to: to.id,
      ...(from.row !== undefined ? { fromRow: from.row } : {}),
      ...(to.row !== undefined ? { toRow: to.row } : {}),
      colour: p?.colour ?? GRAPH_MIXED,
      signal,
      ...(p ? { part: p.id } : {}),
    });

  // the sources: the score, split into its parts by Arrange, a row a part; each live or audio part its own
  if (scored.length) {
    const ids = scored.map((p) => p.id);
    const rows = scored.map((p) => ({
      label: p.label,
      colour: p.colour,
      part: p.id,
      ...(p.from.kind === 'score' && p.from.note ? { note: p.from.note } : {}),
      ...(p.voices.length ? {} : { dim: true }),
    }));
    const sources = g.sources ?? [];
    const ys = centred(ids, sources.length * GRAPH_LANE);
    sources.forEach((s, i) => nodes.push({ id: `source-${i}`, kind: 'source', x: xSource, y: ys + i * GRAPH_LANE + (GRAPH_LANE - GRAPH_NODE_HIGH) / 2, ...s }));
    if (!g.sources)
      nodes.push({
        id: 'score',
        kind: 'score',
        x: xSource,
        y: centred(ids, arranged ? GRAPH_NODE_HIGH : rowsHigh(scored.length)),
        title: g.score?.title ?? 'The score',
        ...(g.score?.sub ? { sub: g.score.sub } : {}),
        ...(g.score?.page ? { page: g.score.page } : {}),
        ...subjectOf(g.score ?? {}),
        ...(arranged ? {} : { rows }),
      });
    if (arranged) {
      nodes.push({
        id: 'arrange',
        kind: 'arrange',
        x: xArrange,
        y: centred(ids, rowsHigh(scored.length)),
        title: g.split?.title ?? 'Arrange',
        sub: g.split?.sub ?? `by part · into ${scored.length}`,
        rows,
      });
      for (const from of g.sources ? sources.map((_, i) => `source-${i}`) : ['score']) wire({ id: from }, { id: 'arrange' }, undefined, 'events');
    }
    scored.forEach((p, i) => last.set(p.id, { id: arranged ? 'arrange' : 'score', row: i }));
    // the play's own events: a node a stage, a row a part, each part's notes through them in turn
    if (hasEvery) {
      const steps = stagesIn(tree.each, 'events').map(({ stage: s, at }, k): Step => ({
        id: `every-${k}`,
        kind: 'every',
        at,
        ...stageNode(s),
        sub: [s.sub, scored.length > 1 ? 'every part' : 'the score'].filter(Boolean).join(' · '),
        rows: scored.map((p) => ({ label: p.label, colour: p.colour, part: p.id, ...(p.voices.length ? {} : { dim: true }) })),
      }));
      const n = chainNode('chain-every', steps, xEvery, 0);
      const { id } = n;
      nodes.push(movedTo(n, centred(ids, nodeHigh(n))));
      scored.forEach((p, i) => {
        if (p.voices.length) wire(last.get(p.id)!, { id, row: i }, p, 'events', steps[0]!.at);
        last.set(p.id, { id, row: i });
      });
    }
  }
  for (const p of g.parts) {
    if (p.from.kind === 'score') continue;
    const id = `from-${p.id}`;
    nodes.push({
      id,
      kind: 'source',
      x: xSource,
      y: one(p.id),
      title: p.from.title,
      sub: p.from.sub ?? (p.from.kind === 'audio' ? 'audio in' : 'played live'),
      colour: p.colour,
      part: p.id,
      ...(p.from.page ? { page: p.from.page } : {}),
      ...readyOf(p.from),
    });
    last.set(p.id, { id });
  }

  // the controllers: a node each, however many parts it plays, by the first of them where the column has room
  const played = new Map<string, { input: GraphInput; parts: GraphPart[] }>();
  for (const { p, voices } of chains)
    for (const input of voices.length ? (p.inputs ?? []) : []) {
      const had = played.get(input.id);
      if (had) had.parts.push(p);
      else played.set(input.id, { input, parts: [p] });
    }
  for (const { input, parts } of played.values()) {
    const { id, title, sub, page } = input;
    let at = one(parts[0]!.id);
    for (const n of nodes.filter((n) => n.x === xSource).sort((a, b) => a.y - b.y))
      if (at < n.y + nodeHigh(n) + gap && n.y < at + GRAPH_NODE_HIGH + gap) at = n.y + nodeHigh(n) + gap;
    nodes.push({
      id: `input-${id}`,
      kind: 'source',
      x: xSource,
      y: at,
      title,
      sub: sub ?? 'played live',
      ...(parts.length === 1 ? { colour: parts[0]!.colour, part: parts[0]!.id } : {}),
      ...(page ? { page } : {}),
      ...readyOf(input),
    });
  }

  // each part's events, in turn
  /** A part's controllers wired into where its own notes first go: its first processor, or each of its instruments. */
  const wireInputs = (p: GraphPart, to: { id: string; row?: number }) => {
    for (const x of p.inputs ?? []) wire({ id: `input-${x.id}` }, to, p, 'events');
  };
  for (const { p, events, voices } of chains) {
    if (!voices.length && p.from.kind !== 'audio') continue;
    if (!events.length) continue;
    const steps = events.map(({ stage: s, at }, k): Step => ({ id: `events-${p.id}-${k}`, kind: 'events', ...stageNode(s), colour: p.colour, part: p.id, at }));
    const n = chainNode(`chain-events-${p.id}`, steps, xEvents, centre(p.id));
    nodes.push(n);
    wire(last.get(p.id)!, { id: n.id }, p, 'events', steps[0]!.at);
    if (voices.length) wireInputs(p, { id: n.id });
    last.set(p.id, { id: n.id });
  }

  // the instruments: a node a voice, a device's voices gathered on one node, a row each, where the first of them stands
  const devices = new Map<string, { id: string; rows: GraphRow[] }>();
  const heardFrom = new Map<string, { id: string; row?: number }[]>();
  for (const { p, events, voices } of chains) {
    // (about the middle of a band a chain makes higher)
    const top = centre(p.id) - (voices.length * GRAPH_LANE) / 2;
    const ends: { id: string; row?: number }[] = [];
    voices.forEach((v, i) => {
      let to: { id: string; row?: number };
      if (v.device) {
        let d = devices.get(v.device);
        if (!d) {
          d = { id: `device-${v.device}`, rows: [] };
          devices.set(v.device, d);
          nodes.push({
            id: d.id,
            kind: 'device',
            x: xVoices,
            y: top + i * GRAPH_LANE + (GRAPH_LANE - GRAPH_NODE_HIGH) / 2,
            title: v.deviceTitle ?? v.device,
            sub: v.back ? `device · ${v.back}` : v.heard ? 'device' : 'device · mixed on itself',
            page: v.device,
            rows: d.rows,
          });
        }
        d.rows.push({ label: v.title, colour: p.colour, part: p.id, ...readyOf(v) });
        to = { id: d.id, row: d.rows.length - 1 };
      } else {
        to = { id: `voice-${p.id}-${i}` };
        nodes.push({
          id: to.id,
          kind: 'instrument',
          x: xVoices,
          y: top + i * GRAPH_LANE + (GRAPH_LANE - GRAPH_NODE_HIGH) / 2,
          title: v.title,
          ...(v.sub ? { sub: v.sub } : {}),
          colour: p.colour,
          part: p.id,
          ...(v.page ? { page: v.page } : {}),
          ...subjectOf(v),
          ...(v.key !== undefined ? { voice: v.key } : {}),
          ...readyOf(v),
        });
      }
      wire(last.get(p.id)!, to, p, 'events', { chain: 'events', part: p.id, index: events.length });
      if (!events.length) wireInputs(p, to);
      // (a device's node sends nothing on: what it plays is heard from it)
      if (v.heard && !v.device) ends.push(to);
    });
    if (p.from.kind === 'audio') ends.push(last.get(p.id)!);
    heardFrom.set(p.id, ends);
  }

  // each part's audio, its heard voices meeting in its first processor, then the mix
  const mixId = 'mix';
  /** What each part and each group is heard out of, last. */
  const outs = new Map<string, readonly { id: string; row?: number }[]>();
  for (const { p, audio } of chains) {
    let ends = heardFrom.get(p.id) ?? [];
    if (!ends.length) continue;
    if (audio.length) {
      const steps = audio.map(({ stage: s, at }, k): Step => ({ id: `audio-${p.id}-${k}`, kind: 'audio', ...stageNode(s), colour: p.colour, part: p.id, at }));
      const n = chainNode(`chain-audio-${p.id}`, steps, xAudio, centre(p.id));
      nodes.push(n);
      for (const e of ends) wire(e, { id: n.id }, p, 'audio', steps[0]!.at);
      ends = [{ id: n.id }];
    }
    outs.set(p.id, ends);
  }
  const stripRow = (r: Row): GraphRow => {
    const x = 'part' in r ? r.part : r.bus;
    const heard = 'bus' in r || r.part.voices.some((v) => v.heard) || r.part.from.kind === 'audio';
    return {
      label: x.label,
      colour: x.colour,
      part: x.id,
      ...(x.strip && x.strip.level === undefined ? {} : { level: x.strip?.level ?? 1 }),
      ...('part' in r && r.part.strip?.note ? { note: r.part.strip.note } : {}),
      ...('part' in r && r.part.strip?.plain ? { plain: true } : {}),
      ...(x.strip?.mute ? { mute: true } : {}),
      ...(x.strip?.solo ? { solo: true } : {}),
      ...(heard ? {} : { dim: true, note: 'on its device' }),
    };
  };
  /** The rows of a mixer, each wired from what its part or its group is heard out of. */
  const wireRows = (rows: readonly Row[], id: string) =>
    rows.forEach((r, row) => {
      const own = 'part' in r ? { p: r.part, chain: 'audio' as const, index: r.part.audio.length } : { p: undefined, chain: 'group' as const, index: r.bus.audio.length };
      for (const e of outs.get(idOf(r)) ?? []) {
        wire(e, { id, row }, own.p, 'audio', { chain: own.chain, part: idOf(r), index: own.index });
        if ('bus' in r) wires.push({ ...wires.pop()!, colour: r.bus.colour, group: r.bus.id });
      }
    });
  const centreOf = (ids: readonly string[]): number[] => ids.flatMap((id) => (bands.has(id) ? [centre(id)] : centreOf(buses.find((b) => b.id === id)?.bus.parts ?? [])));
  for (const { bus, steps } of buses) {
    const id = `bus-${bus.id}`;
    const rows = rowsIn(bus.parts);
    const x0 = xBus[busHigh(bus.id) - 1]!;
    const at = centreOf(bus.parts);
    const mid = at.reduce((s, v) => s + v, 0) / Math.max(1, at.length);
    nodes.push({
      id,
      kind: 'bus',
      x: x0,
      y: Math.max(0, mid - rowsHigh(rows.length) / 2),
      title: bus.label,
      sub: `${rows.length} mixed`,
      colour: bus.colour,
      part: bus.id,
      rows: rows.map(stripRow),
    });
    wireRows(rows, id);
    let end: { id: string } = { id };
    const own = stagesIn(steps, 'audio').map(({ stage: s, at }, k): Step => ({ id: `group-${bus.id}-${k}`, kind: 'audio', ...stageNode(s), colour: bus.colour, part: bus.id, at }));
    if (own.length) {
      const n = chainNode(`chain-${bus.id}`, own, x0 + GRAPH_COLUMN, mid);
      nodes.push(n);
      wire(end, { id: n.id }, undefined, 'audio', own[0]!.at);
      wires.push({ ...wires.pop()!, colour: bus.colour, group: bus.id });
      end = { id: n.id };
    }
    outs.set(bus.id, [end]);
  }
  if (!straight) wireRows(mixRows, mixId);
  if (mixRows.length) {
    const high = straight ? GRAPH_NODE_HIGH : rowsHigh(mixRows.length);
    const my = centred(
      g.parts.map((p) => p.id),
      high,
    );
    if (!straight)
      nodes.push({
        id: mixId,
        kind: 'mix',
        x: xMix,
        y: my,
        title: g.join ?? 'Mixer',
        ...(outed ? {} : { sub: `out · ${g.output ?? 'the app’s output'}` }),
        rows: mixRows.map(stripRow),
      });
    const mid = my + high / 2 - GRAPH_NODE_HIGH / 2;
    let from: { id: string } = straight ? outs.get(idOf(mixRows[0]!))![0]! : { id: mixId };
    const steps = stagesIn(tree.after, 'audio').map(({ stage: s, at }, k): Step => ({ id: `main-${k}`, kind: 'main', ...stageNode(s), sub: s.sub ?? 'the main chain', at }));
    const main = steps.length ? chainNode('chain-main', steps, xMain, my + high / 2) : undefined;
    if (main) {
      nodes.push(main);
      wire(from, { id: main.id }, undefined, 'audio', steps[0]!.at);
      from = { id: main.id };
    }
    // (under the main chain, one under another, as high as their rows)
    let under = (outed ? mid + chainHigh(steps.length) / 2 + GRAPH_NODE_HIGH / 2 : my) + gap;
    sends.forEach((s, k) => {
      const id = `send-${k}`;
      const node: GraphNode = { id, kind: 'main', x: xSend, y: under, title: s.title, ...(s.sub ? { sub: s.sub } : {}), ...(s.rows ? { rows: s.rows } : {}) };
      nodes.push(node);
      under += nodeHigh(node) + gap;
      wire({ id: mixId }, { id }, undefined, 'audio');
      if (s.back) wire({ id }, { id: main?.id ?? 'out' }, undefined, 'audio');
    });
    if (outed) {
      nodes.push({ id: 'out', kind: 'output', x: xOut, y: mid, title: capital(g.output ?? 'the app’s output'), sub: 'output', ...(g.outputPage ? { page: g.outputPage } : {}) });
      wire(from, { id: 'out' }, undefined, 'audio', { chain: 'main', index: tree.after.length });
    }
  }

  // a device's node as ready as the worst of its voices
  for (const [i, n] of nodes.entries()) if (n.kind === 'device' && n.rows) nodes[i] = { ...n, ...worstOf(n.rows) };

  // (a chain higher than all beside it reaches above the first band: all of it laid lower by as much)
  const down = Math.max(0, -Math.min(0, ...nodes.map((n) => n.y)));
  const laid = down ? nodes.map((n) => movedTo(n, n.y + down)) : nodes;
  const bottom = Math.max(y + down, ...laid.map((n) => n.y + nodeHigh(n)));
  return {
    nodes: laid,
    wires,
    bands: g.parts.map((p) => ({ part: p.id, high: bands.get(p.id)!.high, y: bands.get(p.id)!.y + down })),
    width: Math.max(GRAPH_NODE_WIDE, ...nodes.map((n) => n.x + nodeWide(n))),
    height: bottom,
  };
}

/** Every node and wire a part's notes or sound pass, by id: what lights as it is followed (decision 189). */
export function pathOf(g: StageGraph, part: string): { readonly nodes: ReadonlySet<string>; readonly wires: ReadonlySet<string> } {
  const wires = new Set(g.wires.filter((w) => w.part === part).map((w) => w.id));
  const nodes = new Set<string>();
  for (const w of g.wires) if (wires.has(w.id)) (nodes.add(w.from), nodes.add(w.to));
  for (const n of g.nodes) if (n.part === part) nodes.add(n.id);
  // (the groups it is in: their sound on to the mixer, each group's wires after those it holds)
  for (const w of g.wires) if (w.group && nodes.has(w.from)) (wires.add(w.id), nodes.add(w.to));
  // (what Arrange splits, back to the score: no one part's wire, on every part's path)
  if (nodes.has('arrange')) for (const w of g.wires) if (w.to === 'arrange') (wires.add(w.id), nodes.add(w.from));
  return { nodes, wires };
}

/**
 * Where a stage dragged to `y` lands (decision 189 step 4): in its own chain at the place its middle falls among the
 * others', top to bottom (counted without it), or a part's chain of the same kind where its y falls in another part's band that has one (a processor of
 * events onto a part that plays something, of audio onto one heard here); undefined where it can't go or stays put.
 */
export function dropPlace(g: StageGraph, id: string, y: number): ChainPlace | undefined {
  const stages = graphStages(g);
  const n = stages.find((m) => m.id === id);
  const at = n?.at;
  if (!n || !at) return undefined;
  const half = (m: GraphNode) => (g.nodes.includes(m) ? GRAPH_NODE_HIGH : GRAPH_STEP) / 2;
  const centre = y + half(n);
  let part = at.part;
  if (at.chain === 'events' || at.chain === 'audio') {
    const band = g.bands.find((b) => centre >= b.y && centre < b.y + b.high);
    // (a part's chain of that kind takes it where the part has somewhere for it: a node of that chain, or a wire that offers one)
    if (band && band.part !== at.part && g.wires.some((w) => w.at?.chain === at.chain && w.at.part === band.part)) part = band.part;
  }
  const others = stages.filter((m) => m.id !== id && m.at?.chain === at.chain && m.at.part === part);
  // (its place counted among the others, as the chain will be once it is taken out of it)
  const index = others.filter((m) => m.y + half(m) < centre).length;
  const to: ChainPlace = { chain: at.chain, ...(part !== undefined ? { part } : {}), index };
  return part === at.part && index === at.index ? undefined : to;
}

/** A node's height as laid out: its head and a row each, a chain's steps, or a plain card's (a face opened in it is drawn above the wires). */
export const nodeHigh = (n: GraphNode): number => (n.steps ? chainHigh(n.steps.length) + (n.rows?.length ?? 0) * GRAPH_ROW : n.rows ? rowsHigh(n.rows.length) : GRAPH_NODE_HIGH);
/** A node laid at another height, its steps with it. */
const movedTo = (n: GraphNode, y: number): GraphNode => ({ ...n, y, ...(n.steps ? { steps: n.steps.map((s) => ({ ...s, y: s.y + y - n.y })) } : {}) });
/** A node's width as drawn: the mix's wider for its faders and meters, a node with rows a little wider than a card. */
export const nodeWide = (n: GraphNode): number => (n.kind === 'mix' || n.kind === 'bus' ? 220 : n.rows || n.steps ? 200 : GRAPH_NODE_WIDE);

/**
 * What the graph kit's router takes (decision 189, `routeWires` in src/ui/graph/route.ts): each node as a box, and each
 * wire from its row's handle on the right, or the node's middle, to its row's or middle on the left; into a chain at its
 * first step, out of it at its last.
 */
export function stageEnds(g: StageGraph): {
  readonly boxes: readonly { readonly id: string; readonly x: number; readonly y: number; readonly w: number; readonly h: number }[];
  readonly ends: readonly { readonly id: string; readonly from: string; readonly to: string; readonly sx: number; readonly sy: number; readonly tx: number; readonly ty: number }[];
} {
  const byId = new Map(g.nodes.map((n) => [n.id, n]));
  const at = (n: GraphNode, row: number | undefined, end: 'in' | 'out') => {
    if (row !== undefined) return n.y + (n.steps ? chainHigh(n.steps.length) : GRAPH_HEAD) + row * GRAPH_ROW + GRAPH_ROW / 2;
    if (n.steps) return n.y + GRAPH_CHAIN_HEAD + (end === 'in' ? 0 : n.steps.length - 1) * GRAPH_STEP + GRAPH_STEP / 2;
    return n.y + nodeHigh(n) / 2;
  };
  return {
    boxes: g.nodes.map((n) => ({ id: n.id, x: n.x, y: n.y, w: nodeWide(n), h: nodeHigh(n) })),
    ends: g.wires.flatMap((w) => {
      const a = byId.get(w.from);
      const b = byId.get(w.to);
      return a && b ? [{ id: w.id, from: w.from, to: w.to, sx: a.x + nodeWide(a), sy: at(a, w.fromRow, 'out'), tx: b.x, ty: at(b, w.toRow, 'in') }] : [];
    }),
  };
}
