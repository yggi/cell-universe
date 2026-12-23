/**
 * What each node of a device's stage sets, as faces (decision 200): the driver's stage names the parameters a part's
 * instrument, its strips, a shared effect and a stage of the whole mix are set by (decision 196), so what can be turned
 * at a node is read from it and never listed beside it. A parameter is drawn as any stage's is (`face.ts`), its value as
 * the device's state knows it and what its number means where the driver says. Nothing here is sent. Pure.
 */
import type { Driver } from '../devices/driver';
import type { StagePart, StageProgram } from '../devices/stage';
import type { DeviceParameter } from '../devices/state';
import { deviceKnobs } from './device-knobs';
import type { DeviceStageKnows } from './device-stage';
import type { FaceParam } from './face';
import type { GraphNode } from './stage-graph';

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
  const program = d.stage?.parts.flatMap((x) => (x.plays.kind === 'own' && x.plays.program ? [x.plays.program] : [])).find((x) => x.parameter === id);
  if (typeof value === 'string') {
    const choices = program ? programsOf(d, program, k) : p.domain.kind === 'choice' ? spread(p.domain.choices.map((c) => ({ value: c.from, label: c.label }))) : [];
    const to = choices.find((c) => c.label === value)?.value;
    return to === undefined ? undefined : { parameter: p, to };
  }
  if (p.domain.kind === 'switch') return { parameter: p, to: value ? Math.max(p.domain.on, 127) : 0 };
  if (p.domain.kind !== 'range') return undefined;
  return { parameter: p, to: Math.round(across(Number(value), p.reads ?? p.domain, p.domain)) };
}

/** What a part's own instrument is set by, its program first: what it is played by where its driver says (a synth's macros), by section. */
function instrumentOf(d: Driver, p: StagePart, k: DeviceStageKnows): DeviceFaceGroup[] {
  if (p.plays.kind !== 'own') return [];
  const program = p.plays.program;
  const first = program ? paramOf(d, program.parameter, 'plays', k, program) : [];
  const groups: DeviceFaceGroup[] = first.length ? [{ params: first }] : [];
  if (typeof p.channel !== 'object') return groups;
  // (what sets its strips, a shared effect or the whole mix is set at their own nodes)
  const elsewhere = new Set([
    ...p.strips.flatMap((s) => [s.level, s.pan, s.mute, ...Object.values(s.sends ?? {})]),
    ...[...(d.stage?.sends ?? []), ...(d.stage?.main ?? [])].flatMap((e) => e.parameters ?? []),
  ]);
  const own = deviceKnobs(d.parameters ?? [], p.channel.part, p.label).filter((x) => !elsewhere.has(x.parameter.id) && x.parameter.id !== program?.parameter);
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
  return [...groups, ...[...sections].map(([label, params]) => ({ ...(label ? { label } : {}), params }))];
}

const short = (d: Driver, id: string) => (d.parameters?.find((p) => p.id === id)?.name ?? id).replace(/^.*· /, '');

/** What a node of a device's stage sets, and what it is where that is nothing. */
export function deviceFaceOf(d: Driver, n: Pick<GraphNode, 'id' | 'kind' | 'part' | 'page'>, k: DeviceStageKnows, shown: readonly string[]): DeviceNodeFace {
  const s = d.stage;
  const says = (words: string): DeviceNodeFace => ({ groups: [], says: words });
  if (!s) return says('');
  const part = s.parts.find((p) => p.id === n.part);
  const there = s.parts.filter((p) => shown.includes(p.id));
  const place = Number(/^(?:send|main)-(\d+)$/.exec(n.id)?.[1] ?? NaN);
  const effect = (ids: readonly string[] | undefined): DeviceFaceGroup[] => {
    const params = (ids ?? []).flatMap((id) => paramOf(d, id, short(d, id), k));
    return params.length ? [{ params }] : [];
  };
  const orSay = (groups: readonly DeviceFaceGroup[], words: string): DeviceNodeFace => (groups.length ? { groups } : says(words));
  switch (n.kind) {
    case 'source':
      if (part?.plays.kind === 'input') {
        const params = (part.plays.controls ?? []).flatMap((c) => paramOf(d, c.parameter, c.label, k));
        return orSay(params.length ? [{ params }] : [], 'Where sound comes in. What is plugged in there is drawn on Setup.');
      }
      return says(`Where notes come in. ${s.split ? s.split.says : 'What plays them is chosen by their channel.'}`);
    case 'arrange':
      return says(s.split?.says ?? 'Each note goes to the part on its channel.');
    case 'events':
      return orSay(
        part?.processor
          ? [{ params: [...paramOf(d, part.processor.parameter, 'processor', k), ...(part.processor.controls ?? []).flatMap((c) => paramOf(d, c.parameter, c.label, k))] }]
          : [],
        'Its driver tells no control of it.',
      );
    case 'instrument':
      if (part?.plays.kind === 'outside') return says('Played outside this device: it is set on its own page.');
      return orSay(part ? instrumentOf(d, part, k) : [], (part?.plays.kind === 'own' && part.plays.says) || 'Its driver tells no control of it.');
    case 'mix':
      return orSay(
        there.flatMap((p) =>
          p.strips.flatMap((t) => {
            const params = [...(t.level ? paramOf(d, t.level, 'level', k) : []), ...(t.pan ? paramOf(d, t.pan, 'pan', k) : []), ...(t.mute ? paramOf(d, t.mute, 'mute', k) : [])];
            return params.length ? [{ label: t.label, part: p.id, params }] : [];
          }),
        ),
        s.join?.says ?? 'Its levels are set on the device: its driver tells no control of them.',
      );
    case 'main': {
      if (n.id.startsWith('main-')) {
        // (by its name: a place of the chain with nothing in it isn't drawn)
        const at = s.main.find((e) => e.id === n.page) ?? s.main[place];
        return orSay(effect(at?.parameters), at?.says ?? 'Its driver tells no control of it.');
      }
      const e = s.sends?.[place];
      const sends = there.flatMap((p) => p.strips.flatMap((t) => (e && t.sends?.[e.id] ? paramOf(d, t.sends[e.id]!, t.label, k) : [])));
      return orSay([...effect(e?.parameters), ...(sends.length ? [{ label: 'how much of each', params: sends }] : [])], 'Its driver tells no control of it.');
    }
    case 'output':
      return says('Where it is heard. What is plugged in there is drawn on Setup.');
    default:
      return says('');
  }
}
