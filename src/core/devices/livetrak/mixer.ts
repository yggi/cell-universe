/**
 * The LiveTraks' mixer as it stands, followed (decisions 055 and 227): the L6's is the foundation, the L6max's the same
 * with more channels, a SUB MIX send, a sixth effect and a fourth scene, so a model is its CC map and everything else is
 * made from it (`mixerOf`). Its state can't be read: Zoom documents no request it answers, and the editor's own dump
 * (`dump.ts`) holds its settings, not its faders, so each control is known from when it is first heard moving. The mixer
 * sends "Control change output when operating the mixer" and a program change when a scene is switched [read: Zoom's MIDI
 * chart in its operation manual, and "MIDI capabilities of the LiveTrak L6", zoomcorp.com, 2026-12-06]. The default CC
 * numbers are midi.guide's (`Zoom/LiveTrak L6.csv` and `L6max.csv`, pencilresearch/midi, CC BY-SA 4.0, read 2026-12-06),
 * each the same as the CC map in the dump Zoom's L6 Editor was recorded reading from that model
 * (philmillman/zoom-l6-companion `editor-captures.json`, `01-connect` and `maxA-connect`, @ d97fb14); the person may map
 * them otherwise in L6 Editor. What is sent to it, a control set, a preset or a scene, is built here (decision 056).
 */
import type { ControlPart, MixerSpec, NamedControl, YamlValue } from '../sdk';
import { L6, L6MAX, liveTrakChannels, type LiveTrak } from './jacks';

/** What a control of a channel's strip sets. */
export type StripParam = 'level' | 'pan' | 'mute' | 'eq-hi' | 'eq-mid-freq' | 'eq-mid' | 'eq-lo' | 'aux-1' | 'aux-2' | 'efx' | 'sub-mix';

export interface MixerControl {
  readonly id: string;
  readonly name: string;
  /** The channel strip it belongs to, from 1; none for the mixer's own. */
  readonly strip?: number;
  readonly param: StripParam | 'mono' | 'usb-1-2' | 'usb-3-4' | 'efx-type' | 'compressor';
  readonly cc: number;
  /** A switch: off below 64, on from it (inferred: midi.guide gives every row 0–127). */
  readonly toggle?: boolean;
}

/** An effect by the lowest value of EFX TYPE that chooses it. */
export interface MixerEffect {
  readonly from: number;
  readonly name: string;
}

/** A scene by its Program Change; `stated`, whether Zoom's chart says so, else where it was seen. */
export interface MixerScene {
  readonly label: string;
  readonly program: number;
  readonly stated: boolean;
  readonly seen?: string;
}

const STRIP: readonly { readonly param: StripParam; readonly name: string; readonly toggle?: boolean }[] = [
  { param: 'eq-hi', name: 'EQ HI LEVEL' },
  { param: 'eq-mid-freq', name: 'EQ MID FREQ' },
  { param: 'eq-mid', name: 'EQ MID LEVEL' },
  { param: 'eq-lo', name: 'EQ LO LEVEL' },
  { param: 'sub-mix', name: 'SUB MIX SEND' },
  { param: 'aux-1', name: 'AUX1 SEND' },
  { param: 'aux-2', name: 'AUX2 SEND' },
  { param: 'efx', name: 'EFX SEND' },
  { param: 'pan', name: 'PAN' },
  { param: 'level', name: 'LEVEL' },
  { param: 'mute', name: 'MUTE', toggle: true },
];
const MUTES = [93, 94, 95, 102, 103, 104, 105, 106];

/** What differs between the models' maps: the first CC of each run of channels, the effects EFX TYPE chooses, the scenes, and whose map it is. */
interface MixerMap {
  readonly from: Readonly<Partial<Record<Exclude<StripParam, 'mute'>, number>>>;
  readonly effects: readonly MixerEffect[];
  readonly scenes: readonly MixerScene[];
  /** The engine its presets' pages name. */
  readonly engine: string;
  /** The capture its map was seen in. */
  readonly capture: string;
}

