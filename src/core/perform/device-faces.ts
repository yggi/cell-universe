/**
 * What each place of a device's graph sets, as faces (decisions 200 and 207): the graph names the parameters of a node
 * and of its rows, so what can be turned there is read from it, by one rule for every node, and never listed beside it. A parameter is drawn as any stage's is (`face.ts`), its value as
 * the device's state knows it and what its number means where the driver says. Nothing here is sent. Pure.
 */
import type { Driver } from '../devices/driver';
import type { StageProgram } from '../devices/stage';
import type { DeviceParameter } from '../devices/state';
import { deviceKnobs } from './device-knobs';
import { programBy, type DeviceStageKnows } from './device-net';
import type { FaceParam } from './face';
import { edgesOf, parametersIn, parameterCells, parametersOfNode, type Graph, type GraphNode, type Row } from '../graph';

/** Some of a node's parameters under a name of their own: a strip's, a part's share of an effect. */
export interface DeviceFaceGroup {
  readonly label?: string;
  /** The part it is of, for its colour. */
  readonly part?: string;
  /** Each named by its parameter's id. */
  readonly params: readonly FaceParam[];
}

export interface DeviceNodeFace {
  readonly groups: readonly DeviceFaceGroup[];
  /** What it is, where there is nothing to turn. */
  readonly says?: string;
}

type Range = { readonly lo: number; readonly hi: number };
const across = (x: number, from: Range, to: Range) => to.lo + ((x - from.lo) / (from.hi - from.lo || 1)) * (to.hi - to.lo);

const spread = (labels: readonly { readonly value: number; readonly label: string }[]) =>
  labels.map((x) => ({ ...x, label: labels.filter((y) => y.label === x.label).length > 1 ? `${x.label} (${x.value})` : x.label }));

/** The programs a part may be given: its firmware's own, those it keeps in its slots, what is chosen now, and none of its own. */
function programsOf(d: Driver, p: StageProgram, k: DeviceStageKnows): { readonly value: number; readonly label: string }[] {
  const parameter = d.parameters?.find((x) => x.id === p.parameter);
  if (!parameter) return [];
  if (parameter.domain.kind === 'choice') return spread(parameter.domain.choices.map((c) => ({ value: c.from, label: c.label })));
  if (parameter.domain.kind !== 'range' || p.last === undefined) return [];
  const all = new Map<number, string>([...(p.names ?? []).entries(), ...Object.entries(k.programs?.[p.parameter] ?? {}).map(([n, name]) => [Number(n), name] as const)]);
  const now = k.value(p.parameter);
  const at = now === undefined ? undefined : Math.round((now / parameter.domain.hi) * p.last);
  if (at !== undefined && at !== p.none && !all.has(at)) all.set(at, `slot ${at}`);
  if (p.none !== undefined) all.set(p.none, 'none of its own');
  const hi = parameter.domain.hi;
  return spread([...all].sort(([a], [b]) => a - b).map(([n, label]) => ({ value: Math.round((n / p.last!) * hi), label })));
}

/** A parameter as a face takes it; `program` where its values count through programs. */
function paramOf(d: Driver, id: string, label: string, k: DeviceStageKnows, program?: StageProgram): FaceParam[] {
  const p = d.parameters?.find((x) => x.id === id);
  if (!p || p.address.kind === 'menu') return [];
  const known = k.value(id);
  const base = { name: id, label, ...(known === undefined ? { about: 'not read yet' } : {}) };
  const programs = program ? programsOf(d, program, k) : [];
  const choices = programs.length ? programs : p.domain.kind === 'choice' ? spread(p.domain.choices.map((c) => ({ value: c.from, label: c.label }))) : [];
  if (choices.length) {
    const at = (v: number) => [...choices].reverse().find((c) => c.value <= v)?.label ?? choices[0]!.label;
    return [{ ...base, domain: { kind: 'choice', choices: choices.map((c) => c.label) }, value: at(known ?? p.initial ?? choices[0]!.value) }];
  }
  if (p.domain.kind === 'switch') return [{ ...base, domain: { kind: 'flag' }, value: (known ?? p.initial ?? 0) >= p.domain.on }];
  if (p.domain.kind !== 'range') return [];
  const wire = p.domain;
  const reads = p.reads ?? { lo: wire.lo, hi: wire.hi, step: 1 };
  const here = (v: number) => across(v, wire, reads);
  return [
    {
      ...base,
      domain: { kind: 'range', lo: reads.lo, hi: reads.hi, ...(reads.step ? { step: reads.step } : {}), ...(reads.unit ? { unit: reads.unit } : {}) },
      value: here(known ?? p.initial ?? (wire.lo + wire.hi) / 2),
      ...(p.initial === undefined ? {} : { rest: here(p.initial) }),
    },
  ];
}

