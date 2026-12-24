/**
 * A device's inside as a graph (decision 207): the ports its jacks are, each open to what its driver says it carries, and
 * its features between them. A driver declares that graph itself (`Driver.graph`), or it is read from the stage it
 * declares (decision 196), so every device has one while the drivers move over one by one. Pure.
 */
import { audio, channel, clock, data, midi, network, notes, usb, type Column, type Graph, type GraphNode, type Row, type Signal, type Wire } from '../graph';
import { midiPartsOf, type Driver } from './driver';
import { streamKey, type Direction, type JackStream } from './jacks';
import type { DeviceStage, StageEffect, StagePart, StageStrip } from './stage';

/** What a stream carries, opened: MIDI to its device's parts and the clock where that is known to be on this jack, sound to its channels. */
function signalOf(d: Driver, jack: string, s: JackStream): Signal {
  const id = s.id ?? s.signal;
  if (s.signal === 'audio') return audio(s.names ?? s.channels ?? 2, id);
  if (s.signal === 'midi') {
    const clocked = (s.direction === 'in' ? d.clock?.takes : d.clock?.sends)?.jacks.includes(jack);
    const channels = new Set([...midiPartsOf(d).map((p) => p.id), ...(d.stage?.parts ?? []).filter((p) => typeof p.channel === 'number').map((p) => p.id)]);
    return midi([...[...channels].map(channel), ...(clocked ? [clock] : [])], id);
  }
  return s.signal === 'clock' ? clock : s.signal === 'network' ? network : data;
}

/** A device's jacks as its graph's ports, a jack a row; a USB jack holds its streams, as its cable does. */
export function jackPorts(d: Driver): Row[] {
  return (d.jacks ?? []).map((j) => {
    const ways = (way: Direction) => {
      const streams = new Map(j.modes.flatMap((m) => m.streams.filter((s) => s.direction === way).map((s) => [streamKey(j.id, s), s] as const)));
      const signals = [...streams.values()].map((s) => signalOf(d, j.id, s));
      return signals.length ? (j.usb ? [usb(signals)] : signals) : undefined;
    };
    const [into, out] = [ways('in'), ways('out')];
    return { id: j.id, label: j.label, ...(into ? { in: into } : {}), ...(out ? { out } : {}) };
  });
}

/** A jack's stream as a wire names it: `inputs.audio.in` is `#inputs/audio`, on a USB jack `#usb/usb/midi`. */
function portOf(d: Driver, key: string): string {
  for (const j of d.jacks ?? []) for (const m of j.modes) for (const s of m.streams) if (streamKey(j.id, s) === key) return `#${j.id}/${j.usb ? 'usb/' : ''}${s.id ?? s.signal}`;
  return `#${key}`;
}

const SOUND = [audio()];
const inputControls = (p: StagePart) => (p.plays.kind === 'input' ? (p.plays.controls ?? []) : []);
const clockControls = (s: DeviceStage) => (s.clock ? [s.clock.play, s.clock.source, ...s.clock.controls.map((c) => c.parameter)].filter((x) => x !== undefined) : []);
const effectNode = (e: StageEffect): GraphNode => ({
  id: e.id,
  title: e.label,
  role: 'effect',
  rows: [{ id: 'audio', label: 'Audio', in: SOUND, out: SOUND }],
  ...(e.parameters ? { parameters: e.parameters } : {}),
  ...(e.says ? { says: e.says } : {}),
});

/** A stage's strips as rows of its mixer, one for each: a part's own id where it has one strip. */
const stripRows = (p: StagePart): { readonly id: string; readonly strip: StageStrip }[] =>
  p.strips.map((strip, i) => ({ id: p.strips.length > 1 ? `${p.id}${i + 1}` : p.id, strip }));