/** The mixer as a part on one MIDI channel, set in L6 Editor: 1 until said otherwise (decision 055). */
export const LIVETRAK_MIXER: ControlPart = {
  id: 'mixer',
  label: 'Mixer',
  channel: 1,
  channels: [1, 16],
  seen: 'the MIDI channel ZOOM L6 Editor sets; its default not stated, 1 assumed (decision 055)',
};

/** What is known of the mixer: each control's value since it was heard, and the scene last switched to (0 is A). */
export interface MixerState {
  readonly values: Readonly<Record<string, number>>;
  readonly scene?: number;
}
export const UNHEARD: MixerState = { values: {} };

/** The parts a preset may hold, chosen when it is saved: a channel's strip, or the mixer's own (effect, compressor). */
export type MixerPart = `ch-${number}` | 'mixer';
export const partOf = (c: MixerControl): MixerPart => (c.strip ? `ch-${c.strip}` : 'mixer');

/** A control change that sets a control, on the mixer's channel. */
export const setMessage = (c: MixerControl, value: number, channel: number): number[] => [0xb0 | (channel - 1), c.cc, Math.max(0, Math.min(127, Math.round(value)))];
/** The program change that recalls a scene. */
export const recallMessage = (program: number, channel: number): number[] => [0xc0 | (channel - 1), program];

/** A model's mixer: its controls by their default CCs, and what is made of them. */
export type LiveTrakMixer = ReturnType<typeof mixerOf>;