/** A device's own clock as its bar takes it: whether it was told to run, whether it follows another, and what sets it. */
export function deviceClockFace(d: Driver, k: DeviceStageKnows): { readonly playing: boolean; readonly follows: boolean; readonly params: readonly FaceParam[] } | undefined {
  const c = d.stage?.clock;
  if (!c) return undefined;
  const source = d.parameters?.find((p) => p.id === c.source);
  const from = source && (k.value(source.id) ?? source.initial ?? 0);
  return {
    playing: paramOf(d, c.play, 'play', k)[0]?.value === true,
    follows: source?.domain.kind === 'choice' && from !== undefined && source.domain.choices.length > 1 && from >= source.domain.choices[1]!.from,
    params: c.controls.flatMap((x) => paramOf(d, x.parameter, x.label, k)),
  };
}

/** A face's value as its parameter's address carries it. */
export function deviceValue(d: Driver, id: string, value: FaceParam['value'], k: DeviceStageKnows): { readonly parameter: DeviceParameter; readonly to: number } | undefined {
  const p = d.parameters?.find((x) => x.id === id);
  if (!p) return undefined;
  const program = programBy(d, id);
  if (typeof value === 'string') {
    const choices = program ? programsOf(d, program, k) : p.domain.kind === 'choice' ? spread(p.domain.choices.map((c) => ({ value: c.from, label: c.label }))) : [];
    const to = choices.find((c) => c.label === value)?.value;
    return to === undefined ? undefined : { parameter: p, to };
  }
  if (p.domain.kind === 'switch') return { parameter: p, to: value ? Math.max(p.domain.on, 127) : 0 };
  if (p.domain.kind !== 'range') return undefined;
  return { parameter: p, to: Math.round(across(Number(value), p.reads ?? p.domain, p.domain)) };
}

/** A place in a device's graph: a node, or one of its rows. */
export interface NodeAt {
  readonly node: string;
  readonly row?: string;
}

/** A parameter's word: its driver's stage's for a control of a processor, else its own name. */
const short = (d: Driver, id: string) =>
  d.stage?.parts.flatMap((p) => p.processor?.controls ?? []).find((c) => c.parameter === id)?.label ?? (d.parameters?.find((p) => p.id === id)?.name ?? id).replace(/^.*· /, '');
/** A column's word before its control: `Level` as `level`, `EQ hi` as it is. */
const wordOf = (label: string) => (/^.[A-Z]/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1));
const some = (params: readonly FaceParam[], label?: string, part?: string): DeviceFaceGroup[] =>
  params.length ? [{ ...(label ? { label } : {}), ...(part ? { part } : {}), params }] : [];

/** What an instrument's row is played by beside its program (a synth's macros, else all of its sound), by section: what another node shows is set there. */
function knobsOf(d: Driver, g: Graph, n: GraphNode, r: Row, k: DeviceStageKnows): DeviceFaceGroup[] {
  const part = d.stage?.parts.find((p) => p.id === r.id);
  const channel = typeof part?.channel === 'object' ? part.channel.part : r.id;
  const elsewhere = new Set([...parametersIn({ ...g, nodes: g.nodes.filter((x) => x.id !== n.id) }), ...parametersOfNode(n)]);
  const own = deviceKnobs(d.parameters ?? [], channel, r.label).filter((x) => !elsewhere.has(x.parameter.id));
  const played = own.some((x) => x.parameter.played);
  const sections = new Map<string, FaceParam[]>();
  for (const x of own) {
    if (played && !x.parameter.played) continue;
    const at = played
      ? ''
      : x.parameter.id
          .split('.')
          .slice(1, -1)
          .join(' ')
          .replace(/(\D)(\d)/g, '$1 $2');
    sections.set(at, [...(sections.get(at) ?? []), ...paramOf(d, x.parameter.id, x.label, k)]);
  }
  return [...sections].flatMap(([label, params]) => some(params, label));
}

