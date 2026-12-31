/**
 * A microcell device's inside as a graph (decision 207), read from its manifest where its firmware declares its stage
 * (decision 199). A firmware from before that says only which channels have an instrument of cells of their own, by its
 * `ch<n>.program` controls: its inside is put together from those and from what was read in its source, `yggi/microcell
 * devices/protocell` @ cf20825, src/channels.h, src/audio.h and README.md ("Four instruments at once"). Pure.
 */
import { channelRouter, clock, effectNode, midi, notes, SOUND, type DeviceGraph, type DeviceParameter, type DeviceTransport, type GraphNode, type Row } from '../sdk';
import { AS_CHANNEL_1, pinsOf, programControlsOf } from './inputs';
import type { Manifest, ManifestStage } from './manifest';

type Part = ManifestStage['parts'][number];
/** What a manifest says is inside it, and how each part's level is set where no control tells it. */
interface Inside extends Pick<ManifestStage, 'sources' | 'parts' | 'main' | 'to'> {
  readonly level?: (p: Part) => string;
  readonly seen: string;
}

/** What is inside a device: what its manifest declares, else what its channels' programs show; undefined where neither says. */
function insideOf(m: Manifest): Inside | undefined {
  if (m.stage) return { ...m.stage, seen: `its manifest's stage, ${m.label} ${m.version} (yggi/microcell docs/control-protocol.md, "The manifest"); read, not run` };
  const programs = [...programControlsOf(m)].sort(([a], [b]) => a - b);
  if (!m.engines.some((e) => e.id === 'cells') || programs[0]?.[0] !== 1) return undefined;
  const pins = pinsOf(m).map((p) => p.source.slice(4));
  return {
    sources: [
      { id: 'usb', label: 'USB MIDI', sub: 'its music port', stream: 'usb.midi.in' },
      ...(pins.length ? [{ id: 'pins', label: `Pins ${pins[0]} to ${pins.at(-1)}`, sub: 'each on its channel' }] : []),
    ],
    parts: programs.map(([n, c]) => ({
      id: `ch${n}`,
      label: `Channel ${n}`,
      channel: n,
      from: ['usb', ...(pins.length ? ['pins'] : [])],
      engine: 'cells',
      program: c.id,
      ...(n === 1 ? {} : { none: AS_CHANNEL_1 }),
    })),
    main: [{ id: 'output', label: 'Output', sub: 'volume, limiter', controls: ['out.volume', 'out.gain'] }],
    to: ['speaker.audio.out'],
    // (CC 7 on channel 1 is the device's volume, on another's its own; neither read back)
    level: (p) => (p.channel === 1 ? 'full' : 'by CC 7'),
    seen: 'yggi/microcell devices/protocell @ cf20825: src/channels.h (up to four instruments, a channel without one playing channel 1’s), src/audio.h (mixed, then volume and limiter, mono), README.md; read, not run',
  };
}

/** Its clock, where it has one a host can run: by the names microcell gives its controls. */
export function manifestTransport(m: Manifest): DeviceTransport | undefined {
  const has = (id: string) => m.controls.some((c) => c.id === id);
  if (!has('clock.play') || !has('clock.bpm')) return undefined;
  return {
    play: 'clock.play',
    ...(has('play.panic') ? { silence: 'play.panic' } : {}),
    ...(has('clock.source') ? { source: 'clock.source' } : {}),
    controls: [
      { parameter: 'clock.bpm', label: 'tempo' },
      ...(has('clock.source') ? [{ parameter: 'clock.source', label: 'clock from' }] : []),
      ...(has('clock.click') ? [{ parameter: 'clock.click', label: 'click' }] : []),
    ],
  };
}

/** What its controls are inside it: which programs a part's chooses, and the word of one that sets a processor (its group in the manifest, its own label the channel: "Processor runs by"). */
export function insideControls(m: Manifest): ReadonlyMap<string, Pick<DeviceParameter, 'programs' | 'word'>> {
  const parts = insideOf(m)?.parts ?? [];
  const control = (id: string) => m.controls.find((c) => c.id === id);
  return new Map<string, Pick<DeviceParameter, 'programs' | 'word'>>([
    ...parts.flatMap((p) => (p.processing ?? []).map((id) => [id, { word: (control(id)?.group ?? id).replace(/^Processor /, '') }] as const)),
    ...parts.map((p) => {
      const names = m.engines.find((e) => e.id === p.engine)?.factory ?? [];
      // (a channel without one plays channel 1’s: its first part)
      return [p.program, { programs: { names, last: control(p.program)?.hi ?? 127, ...(p.none === undefined ? {} : { none: p.none, as: parts[0]!.id }) } }] as const;
    }),
  ]);
}