function mixerOf(m: LiveTrak, map: MixerMap) {
  const strips = liveTrakChannels(m);
  // (its first two stereo inputs have MONO x2, its last two the USB buttons)
  const [usb12, usb34] = m.usbFeeds;
  const button = (param: MixerControl['param'], name: string, strip: number, cc: number): MixerControl => ({
    id: param === 'mono' ? `mono-${strip}` : param,
    name: param === 'mono' ? `${name} CH ${strip}` : name,
    strip,
    param,
    cc,
    toggle: true,
  });
  /** Its controls by their default CC numbers, in the order L6 Editor's dump lists them. */
  const controls: readonly MixerControl[] = [
    ...STRIP.flatMap((p) => {
      const from = p.param === 'mute' ? MUTES[0] : map.from[p.param];
      if (from === undefined) return [];
      return strips.map((n, i) => ({
        id: `${p.param}-${n}`,
        name: `${p.name} CH ${n}`,
        strip: n,
        param: p.param,
        cc: p.param === 'mute' ? MUTES[i]! : from + i,
        ...(p.toggle ? { toggle: true } : {}),
      }));
    }),
    button('mono', 'MONO x2', m.mono + 1, 109),
    button('mono', 'MONO x2', m.mono + 2, 110),
    button('usb-1-2', 'USB 1/2', usb12, 113),
    button('usb-3-4', 'USB 3/4', usb34, 114),
    { id: 'efx-type', name: 'EFX TYPE', param: 'efx-type', cc: 117 },
    { id: 'compressor', name: 'COMPRESSOR', param: 'compressor', cc: 119, toggle: true },
  ];
  const byCc = new Map(controls.map((c) => [c.cc, c]));
  const byId = new Map(controls.map((c) => [c.id, c]));
  const scenes = map.scenes.map((s) => s.label);

  /** The messages that set the values given, in the map's order; ids it doesn't know are passed by. */
  const setMessages = (values: Readonly<Record<string, number>>, channel: number): number[][] =>
    controls.filter((c) => values[c.id] !== undefined).map((c) => setMessage(c, values[c.id]!, channel));

  const sends = [
    { id: 'aux-1', label: 'AUX 1', jack: 'aux-1' },
    { id: 'aux-2', label: 'AUX 2', jack: 'aux-2' },
    ...(m.subOut ? [{ id: 'sub-mix', label: 'SUB MIX', jack: 'sub-out' }] : []),
  ];
  const seen = `midi.guide's default CC map, the same as L6 Editor's recorded dump of an ${m.model} (\`${map.capture}\`, decisions 055 and 227)`;
  /**
   * The mixer as a probe sees it (decision 099): its strips, each heard on the USB track of its input jack
   * (`liveTrakTracks`), its level, mute and sends by the default CC map; its scenes recalled by program change. Its
   * master, its sends' masters, its monitor and its GAIN are reached on the unit alone. The values' curve in dB is
   * undocumented: `hear` (100) is taken as about unity (a fader's mark) and `probe` (64) as well under it, decision
   * 098's −20 dB at most until a send's level is measured on the unit (cell-universe#60); its EQ centred at 64, as its
   * pans are [read: the map, as above; EQ centred at 64 inferred].
   */
  const spec: MixerSpec = {
    part: LIVETRAK_MIXER.id,
    strips: strips.map((n) => ({
      n,
      label: `CH ${n}`,
      jack: `input-${n}`,
      level: `level-${n}`,
      mute: `mute-${n}`,
      sends: Object.fromEntries(sends.map((s) => [s.id, `${s.id}-${n}`])),
    })),
    sends,
    off: 0,
    hear: 100,
    probe: 64,
    neutral: Object.fromEntries(
      controls.flatMap((c) =>
        c.param === 'eq-hi' || c.param === 'eq-mid' || c.param === 'eq-lo' || c.param === 'pan' ? [[c.id, 64]] : c.param === 'mute' || c.param === 'efx' ? [[c.id, 0]] : [],
      ),
    ),
    messages: setMessages,
    recall: recallMessage,
    scenes,
    seen: `${seen}; its channels on USB by its manual (decision 088)`,
  };

  return {
    model: m,
    controls,
    effects: map.effects,
    scenes: map.scenes,
    engine: map.engine,
    spec,
    seen,
    strips,
    control: (id: string): MixerControl | undefined => byId.get(id),
    /** The effect a value of EFX TYPE chooses. */
    effectOf: (value: number): string => [...map.effects].reverse().find((e) => value >= e.from)?.name ?? '',
    /** The controls as the MIDI log names them (decision 027), on the channel set in L6 Editor. */
    named: (channel: number): NamedControl[] => [
      ...controls.map((c): NamedControl => ({ name: c.name, part: c.strip ? `CH ${c.strip}` : 'Mixer', channel, kind: 'cc', number: c.cc, source: 'driver' })),
      // a scene switched on it, or recalled here: its program change, A from 0
      { name: 'SCENE', part: 'Mixer', channel, kind: 'program', source: 'driver', values: scenes },
    ],
    /**
     * The state after a message from the mixer's control port: a control change of one of its controls sets it; a program
     * change, a scene switched, sets every control anew, so nothing is known again until heard; anything else leaves it.
     */
    follow(state: MixerState, data: ArrayLike<number>, channel: number): MixerState {
      const status = data[0] ?? 0;
      if ((status & 0x0f) !== channel - 1) return state;
      if ((status & 0xf0) === 0xb0 && data.length >= 3) {
        const c = byCc.get(data[1]!);
        return c ? { ...state, values: { ...state.values, [c.id]: data[2]! } } : state;
      }
      if ((status & 0xf0) === 0xc0 && data.length >= 2) return { values: {}, scene: data[1]! };
      return state;
    },
    setMessages,
    /** What sending the values would do to what is known: the controls heard before (their values, the way back) and those never heard (no way back). */
    overwrites(state: MixerState, values: Readonly<Record<string, number>>): { readonly back: Readonly<Record<string, number>>; readonly unheard: readonly string[] } {
      const back: Record<string, number> = {};
      const unheard: string[] = [];
      for (const id of Object.keys(values)) {
        if (!byId.has(id)) continue;
        if (state.values[id] === undefined) unheard.push(id);
        else back[id] = state.values[id]!;
      }
      return { back, unheard };
    },
    /** The state once the values were sent: each now known as sent. */
    sent: (state: MixerState, values: Readonly<Record<string, number>>): MixerState => ({
      ...state,
      values: { ...state.values, ...Object.fromEntries(Object.entries(values).filter(([id]) => byId.has(id))) },
    }),
    /** A preset's values of those its page gives (`givenBy`): each a control of the map, an integer 0–127; anything else passed by. */
    presetValues(given: Readonly<Record<string, unknown>>): Record<string, number> {
      const out: Record<string, number> = {};
      for (const [id, v] of Object.entries(given)) if (byId.has(id) && typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 127) out[id] = v;
      return out;
    },
    /** The values of the parts chosen, of those heard: what a preset saved now holds. */
    presetOf: (state: MixerState, parts: readonly MixerPart[]): Record<string, number> =>
      Object.fromEntries(controls.filter((c) => parts.includes(partOf(c)) && state.values[c.id] !== undefined).map((c) => [c.id, state.values[c.id]!])),
    /** A preset's page in a library before version 16: a processor of audio, the mixer, its values by control id (decision 056). */
    presetFrontmatter: (title: string, added: string, values: Readonly<Record<string, number>>, device?: string): { [key: string]: YamlValue } => ({
      kind: 'processor',
      title,
      tags: ['mixer-preset'],
      added,
      engine: map.engine,
      stream: 'audio',
      ...(device ? { source: `[[${device}]]` } : {}),
      parameters: Object.fromEntries(controls.filter((c) => values[c.id] !== undefined).map((c) => [c.id, values[c.id]!])),
    }),
  };
}

