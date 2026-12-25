/**
 * A device's inside as a stage (decision 196): what comes into it, its parts and what each plays, their strips, the
 * effects they share, what the whole mix passes and the jacks it leaves by, declared by its driver as data and drawn as
 * a play's stage is. Its ends are its jacks' streams, by the same keys a setup's wires name, so its setup and its stage
 * meet there: a part played outside the device (a MIDI track heard back on an input) names the two jacks, and the setup
 * says what stands between them. What a control holds is named by its parameter's id, known as the device's state knows
 * it. Its mix and what passes through it are read from it, never declared beside it (`stageReadings`,
 * decision 198). Nothing here is sent to a device. Pure.
 */
import { channelsFor, controlsOn, midiPartsOf, type Driver } from './driver';
import type { ControlRef, DeviceMix, EffectPassage } from './flows';
import { streamKey, type Through } from './jacks';
import { nrpnNumber } from '../midi/controls';

/** Where notes come from: a jack's streams, or something of its own (its sequencer, its pins), which has none. */
export interface StageSource {
  readonly id: string;
  readonly label: string;
  readonly sub?: string;
  readonly streams?: readonly string[];
  /** One of its own that plays by channel, as what comes into a jack does (a pin given a channel). */
  readonly channels?: true;
}

/** What a part plays, chosen by a parameter: named by the parameter's own choices, or by `names` where its value counts through them. */
export interface StageProgram {
  readonly parameter: string;
  /** What each program is called, from the first; `last` is the program its highest value is. */
  readonly names?: readonly string[];
  readonly last?: number;
  /** The program that means no instrument of its own: the part isn't there while it is chosen. */
  readonly none?: number;
  /** The part whose instrument it plays then, by id: the part is that one by another channel. */
  readonly as?: string;
}

/** A part's instrument: one of its own, or whatever the setup has between a jack out and a jack back in; or none, its sound what comes into a jack (a mixer's channel, a pedal's input). */
export type StageVoice =
  | {
      readonly kind: 'own';
      readonly label: string;
      readonly sub?: string;
      readonly program?: StageProgram;
      /** What its face says where no parameter sets it. */ readonly says?: string;
    }
  | {
      readonly kind: 'outside';
      readonly out: string;
      readonly back: string;
      /** Its channel on the jack back, from 1. */ readonly channel: number;
      /** Where it was read that what comes back reaches its outputs. */ readonly seen: string;
    }
  /**
   * What comes into a jack, by its stream's key. `seen`: where it was read that it reaches its outputs; `by`: the shared
   * effect it does by, where no more than that is documented; `instead`: another stream in its place while a switch is on.
   */
  | {
      readonly kind: 'input';
      readonly stream: string;
      readonly seen: string;
      readonly by?: string;
      readonly instead?: {
        readonly parameter: string;
        readonly stream: string;
        /** The first of the pair of its channels taken, from 1. */ readonly channel: number;
        readonly label: string;
      };
      /** What it is set by before its strip (its EQ), each by a word. */
      readonly controls?: readonly { readonly parameter: string; readonly label: string }[];
    };

/** A strip of its mixer: the parameters that set its level, its pan and how much of it each shared effect gets. */
export interface StageStrip {
  readonly label: string;
  readonly level?: string;
  readonly pan?: string;
  /** A switch: on, it is silent. */
  readonly mute?: string;
  /** By the effect's id; none given where no parameter sets them, though it sends to all of them. */
  readonly sends?: Readonly<Record<string, string>>;
  /** Its level where no parameter tells it, in a word or two (`by CC 7`). */
  readonly said?: string;
}

/** What a part's notes pass before its instrument: the choice of it, a parameter whose choices are the processors it may be. */
export interface StageProcessor {
  readonly parameter: string;
  /** The value that means none: the notes go straight to the instrument. */
  readonly none: number;
  /** What sets how it is handed the keys held, each by a word for its face. */
  readonly controls?: readonly { readonly parameter: string; readonly label: string }[];
}

export interface StagePart {
  readonly id: string;
  readonly label: string;
  /** A word on it where the split lists it, in place of its channel. */
  readonly note?: string;
  /** The sources that reach it, by id. */
  readonly from: readonly string[];
  /** Its channel: one of its driver's MIDI parts, set by the person, or always the same; none for a part no notes play. */
  readonly channel?: { readonly part: string } | number;
  readonly plays: StageVoice;
  /** Its processor of events, where the device has a place for one. */
  readonly processor?: StageProcessor;
  readonly strips: readonly StageStrip[];
}

/** Something the sound passes: an effect the parts send to, or a stage of the whole mix, with the parameters that set it. */
export interface StageEffect {
  readonly id: string;
  readonly label: string;
  readonly sub?: string;
  readonly parameters?: readonly string[];
  /** The one of them that chooses what it is (a delay's type): said on its node, where it is known. */
  readonly type?: string;
  /** What its face says where no parameter sets it. */
  readonly says?: string;
}

