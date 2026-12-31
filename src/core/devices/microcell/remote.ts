/**
 * A microcell device's remote control (decision 164), built from its manifest as its parameters are: its parts on the
 * configuration port (the device on channel 1, each engine on one of its own) and the two it plays on its music port, a
 * melody and drums; its voices there; a face with a button for each engine, its performance controls as knobs (an XY pad
 * for a morph's two axes), and its keys or pads; and every other control folded below, a block for the device and each
 * engine, a tab for each of its groups. A control is set by its NRPN on the configuration port, as its parameter is, so
 * nothing but notes goes to the music port, where every channel is content. Pure.
 */
import type { Binding, Panel, PanelNode } from '@yggi/webmidi/panels';
import type { ControlPart, DeviceFace, DeviceVoice, MoreControl, RemoteControl } from '../sdk';
import type { Manifest, ManifestControl } from './manifest';
import { manifestFace } from './layout';
import { chromaParts } from './parameters';
import { channelsOf } from '../sdk';
import { toWire, WIRE_MAX } from './parameters';
import { programControlsOf } from './inputs';
import { MICROCELL_DOC } from './protocol';
import { readValues, valuesMessages } from './values';

/** Where its notes are documented, with the firmware's commit they were read at. */
export interface MicrocellNotes {
  /** Why its melody is on channel 1 and its drums on 10, and what it does with the rest. */
  readonly channels: string;
  /** What a channel set on it is: any (ChromaField, every channel content), or its manifest's control. */
  readonly settable: string;
  /** Where its drums' keys are read. */
  readonly drums: string;
  /** What its melody does, in a line: lit, or sounded. */
  readonly melody: string;
  /** What its drums do, in a line. */
  readonly beat: string;
}

/** The drums it plays, by the General MIDI keys its kits fold onto eight (yggi/microcell `chip/kits.h`'s `kitSlotFor`). */
export const MICROCELL_DRUMS: readonly { readonly key: number; readonly label: string }[] = [
  { key: 36, label: 'Kick' },
  { key: 38, label: 'Snare' },
  { key: 39, label: 'Clap' },
  { key: 42, label: 'Hat' },
  { key: 46, label: 'Open hat' },
  { key: 45, label: 'Low tom' },
  { key: 48, label: 'High tom' },
  { key: 49, label: 'Crash' },
];

/** The parts it plays its notes on (decision 164), on its music port. */
export const MELODY_PART = 'melody';
export const DRUMS_PART = 'drums';
export const MUSIC_PORT = 'music';

const isRhythm = (engine: string) => engine.endsWith('_rhythm');

/** Its parts: the device and each engine on the configuration port, any channel there; its melody and drums on its music port. */
export function microcellParts(m: Manifest, notes: MicrocellNotes): readonly ControlPart[] {
  const seen = `${MICROCELL_DOC}: on the configuration port every channel is control; this app's choice of channels`;
  return [
    { id: 'device', label: m.label, channel: 1, channels: [1, 16], seen },
    ...m.engines.map((e, i): ControlPart => ({ id: e.id, label: e.label, channel: i + 2, channels: [1, 16], seen })),
    { id: MELODY_PART, label: 'Melody', channel: 1, channels: [1, 16], seen: `${notes.channels}; ${notes.settable}`, port: MUSIC_PORT },
    { id: DRUMS_PART, label: 'Drums', channel: 10, channels: [1, 16], seen: `${notes.channels}; ${notes.settable}`, port: MUSIC_PORT },
  ];
}

/** A control's binding: its NRPN over 14 bits, on the channel of the part it belongs to. */
const binding = (c: ManifestControl, channel: number, axis?: 'x' | 'y'): Binding => ({
  kind: 'nrpn',
  number: c.nrpn!,
  range: [0, WIRE_MAX],
  channel,
  ...(axis ? { axis } : {}),
});

const idOf = (c: ManifestControl) => c.id.replace(/[^A-Za-z0-9]+/g, '_').slice(-32);
const valueOf = (c: ManifestControl) => toWire(c, c.def) / WIRE_MAX;
const settable = (c: ManifestControl) => c.nrpn !== undefined && !c.reboot && !c.hidden && c.type !== 'trigger';

/** A control as a panel's: a switch for a flag, else a knob. */
const controlOf = (c: ManifestControl, channel: number): PanelNode => ({
  type: c.type === 'bool' ? 'switch' : 'knob',
  id: idOf(c),
  label: c.label,
  value: valueOf(c),
  bind: [binding(c, channel)],
});

/** An engine's performance controls (those with a CC on a content channel): a morph's X and Y as one pad, the rest knobs. */
export function performanceOf(m: Manifest, engine: string): readonly ManifestControl[] {
  return m.controls.filter((c) => c.scope === engine && c.cc !== undefined && settable(c));
}