const ABC: readonly MixerScene[] = ['A', 'B', 'C'].map((label, program) => ({ label, program, stated: true }));

/** The L6's mixer, the foundation: six strips, two AUX sends, five effects, three scenes. */
export const L6_MIX = mixerOf(L6, {
  from: { 'eq-hi': 1, 'eq-mid-freq': 11, 'eq-mid': 21, 'eq-lo': 33, 'aux-1': 43, 'aux-2': 53, efx: 63, pan: 73, level: 83 },
  // each type's lowest value, as a third party sends them (philmillman/zoom-l6-companion `midiConfig.ts` @ d97fb14: 1, 26,
  // 51, 80, 105), the first from 0; not run
  effects: [
    { from: 0, name: 'Hall' },
    { from: 26, name: 'Room' },
    { from: 51, name: 'Spring' },
    { from: 80, name: 'Delay' },
    { from: 105, name: 'Echo' },
  ],
  scenes: ABC,
  engine: 'livetrak-l6',
  capture: '01-connect',
});

/**
 * The L6max's over it: eight strips, the SUB MIX send, AI Noise Reduction and scene D. Its AUX, EFX and LEVEL CCs are
 * not the L6's. EFX TYPE's values by midi.guide's usage. Scene D is the next program, 3, as a third party sends it, not
 * stated by Zoom, and seen recalling D on the owner's unit (2026-12-07, cell-universe#109).
 */
export const L6MAX_MIX = mixerOf(L6MAX, {
  from: { 'eq-hi': 1, 'eq-mid-freq': 11, 'eq-mid': 21, 'eq-lo': 33, 'sub-mix': 41, 'aux-1': 49, 'aux-2': 57, efx: 65, pan: 73, level: 81 },
  effects: [
    { from: 0, name: 'AI Noise Reduction' },
    { from: 21, name: 'Hall' },
    { from: 43, name: 'Room' },
    { from: 64, name: 'Spring' },
    { from: 85, name: 'Delay' },
    { from: 107, name: 'Echo' },
  ],
  scenes: [...ABC, { label: 'D', program: 3, stated: false, seen: 'seen recalling D on the owner’s unit, 2026-12-07' }],
  engine: 'livetrak-l6max',
  capture: 'maxA-connect',
});

/** The mixer of a driver by its id, or of the engine a preset's page names; none where it is no LiveTrak's. */
export const mixerNamed = (id: string | undefined): LiveTrakMixer | undefined => [L6_MIX, L6MAX_MIX].find((x) => x.engine === id || `zoom-${x.engine}` === id);

/** A model's mixer. */
export const liveTrakMixer = (m: LiveTrak): LiveTrakMixer => (m.model === 'L6max' ? L6MAX_MIX : L6_MIX);