/** What its strips send to: an effect, or a bus with an output of its own. Neither `to` nor `returns`: where it comes out isn't documented. */
export interface StageSend extends StageEffect {
  /** The jacks it leaves by, by stream key, never coming back into the mix (an AUX send). */
  readonly to?: readonly string[];
  /** The outputs it comes back into the mix of. */
  readonly returns?: readonly string[];
  /** Where that was read. */
  readonly seen?: string;
}

/** A clock of the device's own its parts play by: the parameters that run it. */
export interface StageClock {
  /** A switch: on, it runs. */
  readonly play: string;
  /** What lets go everything held, pressed as it is stopped. */
  readonly silence?: string;
  /** Where it comes from: its first choice the device's own, any other one it follows. */
  readonly source?: string;
  /** What else it is set by, each by a word. */
  readonly controls: readonly { readonly parameter: string; readonly label: string }[];
}

/** What tells its parts' notes apart where it isn't their channel. */
export interface StageSplit {
  readonly title: string;
  /** By what, in a word or two (`by note`). */
  readonly by: string;
  /** What its face says. */
  readonly says: string;
}

/** Where its parts meet, where that is no mixer. */
export interface StageJoin {
  readonly title: string;
  /** What its face says. */
  readonly says: string;
}

export interface DeviceStage {
  /** Whose its parts, its mix and its main chain are where they are none of its own: this computer's, a setup's (decision 184). It then names none. */
  readonly filled?: 'setup';
  readonly clock?: StageClock;
  readonly sources: readonly StageSource[];
  readonly parts: readonly StagePart[];
  /** Its channels, where it doesn't say. */
  readonly split?: StageSplit;
  /** A mixer, where it doesn't say. */
  readonly join?: StageJoin;
  /** The effects and buses its strips send to, each shared by all of them. */
  readonly sends?: readonly StageSend[];
  /** What the whole mix passes, in turn; where its one part has no strip there is no mixer, and it passes these alone. */
  readonly main: readonly StageEffect[];
  /** Where it is heard, by stream key. */
  readonly to: readonly string[];
  /** Where all this was read. */
  readonly seen: string;
  /** Where its mixer was read, where that is a place of its own. */
  readonly mixer?: string;
}

/** What is wrong with a driver's stage, in words: a stream, a source, an effect, a part or a parameter it names that the driver hasn't. Empty when it stands. */
export function stageProblems(d: Driver): string[] {
  const s = d.stage;
  if (!s) return [];
  const problems: string[] = [];
  const streams = new Set((d.jacks ?? []).flatMap((j) => j.modes.flatMap((m) => m.streams.map((x) => streamKey(j.id, x)))));
  const parameters = new Set((d.parameters ?? []).map((p) => p.id));
  const parts = new Set((d.remoteControl?.parts ?? d.parts ?? []).map((p) => p.id));
  const own = s.sources.length + s.parts.length + (s.sends ?? []).length + s.main.length > 0;
  if (s.filled ? own : !own) problems.push(s.filled ? `its stage is filled by a ${s.filled} and names some of its own` : 'its stage has nothing in it');
  const need = (has: ReadonlySet<string>, id: string | undefined, what: string) => id !== undefined && !has.has(id) && problems.push(`${what} ${id} is not its own`);
  const sources = new Set(s.sources.map((x) => x.id));
  const effects = new Set((s.sends ?? []).map((x) => x.id));
  for (const x of s.sources) for (const k of x.streams ?? []) need(streams, k, 'stream');
  for (const k of s.to) need(streams, k, 'stream');
  for (const e of s.sends ?? []) for (const k of [...(e.to ?? []), ...(e.returns ?? [])]) need(streams, k, 'stream');
  for (const e of [...(s.sends ?? []), ...s.main]) for (const p of [...(e.parameters ?? []), e.type]) need(parameters, p, 'parameter');
  if (s.clock) for (const id of [s.clock.play, s.clock.silence, s.clock.source, ...s.clock.controls.map((c) => c.parameter)]) need(parameters, id, 'parameter');
  for (const p of s.parts) {
    for (const f of p.from) need(sources, f, 'source');
    if (p.channel === undefined ? p.plays.kind !== 'input' : p.plays.kind === 'input')
      problems.push(`part ${p.id} ${p.channel === undefined ? 'has no channel' : 'is an input on a channel'}`);
    if (typeof p.channel === 'object') need(parts, p.channel.part, 'part');
    if (p.plays.kind === 'input') {
      need(streams, p.plays.stream, 'stream');
      need(effects, p.plays.by, 'effect');
      need(streams, p.plays.instead?.stream, 'stream');
      for (const id of [p.plays.instead?.parameter, ...(p.plays.controls ?? []).map((c) => c.parameter)]) need(parameters, id, 'parameter');
    } else if (p.plays.kind === 'outside') for (const k of [p.plays.out, p.plays.back]) need(streams, k, 'stream');
    else need(parameters, p.plays.program?.parameter, 'parameter');
    need(parameters, p.processor?.parameter, 'parameter');
    for (const c of p.processor?.controls ?? []) need(parameters, c.parameter, 'parameter');
    for (const t of p.strips) {
      for (const id of [t.level, t.pan, t.mute, ...Object.values(t.sends ?? {})]) need(parameters, id, 'parameter');
      for (const id of Object.keys(t.sends ?? {})) need(effects, id, 'effect');
    }
  }
  if (new Set(s.parts.map((p) => p.id)).size !== s.parts.length) problems.push('two parts share an id');
  return problems;
}