/** The graph a driver's stage says; undefined where it has none or a setup fills it. */
export function graphOfStage(d: Driver): Graph | undefined {
  const s = d.stage;
  if (!s || s.filled) return undefined;
  const wires: Wire[] = [];
  const wire = (from: readonly string[], to: readonly string[]) => from.length && to.length && wires.push(`${from.join(', ')} > ${to.join(', ')}`);
  const own = s.sources.filter((x) => !x.streams);
  const played = s.parts.filter((p) => p.channel !== undefined);
  // what plays them: its own sources, a track a part, and its jacks beside them
  const nodes: GraphNode[] = own.map((x) => ({
    id: x.id,
    title: x.label,
    role: 'sequencer',
    rows: played.filter((p) => p.from.includes(x.id)).map((p) => ({ id: p.id, label: p.label, out: [notes] })),
  }));
  if (s.clock)
    nodes.push({ id: 'clock', title: 'Clock', role: 'sequencer', parameters: [...new Set(clockControls(s))], rows: [{ id: 'transport', label: 'Transport', out: [clock] }] });
  const channelOf = (p: StagePart) => (typeof p.channel === 'object' ? p.channel.part : p.id);
  // parts on one channel, told apart by something else (the EP-133's groups, by note): a node takes the channel apart
  const shared = played.filter((p) => played.some((x) => x !== p && channelOf(x) === channelOf(p)));
  if (shared.length)
    nodes.push({
      id: 'split',
      title: s.split?.title ?? 'Split',
      role: 'processor',
      ...(s.split ? { says: s.split.says } : {}),
      rows: [
        ...[...new Set(shared.map(channelOf))].map((c) => ({ id: c, label: s.split?.by ?? 'Notes', in: [notes] })),
        ...shared.map((p) => ({ id: p.id, label: p.label, of: channelOf(p), out: [notes] })),
      ],
    });
  const jacksOf = (p: StagePart) => s.sources.filter((x) => p.from.includes(x.id)).flatMap((x) => (x.streams ?? []).map((k) => `${portOf(d, k)}/${channelOf(p)}/notes`));
  for (const c of new Set(shared.map(channelOf))) wire([...new Set(shared.filter((p) => channelOf(p) === c).flatMap(jacksOf))], [`split/${c}`]);
  const reach = (p: StagePart) => [...own.filter((x) => p.from.includes(x.id)).map((x) => `${x.id}/${p.id}`), ...(shared.includes(p) ? [`split/${p.id}`] : jacksOf(p))];
  const voices = played.filter((p) => p.plays.kind === 'own');
  const processed = played.filter((p) => p.processor);
  if (processed.length)
    nodes.push({
      id: 'processors',
      title: 'Processors',
      role: 'processor',
      columns: [{ id: 'processor', label: 'Processor', is: 'choice' }],
      parameters: processed.flatMap((p) => p.processor!.controls?.map((c) => c.parameter) ?? []),
      rows: processed.map((p) => ({ id: p.id, label: p.label, in: [notes], out: [notes], cells: { processor: p.processor!.parameter } })),
    });
  if (voices.length)
    nodes.push({
      id: 'voices',
      title: 'Voices',
      role: 'instrument',
      columns: [{ id: 'program', label: 'Program', is: 'patch' }],
      rows: voices.flatMap((p): Row[] => {
        const program = p.plays.kind === 'own' ? p.plays.program?.parameter : undefined;
        const row = { id: p.id, label: p.label, in: [notes], ...(program ? { cells: { program } } : {}) };
        const each = stripRows(p);
        return each.length > 1 ? [row, ...each.map((x) => ({ id: x.id, label: x.strip.label, of: p.id, out: SOUND }))] : [{ ...row, out: SOUND }];
      }),
    });
  for (const p of played) {
    const at = p.plays.kind === 'outside' ? `${portOf(d, p.plays.out)}/${channelOf(p)}/notes` : `voices/${p.id}`;
    if (p.processor) wire([`processors/${p.id}`], [at]);
    wire(reach(p), [p.processor ? `processors/${p.id}` : at]);
  }

  const strips = s.parts.flatMap((p) => stripRows(p).map((x) => ({ ...x, p })));
  let mixed: string[] = [];
  if (strips.length) {
    const has = (k: 'level' | 'pan' | 'mute') => strips.some((x) => x.strip[k]);
    const columns: Column[] = [
      { id: 'level', label: 'Level', is: 'level' },
      ...(has('pan') ? [{ id: 'pan', label: 'Pan', is: 'pan' } as const] : []),
      ...(has('mute') ? [{ id: 'mute', label: 'Mute', is: 'switch' } as const] : []),
      ...(s.sends ?? []).map((e) => ({ id: e.id, label: e.label, is: 'amount' }) as const),
      // (what an input is set by before its strip, its EQ: a column a word)
      ...[...new Set(s.parts.flatMap((p) => inputControls(p).map((c) => c.label)))].map((label) => ({ id: label, label, is: 'amount' }) as const),
    ];
    nodes.push({
      id: 'mixer',
      title: s.join?.title ?? 'Mixer',
      role: 'mixer',
      columns,
      ...(s.join ? { says: s.join.says } : {}),
      rows: [
        ...strips.map(({ id, strip: t, p }): Row => {
          const told = { level: t.level, pan: t.pan, mute: t.mute, ...t.sends, ...Object.fromEntries(inputControls(p).map((c) => [c.label, c.parameter])) };
          const cells = Object.fromEntries(Object.entries(told).filter((x): x is [string, string] => x[1] !== undefined));
          return { id, label: t.label, in: SOUND, ...(id === p.id ? {} : { of: p.id }), ...(Object.keys(cells).length ? { cells } : {}), ...(t.said ? { says: t.said } : {}) };
        }),
        { id: 'main', label: 'Main', out: SOUND },
        ...(s.sends ?? []).map((e) => ({ id: e.id, label: e.label, out: SOUND })),
        // (what comes back is in the mix alone, not in what is sent)
        ...(s.sends ?? []).filter((e) => e.returns).map((e) => ({ id: `${e.id}-return`, label: `${e.label} return`, of: 'main', in: SOUND })),
      ],
    });
    mixed = ['mixer/main'];
  }
  for (const p of s.parts) {
    const rows = stripRows(p).map((x) => `mixer/${x.id}`);
    if (p.plays.kind === 'own') stripRows(p).forEach((x, i) => wire([`voices/${x.id}`], [rows[i]!]));
    else {
      const from = p.plays.kind === 'outside' ? `${portOf(d, p.plays.back)}${channelStep(d, p.plays.back, p.plays.channel)}` : portOf(d, p.plays.stream);
      if (rows.length) wire([from], rows);
      else mixed = [from];
    }
  }
  for (const e of s.sends ?? []) {
    if (e.to)
      wire(
        [`mixer/${e.id}`],
        e.to.map((k) => portOf(d, k)),
      );
    else {
      nodes.push(effectNode(e));
      wire([`mixer/${e.id}`], [`${e.id}/audio`]);
      if (e.returns) wire([`${e.id}/audio`], [`mixer/${e.id}-return`]);
    }
  }
  for (const e of s.main) {
    nodes.push(effectNode(e));
    wire(mixed, [`${e.id}/audio`]);
    mixed = [`${e.id}/audio`];
  }
  wire(mixed, s.to.map((k) => portOf(d, k))); // prettier-ignore
  return { ports: jackPorts(d), nodes, wires };
}