/** What sets all of its pins at once: where they go, their channel, their pressure and how near a hand is felt; each pin's own is on its pins' page. */
const pinSettings = (m: Manifest): readonly string[] => m.controls.filter((c) => c.group === 'Pins' && c.id !== 'pins.learn').map((c) => c.id);

/** The wire's end a stream's key is: `usb.midi.in` is `#usb/midi`. */
const portOf = (stream: string) => `#${stream.split('.').slice(0, 2).join('/')}`;

/** Its inside as a graph; undefined where its manifest doesn't say. */
export function manifestGraph(m: Manifest): DeviceGraph | undefined {
  const s = insideOf(m);
  if (!s) return undefined;
  const row = ({ id, label }: Part) => ({ id, label });
  const own = s.sources.filter((x) => !x.stream);
  const run = manifestTransport(m);
  const processed = s.parts.filter((p) => p.processor);
  const has = (k: 'level' | 'pan') => s.parts.some((p) => p[k]);
  // (a part others are another name of needs no note of it: the net counts them)
  const others = s.parts.some((p) => p.none !== undefined);
  const nodes: GraphNode[] = [
    channelRouter(
      s.parts.map((p, i): Row => ({
        ...row(p),
        out: [notes],
        cells: { channel: String(p.channel) },
        ...(p.note && !(others && i === 0) ? { says: p.note } : {}),
        ...(p.none === undefined ? {} : { parameters: [p.program] }),
      })),
    ),
    ...own.map((x): GraphNode => ({
      id: x.id,
      title: x.label,
      role: 'controller',
      ...(x.id === 'pins' ? { parameters: pinSettings(m) } : {}),
      rows: [{ id: 'midi', label: 'MIDI', out: [midi()], ...(x.sub ? { says: x.sub } : {}) }],
    })),
    ...(run
      ? [
          {
            id: 'clock',
            title: 'Clock',
            role: 'sequencer' as const,
            parameters: [...new Set([run.play, ...(run.source ? [run.source] : []), ...run.controls.map((c) => c.parameter)])],
            rows: [{ id: 'transport', label: 'Transport', out: [clock] }],
          },
        ]
      : []),
    ...(processed.length
      ? [
          {
            id: 'processors',
            title: 'Processors',
            role: 'processor' as const,
            columns: [
              { id: 'processor', label: 'Processor', is: 'choice' as const },
              { id: 'steps', label: 'Steps', is: 'steps' as const },
            ],
            rows: processed.map((p) => ({
              ...row(p),
              in: [notes],
              out: [notes],
              cells: { processor: p.processor! },
              ...(p.processing?.length ? { parameters: p.processing } : {}),
            })),
          },
        ]
      : []),
    {
      id: 'voices',
      title: 'Voices',
      role: 'instrument',
      columns: [{ id: 'program', label: 'Program', is: 'patch' }],
      rows: s.parts.map((p) => ({ ...row(p), in: [notes], out: SOUND, cells: { program: p.program } })),
    },
    {
      id: 'mixer',
      title: 'Mixer',
      role: 'mixer',
      columns: [{ id: 'level', label: 'Level', is: 'level' }, ...(has('pan') ? [{ id: 'pan', label: 'Pan', is: 'pan' } as const] : [])],
      rows: [
        ...s.parts.map((p): Row => {
          const cells = { ...(p.level ? { level: p.level } : {}), ...(p.pan ? { pan: p.pan } : {}) };
          return { ...row(p), in: SOUND, ...(Object.keys(cells).length ? { cells } : {}), ...(s.level ? { says: s.level(p) } : {}) };
        }),
        { id: 'main', label: 'Main', out: SOUND },
      ],
    },
    ...s.main.map((e) => effectNode(e.id, e.label, e.controls, e.sub ? { now: e.sub } : {})),
  ];
  const plain = s.parts.filter((p) => !p.processor);
  const chain = ['mixer/main', ...s.main.map((e) => e.id)];
  return {
    seen: s.seen,
    nodes,
    wires: [
      `${[...s.sources.flatMap((x) => (x.stream ? [portOf(x.stream)] : [])), ...own.map((x) => `${x.id}/midi`)].join(', ')} > channels/midi`,
      ...(processed.length ? ['channels > processors', 'processors > voices'] : []),
      ...(!processed.length ? ['channels > voices'] : plain.map((p) => `channels/${p.id} > voices/${p.id}`)),
      'voices > mixer',
      ...chain.map((x, i) => `${x} > ${chain[i + 1] ?? s.to.map(portOf).join(', ')}`),
    ],
  };
}