function knobsPanel(m: Manifest, engine: string, channel: number): Panel {
  const perf = performanceOf(m, engine);
  const x = perf.find((c) => /\bX$/.test(c.label));
  const y = x && perf.find((c) => c !== x && c.label === x.label.replace(/X$/, 'Y'));
  const pad: PanelNode[] =
    x && y ? [{ type: 'xy', id: idOf(x), label: x.label.replace(/\s*X$/, ''), value: valueOf(x), bind: [binding(x, channel, 'x'), binding(y, channel, 'y')], size: 2 }] : [];
  const rest = perf.filter((c) => !pad.length || (c !== x && c !== y));
  return {
    id: `${m.device}-${engine}-knobs`,
    name: `${m.engines.find((e) => e.id === engine)?.label ?? engine} knobs`,
    channel,
    children: [...pad, ...rest.map((c) => controlOf(c, channel))],
  };
}

function playPanel(m: Manifest, engine: string, ch: Readonly<Record<string, number>>): Panel {
  if (isRhythm(engine))
    return {
      id: `${m.device}-${engine}-pads`,
      name: 'Drums',
      channel: ch[DRUMS_PART]!,
      children: [{ type: 'pads', id: 'pads', label: 'Drums', notes: MICROCELL_DRUMS.map((d) => d.key), labels: MICROCELL_DRUMS.map((d) => d.label), columns: 8 }],
    };
  return { id: `${m.device}-${engine}-keys`, name: 'Melody', channel: ch[MELODY_PART]!, children: [{ type: 'keyboard', id: 'keys', label: 'Melody', low: 48, high: 72 }] };
}

/** The device's or an engine's other controls, a tab for each group, on its part's channel. */
function groupsPanel(m: Manifest, scope: string, channel: number, leave: readonly ManifestControl[] = [], only = (_: ManifestControl) => true): Panel | undefined {
  const mine = m.controls.filter((c) => c.scope === scope && settable(c) && !leave.includes(c) && only(c));
  const groups = [...new Set(mine.map((c) => c.group))];
  if (!groups.length) return undefined;
  return {
    id: `${m.device}-${scope}`,
    name: scope === 'device' ? m.label : (m.engines.find((e) => e.id === scope)?.label ?? scope),
    channel,
    children: [
      {
        group: 'groups',
        tabs: true,
        children: groups.map((g) => {
          const these = mine.filter((c) => c.group === g);
          return { group: g.replace(/[^A-Za-z0-9]+/g, '_'), label: g, columns: Math.min(8, these.length), children: these.map((c) => controlOf(c, channel)) };
        }),
      },
    ],
  };
}

/**
 * An engine's program as the program editor shows it (cell-universe#301): its preset controls, those a factory preset
 * or a snapshot sets, a tab for each of their groups, by NRPN on the engine's channel of the configuration port.
 */
export const programPanel = (m: Manifest, engine: string, channel: number): Panel | undefined => groupsPanel(m, engine, channel, [], (c) => !!c.preset);

/** An engine's preset controls, as the program editor sets and keeps them. */
export const programControls = (m: Manifest, engine: string): readonly ManifestControl[] => m.controls.filter((c) => c.scope === engine && !!c.preset && settable(c));

