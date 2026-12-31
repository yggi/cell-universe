/**
 * A device as its page says it (decision 212): the jacks, the channels, the programs and the controls the person names,
 * with a control's values and the program it stands for, laid over what the device's driver says as one more layer. What
 * comes out is an ordinary driver, so whatever reads one reads the page: a device no driver knows is its page over plain
 * MIDI, and a device one does keeps its driver under the names given. Pure.
 */
import type { Panel } from '@yggi/webmidi/panels';
import type { DevicePage } from '../format/library';
import type { YamlValue } from '../format/yaml';
import { nameId } from '../midi/controls';
import { midi, notes, type GraphNode, type Row } from '../graph';
import { channelCells, channelRouter, fixedChannel, SOUND, type DeviceGraph } from './graph';
import type { Driver } from './driver';
import { inp, jack, outp, streamKey, type Jack, type PortSignal, type Through } from './jacks';
import { laidOver, type LayerGives } from './layers';
import { PROGRAM_LOSES } from './programs';
import { channelsOf, type ControlPart, type RemoteControl } from './remote-control';
import type { DeviceParameter, ParameterAddress, ParameterDomain, WhenProgram } from './state';
import type { DeviceVoice } from './voices';

const SEEN = "said on the device's page";
type Said = { readonly [key: string]: YamlValue };

/** A jack the page says: what it carries each way, sound on so many channels, and the jack whose signal it passes on. */
export interface SaidJack {
  readonly id: string;
  readonly label: string;
  readonly connector: string;
  readonly in: readonly PortSignal[];
  readonly out: readonly PortSignal[];
  readonly channels?: number;
  readonly thru?: string;
  readonly usb: boolean;
}
/** A channel the page says: a part of the device, by its driver's id or one of its own, what plays it and the jack it is heard on. */
export interface SaidPart {
  readonly id: string;
  readonly name?: string;
  readonly channel?: number;
  readonly plays?: 'keys' | 'pads';
  readonly out?: string;
  readonly notes: readonly { readonly note: number; readonly name: string }[];
}
/** A program's name on a part: its number as people count them, from 1, and the bank it is in (as CC 0 sends it) where that is said. */
export interface SaidProgram {
  readonly part: string;
  readonly bank?: number;
  readonly program: number;
  readonly name: string;
}
/** A control the page names on a part, by a CC or an NRPN: while which program, between which values, what they read as and are called. */
export interface SaidControl {
  readonly part: string;
  readonly name: string;
  readonly at: { readonly kind: 'cc'; readonly number: number } | { readonly kind: 'nrpn'; readonly msb: number; readonly lsb: number };
  readonly when?: { readonly bank?: number; readonly program: number };
  readonly min?: number;
  readonly max?: number;
  readonly reads?: { readonly lo: number; readonly hi: number; readonly unit?: string; readonly step?: number };
  readonly values: readonly { readonly from: number; readonly to?: number; readonly name: string }[];
}
export interface SaidDevice {
  readonly jacks: readonly SaidJack[];
  readonly parts: readonly SaidPart[];
  readonly programs: readonly SaidProgram[];
  readonly controls: readonly SaidControl[];
}

const isMap = (v: YamlValue | undefined): v is Said => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: YamlValue | undefined): readonly Said[] => (Array.isArray(v) ? v.filter(isMap) : []);
const word = (v: YamlValue | undefined): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : undefined);
const whole = (v: YamlValue | undefined, lo: number, hi: number): number | undefined => (typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : undefined);
const real = (v: YamlValue | undefined): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
const ID = /^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u;
const named = (o: Said, called: 'label' | 'name'): { readonly id: string; readonly called?: string } | undefined => {
  const name = word(o[called]);
  const id = word(o.id) ?? (name && nameId(name));
  return id && ID.test(id) ? { id, ...(name ? { called: name } : {}) } : undefined;
};
const once = <T>(items: readonly T[], key: (x: T) => string): T[] => [...new Map([...items].reverse().map((x) => [key(x), x])).values()].reverse();
const SIGNALS: readonly PortSignal[] = ['midi', 'audio', 'clock'];
const carried = (v: YamlValue | undefined): PortSignal[] => SIGNALS.filter((s) => (Array.isArray(v) ? v.includes(s) : v === s));