/** One channel of a jack's sound, by its name: the Circuit Tracks' Input 2. */
function channelStep(d: Driver, key: string, n: number): string {
  const stream = (d.jacks ?? []).flatMap((j) => j.modes.flatMap((m) => m.streams.map((s) => [streamKey(j.id, s), s] as const))).find(([k]) => k === key)?.[1];
  return `/${stream?.names?.[n - 1] ?? n}`;
}

/** Every parameter a stage names, for a test that its graph names them all. */
export const parametersOfStage = (s: DeviceStage): string[] => [
  ...new Set(
    [
      ...clockControls(s),
      ...s.parts.flatMap((p) => [
        ...inputControls(p).map((c) => c.parameter),
        ...(p.plays.kind === 'own' ? [p.plays.program?.parameter] : []),
        p.processor?.parameter,
        ...(p.processor?.controls ?? []).map((c) => c.parameter),
        ...p.strips.flatMap((t) => [t.level, t.pan, t.mute, ...Object.values(t.sends ?? {})]),
      ]),
      ...[...(s.sends ?? []), ...s.main].flatMap((e) => e.parameters ?? []),
    ].filter((x): x is string => x !== undefined),
  ),
];

/** A device's inside: the graph its driver declares, else the one its stage says. */
export const deviceGraph = (d: Driver): Graph | undefined => (d.graph ? { ...d.graph, ports: jackPorts(d) } : graphOfStage(d));