/** A microcell model's remote control from its manifest. */
export function microcellControl(m: Manifest, notes: MicrocellNotes): RemoteControl {
  const parts = microcellParts(m, notes);
  const control: RemoteControl = {
    parts,
    voices(given): DeviceVoice[] {
      const ch = channelsOf({ parts }, given);
      const taken = [ch[MELODY_PART]!, ch[DRUMS_PART]!];
      return [
        { id: MELODY_PART, label: 'Melody', part: MELODY_PART, channel: ch[MELODY_PART]!, role: 'pitched', about: notes.melody, seen: notes.channels },
        {
          id: DRUMS_PART,
          label: 'Drums',
          part: DRUMS_PART,
          channel: ch[DRUMS_PART]!,
          role: 'drums',
          about: notes.beat,
          seen: notes.drums,
          drum: (key) => key,
          pads: MICROCELL_DRUMS,
        },
        // every other channel with an instrument it may be given (decision 219): its melody's notes, on that channel
        ...[...programControlsOf(m).keys()]
          .filter((n) => !taken.includes(n))
          .sort((a, b) => a - b)
          .map((n): DeviceVoice => ({
            id: `ch${n}`,
            label: `Channel ${n}`,
            part: MELODY_PART,
            channel: n,
            role: 'pitched',
            about: 'the instrument that channel is given, or channel 1’s',
            seen: notes.channels,
          })),
      ];
    },
    face(given): DeviceFace {
      const ch = channelsOf({ parts }, given);
      const engines = m.engines;
      return {
        choices: engines.map((e) => ({
          id: e.id,
          label: e.label,
          title: `${e.label}: its knobs on channel ${ch[e.id]} of its configuration port, its notes on channel ${ch[isRhythm(e.id) ? DRUMS_PART : MELODY_PART]}`,
        })),
        chosen: engines[0]!.id,
        columns: ['auto', 1],
        areas: ['engines screen', 'engines knobs', 'play play'],
        cells: {
          engines: { kind: 'keys', keys: engines.map((e) => ({ choice: e.id })), columns: 1, tall: true },
          screen: { kind: 'screen' },
          knobs: { kind: 'part', part: '{choice}-knobs' },
          play: { kind: 'part', part: '{choice}-play' },
        },
        parts: Object.fromEntries(engines.flatMap((e) => [[`${e.id}-knobs`, knobsPanel(m, e.id, ch[e.id]!)] as const, [`${e.id}-play`, playPanel(m, e.id, ch)] as const])),
        look: { face: '#17181c', key: '#22242a', ink: '#e8e9ee', line: '#3a3d44', accent: '#5ad1ff' },
      };
    },
    panel(given): Panel {
      const ch = channelsOf({ parts }, given);
      return {
        id: `${m.device}-control`,
        name: m.label,
        children: [
          {
            group: 'engines',
            tabs: true,
            children: m.engines.map((e) => {
              const knobs = knobsPanel(m, e.id, ch[e.id]!);
              const play = playPanel(m, e.id, ch);
              return {
                group: e.id,
                label: e.label,
                children: [
                  { group: 'knobs', channel: ch[e.id]!, children: knobs.children },
                  { group: 'play', channel: play.channel!, children: play.children },
                ],
              };
            }),
          },
        ],
      };
    },
    more(given): readonly MoreControl[] {
      const ch = channelsOf({ parts }, given);
      return ['device', ...m.engines.map((e) => e.id)].flatMap((scope) => {
        const panel = groupsPanel(m, scope, ch[scope]!, scope === 'device' ? [] : performanceOf(m, scope));
        if (!panel) return [];
        return [
          {
            id: `${m.device}-${scope}`,
            label: `${panel.name} · every control`,
            note: `Its ${scope === 'device' ? 'own' : 'engine’s'} controls by group, set by NRPN on its configuration port.`,
            panel,
          },
        ];
      });
    },
    // what it holds read (SysEx 12), as the messages that would set its controls (decision 021): nothing goes back
    async recall(link, given) {
      const values = await readValues(link);
      if (!values) return { messages: [], problems: ['no values in half a second (SysEx 12): its firmware may be older'] };
      return { messages: valuesMessages(m, values, channelsOf({ parts }, given)), problems: [] };
    },
    leftOut: [
      { what: 'Its controls’ performance CCs on the music port', why: 'each control is set by its NRPN on the configuration port instead, the same control, so its state follows' },
      { what: 'Controls applied after a restart, and hidden ones', why: 'set in its web UI; a change here would not show until it restarts' },
    ],
    sources: [MICROCELL_DOC, notes.channels, notes.drums],
  };
  return control;
}

/**
 * A remote control for a microcell model that draws its own face (decision 171): the face its manifest carries
 * (`layout.ts`), on its configuration port; every control below it, a tab for each group; nothing on a music port.
 * Undefined when its manifest carries no face that stands.
 */
export function layoutControl(m: Manifest): RemoteControl | undefined {
  const first = manifestFace(m);
  if (!first.face) return undefined;
  const parts = chromaParts(m);
  const faceOn = (given: Readonly<Record<string, unknown>>) => manifestFace(m, channelsOf({ parts }, given).device!).face!;
  return {
    parts,
    face: faceOn,
    panel(given): Panel {
      const face = faceOn(given);
      return {
        id: `${m.device}-control`,
        name: m.label,
        children: [
          {
            group: 'parts',
            tabs: true,
            children: Object.entries(face.parts).map(([id, p]) => ({ group: id.replace(/[^A-Za-z0-9]+/g, '_'), label: p.name, children: p.children })),
          },
        ],
        channel: channelsOf({ parts }, given).device!,
      };
    },
    more(given): readonly MoreControl[] {
      const panel = groupsPanel(m, 'device', channelsOf({ parts }, given).device!);
      return panel ? [{ id: `${m.device}-device`, label: `${panel.name} · every control`, note: 'Its controls by group, set by NRPN on its configuration port.', panel }] : [];
    },
    async recall(link, given) {
      const values = await readValues(link);
      if (!values) return { messages: [], problems: ['no values in half a second (SysEx 12): its firmware may be older'] };
      return { messages: valuesMessages(m, values, channelsOf({ parts }, given)), problems: [] };
    },
    leftOut: [
      ...first.notes.map((n) => ({ what: n, why: 'its own screen draws it from its sequencer, which no control holds' })),
      { what: 'Controls applied after a restart, and hidden ones', why: 'not on its face; set on the unit' },
    ],
    sources: [MICROCELL_DOC],
  };
}