/** What a device's page says of it, each entry checked; one that can't be read is passed by, and of two the same the first stands. */
export function saidOf(meta: Said): SaidDevice {
  const jacks = list(meta.jacks).flatMap((o): SaidJack[] => {
    const n = named(o, 'label');
    const [into, out] = [carried(o.in), carried(o.out)];
    if (!n || (!into.length && !out.length)) return [];
    const [channels, thru] = [whole(o.channels, 1, 64), word(o.thru)];
    return [{ id: n.id, label: n.called ?? n.id, connector: word(o.connector) ?? '', in: into, out, usb: o.usb === true, ...(channels ? { channels } : {}), ...(thru ? { thru } : {}) }]; // prettier-ignore
  });
  const parts = list(meta.parts).flatMap((o): SaidPart[] => {
    const n = named(o, 'name');
    if (!n) return [];
    const [channel, out] = [whole(o.channel, 1, 16), word(o.out)];
    const names = list(o.notes).flatMap((x) => {
      const [note, name] = [whole(x.note, 0, 127), word(x.name)];
      return note === undefined || !name ? [] : [{ note, name }];
    });
    return [
      {
        id: n.id,
        notes: once(names, (x) => String(x.note)),
        ...(n.called ? { name: n.called } : {}),
        ...(channel ? { channel } : {}),
        ...(o.plays === 'keys' || o.plays === 'pads' ? { plays: o.plays } : {}),
        ...(out ? { out } : {}),
      },
    ];
  });
  const programs = list(meta.programs).flatMap((o): SaidProgram[] => {
    const [part, name, program, bank] = [word(o.part), word(o.name), whole(o.program, 1, 128), whole(o.bank, 0, 127)];
    // (a bank that can't be read would name another bank's program)
    if (!part || !name || !program || (o.bank !== undefined && bank === undefined)) return [];
    return [{ part, program, name, ...(bank === undefined ? {} : { bank }) }];
  });
  const controls = list(meta.controls).flatMap((o): SaidControl[] => {
    const [part, name, cc] = [word(o.part), word(o.name), whole(o.cc, 0, 127)];
    const pair = typeof o.nrpn === 'string' ? /^(\d{1,3}):(\d{1,3})$/.exec(o.nrpn) : null;
    const nrpn = pair && Number(pair[1]) <= 127 && Number(pair[2]) <= 127 ? { kind: 'nrpn' as const, msb: Number(pair[1]), lsb: Number(pair[2]) } : undefined;
    const at = cc !== undefined ? { kind: 'cc' as const, number: cc } : nrpn;
    const when = whenOf(o.when);
    // (one for a program that can't be read would stand for them all)
    if (!part || !name || !at || when === null) return [];
    const [min, max] = [whole(o.min, 0, 127), whole(o.max, 0, 127)];
    const reads = readsOf(o.reads);
    const values = list(o.values)
      .flatMap((x) => {
        const [from, to, called] = [whole(x.from, 0, 127), whole(x.to, 0, 127), word(x.name)];
        return from === undefined || !called || (to !== undefined && to < from) ? [] : [{ from, name: called, ...(to === undefined ? {} : { to }) }];
      })
      .sort((a, b) => a.from - b.from);
    const across = min !== undefined && max !== undefined && min >= max ? {} : { ...(min === undefined ? {} : { min }), ...(max === undefined ? {} : { max }) };
    return [{ part, name, at, values: once(values, (x) => String(x.from)), ...(when ? { when } : {}), ...across, ...(reads ? { reads } : {}) }];
  });
  return {
    jacks: once(jacks, (j) => j.id),
    parts: once(parts, (p) => p.id),
    programs: once(programs, (p) => `${p.part}/${p.bank ?? ''}/${p.program}`),
    controls: once(controls, (c) => `${c.part}/${addressKey(c.at)}/${c.when ? `${c.when.bank ?? ''}:${c.when.program}` : ''}`),
  };
}