/** The control a parameter is, as its driver names it: the one of its part's channel and its number; none where the driver names none. */
function controlOfParameter(d: Driver, id: string | undefined): ControlRef | undefined {
  const address = d.parameters?.find((p) => p.id === id)?.address;
  if (address?.kind !== 'cc' && address?.kind !== 'nrpn') return undefined;
  const channels = channelsFor(d);
  const number = address.kind === 'cc' ? address.number : nrpnNumber(address.msb, address.lsb);
  const c = controlsOn(d, channels).find((x) => x.kind === address.kind && x.number === number && x.channel === channels[address.part]);
  return c?.part === undefined ? undefined : { part: c.part, name: c.name };
}

/**
 * What a driver's stage says of it (decision 198), as the facts the rest reads: its mix (decision 142), a track a strip,
 * where a control of its own sets any strip; and what passes through it, what comes back to a part played outside it
 * and what comes into an input of its own to each of its outputs and of the buses its strip sends to, or the effect it
 * reaches them by where that is all that is documented; and an effect that returns to its mix, by each input's own send.
 * None where the stage doesn't show it, which leaves what passes through unknown.
 */
export function stageReadings(d: Driver): { readonly mix?: DeviceMix; readonly through?: readonly Through[]; readonly effects?: readonly EffectPassage[] } {
  const s = d.stage;
  if (!s) return {};
  const voices = new Set(midiPartsOf(d).map((p) => p.id));
  const tracks = s.parts.flatMap((p) =>
    p.strips.map((t) => {
      const level = controlOfParameter(d, t.level);
      const pan = controlOfParameter(d, t.pan);
      const voice = typeof p.channel === 'object' ? p.channel.part : p.id;
      return {
        label: t.label,
        ...(p.plays.kind === 'outside'
          ? { stream: p.plays.back, channel: p.plays.channel - 1 }
          : p.plays.kind === 'input'
            ? { stream: p.plays.stream }
            : voices.has(voice)
              ? { voice }
              : {}),
        ...(level ? { level } : {}),
        ...(pan ? { pan } : {}),
      };
    }),
  );
  const passes = new Map<string, Through>();
  const effects: EffectPassage[] = [];
  const pass = (from: string, to: string, seen: string) => {
    if (!passes.has(`${from} ${to}`)) passes.set(`${from} ${to}`, { from, to, seen });
  };
  for (const { plays, strips } of s.parts) {
    if (plays.kind === 'own') continue;
    const by = plays.kind === 'input' ? s.sends?.find((e) => e.id === plays.by) : undefined;
    if (by && plays.kind === 'input') {
      effects.push({ id: by.id, label: by.label, from: [plays.stream], to: s.to, seen: plays.seen });
      continue;
    }
    const from = plays.kind === 'outside' ? plays.back : plays.stream;
    for (const to of s.to) pass(from, to, plays.seen);
    for (const e of s.sends ?? []) if (e.to && strips.some((t) => !t.sends || t.sends[e.id])) for (const to of e.to) pass(from, to, e.seen ?? plays.seen);
  }
  for (const e of s.sends ?? []) {
    if (!e.returns) continue;
    const sent = s.parts.flatMap(({ plays, strips }) => {
      const send = strips.map((t) => controlOfParameter(d, t.sends?.[e.id])).find((c) => c);
      return plays.kind === 'input' && send ? [[plays.stream, send] as const] : [];
    });
    if (sent.length) effects.push({ id: e.id, label: e.label, from: sent.map(([k]) => k), to: e.returns, sends: Object.fromEntries(sent), seen: e.seen ?? s.seen });
  }
  return {
    ...(tracks.some((t) => 'level' in t || 'pan' in t) ? { mix: { tracks, to: s.to, seen: s.mixer ?? s.seen } } : {}),
    ...(passes.size ? { through: [...passes.values()] } : {}),
    ...(effects.length ? { effects } : {}),
  };
}