/** What a row is set by: its cells, each by its column's word, and what else is its alone. */
function rowParams(d: Driver, n: GraphNode, r: Row, k: DeviceStageKnows): FaceParam[] {
  const cells = (n.columns ?? []).flatMap((c) => {
    const id = c.is === 'channel' ? undefined : r.cells?.[c.id];
    const program = id === undefined ? undefined : programBy(d, id);
    return id === undefined ? [] : paramOf(d, id, program ? 'plays' : wordOf(c.label), k, program);
  });
  return [
    ...cells,
    ...(r.parameters ?? []).flatMap((id) => {
      const program = programBy(d, id);
      return paramOf(d, id, program ? 'plays' : short(d, id), k, program);
    }),
  ];
}

/** How much of each row goes out by a row named as one of its node's columns: a mixer's send. */
const crossing = (d: Driver, n: GraphNode, row: string, k: DeviceStageKnows): DeviceFaceGroup[] =>
  n.columns?.some((c) => c.id === row)
    ? some(
        n.rows.flatMap((r) => (r.cells?.[row] ? paramOf(d, r.cells[row], r.label, k) : [])),
        'how much of each',
      )
    : [];

/** The graph a node stands in, at any depth. */
function graphWith(g: Graph, node: string): Graph | undefined {
  return g.nodes.some((n) => n.id === node) ? g : g.nodes.flatMap((n) => (n.graph ? [graphWith(n.graph, node)] : [])).find((x) => x);
}

/** What a node says of itself where nothing sets it. */
const SAYS: Partial<Record<NonNullable<GraphNode['role']>, string>> = {
  mixer: 'Its levels are set on the device: its driver tells no control of them.',
  sequencer: 'Its driver tells no control of it.',
};

/**
 * What is set at a place of a device's graph (decision 207), by one rule: a node's own parameters, then a group for each
 * of its rows, then what is inside it; a row's, its own alone. An instrument's row brings the sound of its part, and
 * where a mixer's column goes out by a row, that row, and an effect it feeds, bring how much of each. `folded`: the rows
 * a node leaves out, by id, unless one is asked for.
 */
export function panelOf(d: Driver, whole: Graph, at: NodeAt, k: DeviceStageKnows, folded: ReadonlySet<string> = new Set()): DeviceNodeFace {
  const g = graphWith(whole, at.node);
  const found = g?.nodes.find((x) => x.id === at.node);
  if (!g || !found) return { groups: [] };
  const n = { ...found, rows: found.rows.filter((r) => r.id === at.row || !(folded.has(r.id) || folded.has(r.of ?? ''))) };
  const fed = edgesOf(g).filter((e) => e.to.some((x) => x.node === n.id)).flatMap((e) => e.from); // prettier-ignore
  const own = (r: Row, label?: string): DeviceFaceGroup[] => {
    const groups = [...some(rowParams(d, n, r, k), label, r.id), ...(n.role === 'instrument' && r.in ? knobsOf(d, whole, n, r, k) : [])];
    return label && n.role === 'instrument' ? groups.map((x) => ({ ...x, label: x.label && x.label !== label ? `${label} · ${x.label}` : label })) : groups;
  };
  const row = at.row === undefined ? undefined : n.rows.find((r) => r.id === at.row);
  const inside = (x: GraphNode): DeviceFaceGroup[] => x.graph?.nodes.flatMap((y) => [...some((y.parameters ?? []).flatMap((id) => paramOf(d, id, short(d, id), k)), y.title), ...inside(y)]) ?? []; // prettier-ignore
  // (what a cell of its rows shows is not told twice)
  const shown = new Set(n.rows.flatMap((r) => parameterCells(n, r).map(([, id]) => id)));
  const groups = row
    ? [...own(row), ...crossing(d, n, row.id, k)]
    : [
        ...some((n.parameters ?? []).filter((id) => n.role === 'effect' || !shown.has(id)).flatMap((id) => paramOf(d, id, short(d, id), k))),
        ...(n.role === 'effect' ? [] : n.rows.flatMap((r) => own(r, n.rows.length > 1 ? r.label : undefined))),
        ...inside(n),
        ...fed.flatMap((x) => {
          const from = g.nodes.find((y) => y.id === x.node);
          return from ? crossing(d, from, x.row, k) : [];
        }),
      ];
  const says = n.says ?? row?.says;
  return { groups, ...(groups.length ? {} : { says: says ?? (n.role && SAYS[n.role]) ?? 'Its driver tells no control of it.' }) };
}