/** The program a control stands for: a number, or a map of `program` and `bank`; null where it is said and can't be read. */
function whenOf(v: YamlValue | undefined): SaidControl['when'] | null {
  if (v === undefined) return undefined;
  const o: Said = isMap(v) ? v : { program: v };
  const [program, bank] = [whole(o.program, 1, 128), whole(o.bank, 0, 127)];
  return program === undefined || (o.bank !== undefined && bank === undefined) ? null : { program, ...(bank === undefined ? {} : { bank }) };
}
function readsOf(v: YamlValue | undefined): SaidControl['reads'] {
  if (!isMap(v)) return undefined;
  const [lo, hi, unit, step] = [real(v.from), real(v.to), word(v.unit), real(v.step)];
  return lo === undefined || hi === undefined || lo === hi ? undefined : { lo, hi, ...(unit ? { unit } : {}), ...(step ? { step } : {}) };
}
const addressKey = (a: SaidControl['at']): string => (a.kind === 'cc' ? `cc${a.number}` : `nrpn${a.msb}-${a.lsb}`);

/** Whether a page says anything of its device beyond what its driver does. */
const saysAny = (s: SaidDevice): boolean => s.jacks.length + s.parts.length + s.programs.length + s.controls.length > 0;

const jackOf = (j: SaidJack): Jack =>
  jack(
    j.id,
    j.label,
    j.connector || (j.usb ? 'USB' : ''),
    [...j.in.map((s) => inp(s, s === 'audio' ? j.channels : undefined)), ...j.out.map((s) => outp(s, s === 'audio' ? j.channels : undefined))],
    SEEN,
    j.usb ? { usb: true } : {},
  );

/** What a jack passes on of another's, as the page says it (`thru`): each signal the one takes and the other gives. */
const passedOn = (said: SaidDevice, jacks: readonly Jack[]): Through[] =>
  said.jacks.flatMap((j) => {
    const from = j.thru === j.id ? undefined : jacks.find((x) => x.id === j.thru)?.modes.flatMap((m) => m.streams.filter((s) => s.direction === 'in' && j.out.includes(s.signal)));
    return (from ?? []).map((s) => ({ from: streamKey(j.thru!, s), to: streamKey(j.id, outp(s.signal)), seen: SEEN }));
  });

/** The id of the parameter a bank's programs are chosen by on a part. */
const programId = (part: string, bank?: number): string => `${part}.program${bank === undefined ? '' : `-bank${bank}`}`;

/** Names given to values by number, over what a domain calls them: a choice's label, or beside a range's numbers. */
function withNames(p: DeviceParameter, names: ReadonlyMap<number, string>): DeviceParameter {
  if (p.domain.kind === 'choice') return { ...p, domain: { kind: 'choice', choices: p.domain.choices.map((c) => ({ ...c, label: names.get(c.from) ?? c.label })) } };
  return { ...p, programs: { ...(p.programs ?? { last: p.domain.kind === 'range' ? p.domain.hi : 127 }), named: { ...p.programs?.named, ...Object.fromEntries(names) } } };
}

/** The parameters the page names: a program for each part and bank, and each control; one its driver has at that address keeps its id and what is known of it. */
function parametersOf(base: readonly DeviceParameter[], said: SaidDevice, parts: readonly ControlPart[]): DeviceParameter[] {
  const label = (id: string) => parts.find((p) => p.id === id)?.label ?? id;
  const has = new Set(parts.map((p) => p.id));
  const out = new Map<string, DeviceParameter>();
  const now = (fits: (a: ParameterAddress) => boolean) => [...base, ...out.values()].find((p) => !p.when && fits(p.address));
  const program = (part: string, bank?: number): DeviceParameter =>
    now((a) => a.kind === 'program' && a.part === part && a.bank === bank) ?? {
      id: programId(part, bank),
      name: `${label(part)} program${bank === undefined ? '' : `, bank ${bank}`}`,
      aspect: 'sound',
      domain: { kind: 'range', lo: 0, hi: 127 },
      address: { kind: 'program', part, ...(bank === undefined ? {} : { bank }) },
      recalls: true,
      loses: { says: PROGRAM_LOSES },
      programs: { last: 127 },
      seen: SEEN,
    };
  // (a part the page adds has programs, named or not, as any MIDI device's channel has)
  // (not one whose driver plays its channels on a port of their own: it says itself how each is given its sound)
  for (const p of parts.some((x) => x.port) ? [] : said.parts) if (has.has(p.id) && !base.some((x) => x.address.kind === 'program' && x.address.part === p.id) && !driverHas(base, p.id)) out.set(programId(p.id), program(p.id)); // prettier-ignore
  for (const n of said.programs.filter((p) => has.has(p.part))) {
    const p = program(n.part, n.bank);
    out.set(p.id, withNames(out.get(p.id) ?? p, new Map([[n.program - 1, n.name]])));
  }
  for (const c of said.controls) {
    if (!has.has(c.part)) continue;
    const at = c.at;
    const was = now(
      (a) => a.kind === at.kind && a.part === c.part && (at.kind === 'cc' ? a.kind === 'cc' && a.number === at.number : a.kind === 'nrpn' && a.msb === at.msb && a.lsb === at.lsb),
    );
    const when: WhenProgram | undefined = c.when && { parameter: program(c.part, c.when.bank).id, value: c.when.program - 1 };
    if (when && c.when) out.set(when.parameter, out.get(when.parameter) ?? program(c.part, c.when.bank));
    const domain: ParameterDomain | undefined = c.values.length
      ? { kind: 'choice', choices: c.values.map((v) => ({ from: v.from, label: v.name, ...(v.to === undefined ? {} : { to: v.to }) })) }
      : c.min !== undefined || c.max !== undefined || c.reads
        ? { kind: 'range', lo: c.min ?? 0, hi: c.max ?? 127 }
        : undefined;
    // (over 14 bits, or in a band of a shared NRPN, its values are not the page's 0 to 127: its name alone is taken)
    const plain = !was || was.address.kind !== 'nrpn' || !(was.address.fine || was.address.band);
    const { reads: _reads, ...rest } = was ?? {
      id: `${c.part}.${addressKey(at)}`,
      // (a channel's volume is its level in the mix, whatever it is called)
      aspect: at.kind === 'cc' && at.number === 7 ? ('flow' as const) : ('sound' as const),
      domain: { kind: 'range', lo: 0, hi: 127 } as const,
      address: { ...at, part: c.part } as ParameterAddress,
      seen: SEEN,
    };
    const id = c.when ? `${rest.id}-${programId(c.part, c.when.bank).slice(c.part.length + 1)}-${c.when.program}` : rest.id;
    const reads = plain ? (c.reads ?? (domain ? undefined : was?.reads)) : was?.reads;
    out.set(id, { ...rest, id, name: c.name, word: c.name, ...(plain && domain ? { domain } : {}), ...(reads ? { reads } : {}), ...(when ? { when } : {}) });
  }
  return [...out.values()];
}
const driverHas = (base: readonly DeviceParameter[], part: string): boolean => base.some((x) => x.address.kind !== 'menu' && x.address.part === part);

/** A driver's parts under the names given, and those the page adds, each on its channel. */
function partsWith(base: readonly ControlPart[], said: readonly SaidPart[]): ControlPart[] {
  const over = new Map(said.map((p) => [p.id, p]));
  // (a channel named on a device whose notes go to a port of their own is played there too)
  const port = base.find((p) => p.port)?.port;
  return [
    ...base.map((p) => {
      const s = over.get(p.id);
      return s ? { ...p, ...(s.name ? { label: s.name } : {}), ...(s.channel && s.channel >= p.channels[0] && s.channel <= p.channels[1] ? { channel: s.channel } : {}) } : p;
    }),
    ...said
      .filter((p) => p.channel && !base.some((b) => b.id === p.id))
      .map((p): ControlPart => ({ id: p.id, label: p.name ?? p.id, channel: p.channel!, channels: [1, 16], seen: SEEN, ...(port ? { port } : {}) })),
  ];
}

/** The voices of the parts: a driver's under the names given, and one for each the page adds, played by keys or by its named notes. */
function voicesWith(base: RemoteControl | undefined, said: readonly SaidPart[], parts: readonly ControlPart[], given: Readonly<Record<string, number>>): DeviceVoice[] {
  const was = base?.voices?.(given) ?? [];
  const pads = (p: SaidPart) => [...p.notes].sort((a, b) => a.note - b.note).map((n) => ({ key: n.note, label: n.name }));
  /** A voice of the driver's on a channel of its own (its id no part's), which a channel the page names is. */
  const own = (v: DeviceVoice) => !base!.parts.some((p) => v.id === p.id || v.id.startsWith(`${p.id}:`));
  const named = new Map(said.flatMap((s) => (base?.parts.some((p) => p.id === s.id) ? [] : was.filter((v) => own(v) && v.channel === given[s.id]).map((v) => [v.id, s] as const))));
  const known = was.map((v): DeviceVoice => {
    const called = named.get(v.id);
    if (called) return { ...v, label: called.name ?? v.label };
    const s = said.find((p) => p.id === v.part && !own(v));
    if (!s) return v;
    const label = s.name && (v.id === v.part || v.label === base!.parts.find((p) => p.id === v.part)?.label) ? s.name : v.label;
    const names = new Map(s.notes.map((n) => [n.note, n.name]));
    return { ...v, label, ...(v.pads ? { pads: v.pads.map((x) => ({ ...x, label: names.get(x.key) ?? x.label })) } : {}) };
  });
  const added = said.flatMap((s): DeviceVoice[] => {
    const part = parts.find((p) => p.id === s.id);
    if (!part || base?.parts.some((p) => p.id === s.id) || [...named.values()].includes(s)) return [];
    const drums = s.plays === 'pads';
    return [{ id: s.id, label: part.label, part: s.id, channel: given[s.id]!, role: drums ? 'drums' : 'pitched', about: "a channel named on the device's page", seen: SEEN, ...(drums && s.notes.length ? { pads: pads(s) } : {}) }]; // prettier-ignore
  });
  return [...known, ...added];
}

/** The device's inside where no driver says one: its channels, the voices on them, a mix for each jack that has a level or several of them, and its jacks. */
function insideOf(said: SaidDevice, parts: readonly ControlPart[], jacks: readonly Jack[], parameters: readonly DeviceParameter[]): DeviceGraph {
  const carries = (j: Jack, signal: PortSignal, way: 'in' | 'out') => j.modes.some((m) => m.streams.some((s) => s.signal === signal && s.direction === way));
  const at = (part: string, fits: (a: ParameterAddress) => boolean) =>
    parameters.find((p) => !p.when && p.address.kind !== 'menu' && p.address.part === part && fits(p.address))?.id;
  const program = (part: string) => at(part, (a) => a.kind === 'program');
  const level = (part: string) => at(part, (a) => a.kind === 'cc' && a.number === 7);
  const outs = jacks.filter((j) => carries(j, 'audio', 'out'));
  const heard = parts.map((p) => {
    const to = said.parts.find((s) => s.id === p.id)?.out;
    return { part: p, jack: to === undefined ? outs[0] : outs.find((j) => j.id === to) };
  });
  const mixes = outs.map((j) => ({ jack: j, parts: heard.filter((h) => h.jack === j).map((h) => h.part) })).filter((m) => m.parts.length > 1 || m.parts.some((p) => level(p.id)));
  const mixed = (j: Jack) => mixes.some((m) => m.jack === j);
  const row = (p: ControlPart, more: Partial<Row>): Row => ({ id: p.id, label: p.label, ...more });
  const cell = (id: string, parameter: string | undefined) => (parameter ? { cells: { [id]: parameter } } : {});
  // (the rows that are no part's begin with `_`, which no id a page gives does)
  const nodes: GraphNode[] = [
    { ...channelRouter([]), rows: [{ id: '_midi', label: 'MIDI', in: [midi()] }, ...parts.map((p) => row(p, { out: [notes], cells: { channel: p.id } }))] },
    { id: 'voices', title: 'Voices', role: 'instrument', columns: [{ id: 'program', label: 'Program', is: 'patch' }], rows: parts.map((p) => row(p, { in: [notes], out: SOUND, ...cell('program', program(p.id)) })) }, // prettier-ignore
    ...mixes.map((m): GraphNode => ({
      id: `mix-${m.jack.id}`,
      title: mixes.length > 1 ? `Mix, ${m.jack.label}` : 'Mix',
      role: 'mixer',
      columns: [{ id: 'level', label: 'Level', is: 'level' }],
      rows: [...m.parts.map((p) => row(p, { in: SOUND, ...cell('level', level(p.id)) })), { id: '_main', label: 'Main', out: SOUND }],
    })),
  ];
  const passed = said.jacks.filter((j) => j.thru && j.thru !== j.id && j.out.some((s) => said.jacks.find((x) => x.id === j.thru)?.in.includes(s)));
  // what a thru passes on is split before the channels: a port takes one wire
  const split = [...new Set(passed.filter((j) => j.out.includes('midi')).map((j) => j.thru!))].map((from) => ({
    from,
    to: passed.filter((j) => j.thru === from && j.out.includes('midi')),
  }));
  const inlets = jacks.filter((j) => carries(j, 'midi', 'in')).map((j) => (split.some((s) => s.from === j.id) ? `thru-${j.id}/own` : `#${j.id}${j.usb ? '/midi' : ''}`));
  nodes.unshift(
    ...split.map((s): GraphNode => ({
      id: `thru-${s.from}`,
      title: 'Thru',
      role: 'router',
      rows: [
        { id: 'midi', label: 'MIDI', in: [midi()] },
        { id: 'own', label: 'To its channels', out: [midi()] },
        ...s.to.map((j) => ({ id: `to-${j.id}`, label: j.label, out: [midi()] })),
      ],
    })),
  );
  const wires = [
    ...(inlets.length ? [`${inlets.join(', ')} > channels/_midi`] : []),
    ...split.flatMap((s) => [`#${s.from} > thru-${s.from}/midi`, ...s.to.map((j) => `thru-${s.from}/to-${j.id} > #${j.id}`)]),
    ...passed.filter((j) => !j.out.includes('midi')).map((j) => `#${j.thru} > #${j.id}`),
    'channels > voices',
    ...heard.flatMap((h) => (!h.jack ? [] : [`voices/${h.part.id} > ${mixed(h.jack) ? `mix-${h.jack.id}/${h.part.id}` : `#${h.jack.id}${h.jack.usb ? '/audio' : ''}`}`])),
    ...mixes.map((m) => `mix-${m.jack.id}/_main > #${m.jack.id}${m.jack.usb ? '/audio' : ''}`),
  ];
  return { seen: SEEN, nodes, wires };
}

/** A driver's graph with its rows under the names given to their parts, where the row was called what the part was, or has the channel the page names for itself. */
function renamed(g: DeviceGraph, was: readonly ControlPart[], now: readonly ControlPart[]): DeviceGraph {
  const names = new Map(was.flatMap((p) => { const n = now.find((x) => x.id === p.id); return n && n.label !== p.label ? [[p.label, n.label] as const] : []; })); // prettier-ignore
  const on = new Map(now.flatMap((p) => (p.label !== was.find((x) => x.id === p.id)?.label && (p.port || !was.some((x) => x.id === p.id)) ? [[p.channel, p.label] as const] : [])));
  const rows = new Map(channelCells(g).flatMap(([id, cell]) => { const label = on.get(fixedChannel(cell) ?? 0); return label ? [[id, label] as const] : []; })); // prettier-ignore
  const rename = (n: GraphNode): GraphNode => ({
    ...n,
    rows: n.rows.map((r) => ({ ...r, label: rows.get(r.id) ?? names.get(r.label) ?? r.label })),
    ...(n.graph ? { graph: { ...n.graph, nodes: n.graph.nodes.map(rename) } } : {}),
  });
  return names.size || rows.size ? { ...g, nodes: g.nodes.map(rename) } : g;
}

/** A driver with a device's page laid over it: the same driver where the page says nothing of the device. */
export function describedBy(driver: Driver, page: Pick<DevicePage, 'meta' | 'port' | 'audio'>): Driver {
  const said = saidOf(page.meta);
  if (!saysAny(said)) return driver;
  const control = driver.remoteControl;
  // plain MIDI's one channel stands for whichever the device listens on: the channels a page names take its place
  const plain = !!driver.generic && said.parts.some((p) => p.channel);
  const under: Driver = plain ? { ...driver, parameters: [], ...(control ? { remoteControl: { ...control, parts: [], voices: undefined } } : {}) } as Driver : driver; // prettier-ignore
  const base = under.remoteControl?.parts ?? under.parts ?? [];
  const parts = partsWith(base, said.parts);
  const own = said.jacks.map(jackOf);
  // a device seen on a port here keeps the cable it is seen by, where the page says no USB jack of its own
  const seen =
    !driver.jacks && !own.some((j) => j.usb)
      ? [...(page.port !== undefined ? [inp('midi'), outp('midi')] : []), ...(page.audio !== undefined ? [inp('audio'), outp('audio')] : [])]
      : [];
  const jacks = [...(seen.length ? [jack('usb', 'USB', 'USB', seen, 'derived from its page: its MIDI port and its audio', { usb: true })] : []), ...(driver.jacks ?? []).map((j) => own.find((x) => x.id === j.id) ?? j), ...own.filter((j) => !driver.jacks?.some((x) => x.id === j.id))]; // prettier-ignore
  const parameters = parametersOf(under.parameters ?? [], said, parts);
  const first = parts[0];
  const remoteControl: RemoteControl | undefined = !said.parts.length
    ? undefined
    : {
        ...(under.remoteControl ?? { leftOut: [], sources: [] }),
        parts,
        panel: (given) => (plain || !under.remoteControl ? keysOn(parts, given) : under.remoteControl.panel(given)),
        voices: (given) => voicesWith(under.remoteControl, said.parts, parts, channelsOf({ parts }, given)),
      };
  const graph = driver.graph === 'setup' ? undefined : driver.graph ? renamed(driver.graph, base, parts) : plain && first ? insideOf(said, parts, jacks, parameters) : undefined;
  const through = passedOn(said, jacks);
  const gives: LayerGives = {
    ...(through.length ? { through: [...(driver.through ?? []), ...through] } : {}),
    ...(parameters.length ? { parameters } : {}),
    ...(remoteControl ? { remoteControl } : {}),
    ...(graph && graph !== driver.graph ? { graph } : {}),
  };
  return laidOver(under, { id: 'page', gives }, own.length || seen.length ? jacks : undefined);
}

/** Keys for the first part played by them, on its channel. */
function keysOn(parts: readonly ControlPart[], given: Readonly<Record<string, number>>): Panel {
  const first = parts[0]!;
  return {
    id: 'midi-device',
    name: first.label,
    channel: channelsOf({ parts }, given)[first.id]!,
    children: [{ type: 'keyboard', id: 'keys', label: first.label, low: 36, high: 84 }],
  };
}
