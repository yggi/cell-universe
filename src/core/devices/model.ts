/**
 * A driver's model of its device (cell-universe#82, decision 112): what the device would do, as its maker documents it,
 * for the tests, the end-to-end runs and, later, a setup's virtual devices. It takes the messages the computer sends to
 * one of its ports and returns what it sends back, holds a #62 state (decision 074) it changes as the device does, is
 * operated by hand as the device is (a control moved, a track chosen), says which of its audio outputs sound while a
 * note is held, and says its voices: each part that sounds, the engine it plays and the patch it holds (decision 155). Each behaviour names its source, as the driver's facts do; what isn't documented isn't modelled, and is
 * said. Pure: messages and times come in, messages go out, no timers; one model is one device, changed in place.
 */
import { channelsFor, type Driver, type Link, type PortSystem } from './driver';
import type { AudioPort } from './audio';
import type { Port } from './index';
import { assign, clampTo, follow, messagesFor, UNKNOWN_STATE, type ParameterState } from './state';

/** One of its MIDI ports as a system lists it, an input and an output of one name: the port it is spoken to by, or a sibling's. */
export interface ModelPort {
  readonly id: string;
  readonly name: string;
  readonly manufacturer: string;
  readonly system: PortSystem;
  /** The port its driver speaks to it by; the others are its siblings', and take nothing but notes on the one that plays. */
  readonly spoken: boolean;
  /** Its notes are played here (decision 164), not on the port it is spoken to by. */
  readonly plays?: boolean;
  /** Its driver's requests are answered here (decision 227), not on the port it is spoken to by. */
  readonly reads?: boolean;
  readonly seen: string;
}

/** An audio interface's label as a system lists it, its input and output alike. */
export interface ModelAudio {
  readonly label: string;
  readonly system: PortSystem;
  readonly inputs: number;
  readonly outputs: number;
  readonly seen: string;
}

/** A message it sends, on a port of its by id. */
export interface Emitted {
  readonly port: string;
  readonly bytes: readonly number[];
}

/** Something it does that the model does too, with where that was read. */
export interface Behaviour {
  readonly what: string;
  readonly seen: string;
}

/**
 * One of its voices (decision 155): a part that sounds, on its channel, the keys held on it that sound, the jacks they
 * sound on, and where its driver says so the engine it plays and the patch it holds, as that engine's bytes. What an
 * engine renders a voice from: a model never sounds one itself.
 */
export interface ModelVoice {
  readonly part: string;
  readonly channel: number;
  /** The keys held that sound on it, in the order they were pressed. */
  readonly keys: readonly number[];
  readonly jacks: readonly string[];
  /** The engine it plays (`circuit`); absent where its driver names none for it (a drum's samples). */
  readonly engine?: string;
  /** Its patch as it holds it now, in its engine's bytes; absent where it holds none the model knows. */
  readonly patch?: Uint8Array;
}

/** What a hand does on the device. */
export type Operation =
  /** A control moved, a button pressed, a scene chosen: a parameter set on the device, sent as it sends it. */
  | { readonly kind: 'set'; readonly parameter: string; readonly value: number }
  /** A part's MIDI channel set on the device or in its maker's tool. */
  | { readonly kind: 'channel'; readonly part: string; readonly channel: number }
  /** A track chosen on its face (the Circuit Tracks'). */
  | { readonly kind: 'track'; readonly track: string };

export interface DeviceModel {
  readonly driver: string;
  readonly ports: readonly ModelPort[];
  readonly audio: readonly ModelAudio[];
  readonly behaviours: readonly Behaviour[];
  /** What it does that is not modelled, in words: none of it is answered. */
  readonly unmodelled: readonly string[];
  /** Its parameters as it holds them: set by what it was sent and by hand, forgotten by a recall. */
  readonly state: ParameterState;
  /** Each part's MIDI channel (1–16) as it is set on it. */
  readonly channels: Readonly<Record<string, number>>;
  /** A message the computer sent it on a port of its, at a time (ISO): what it sends back. */
  receive(bytes: ArrayLike<number>, port: string, at: string): Emitted[];
  /** A hand on it: what it sends for it; an operation it doesn't know sends nothing. */
  operate(op: Operation, at: string): Emitted[];
  /** Its audio outputs sounding now, by jack id: those a held note sounds on. */
  sounding(): readonly string[];
  /** The keys held that sound, in the order they were pressed: what a tone at their pitch stands for. */
  pitches(): readonly number[];
  /** Its voices, a part each that sounds, in the order its sounds name them: what an engine renders it from (decision 155). */
  voices(): readonly ModelVoice[];
}

/** Notes on some of its parts sound on some of its outputs; only `notes` where given (a drum's keys). */
export interface Sounds {
  readonly parts: readonly string[];
  readonly notes?: readonly number[];
  readonly jacks: readonly string[];
  readonly seen: string;
}

/** What a model adds to a driver's parameters, channels and notes. */
export interface ModelSpec {
  readonly ports: readonly ModelPort[];
  readonly audio?: readonly ModelAudio[];
  readonly behaviours: readonly Behaviour[];
  readonly unmodelled: readonly string[];
  readonly sounds?: readonly Sounds[];
  /** Its channels where they are not its parts' defaults. */
  readonly channels?: Readonly<Record<string, number>>;
  /** A message beyond a parameter's or a note's, on the port it is read over, else spoken to by: what it sends back there; null where not its. */
  readonly receive?: (bytes: ArrayLike<number>) => (readonly number[])[] | null;
  /** An operation beyond `set` and `channel`: what it sends; null where not its. */
  readonly operate?: (op: Operation) => (readonly number[])[] | null;
  /** A part's engine and the patch it holds now, where the model knows them; none, a part plays no engine it names. */
  readonly voice?: (part: string) => { readonly engine: string; readonly patch?: Uint8Array } | undefined;
}

/** A model of a driver's device: its parameters followed as the app follows them, its notes held, the rest as `spec` says. */
export function parameterModel(driver: Driver, spec: ModelSpec): DeviceModel {
  const parameters = driver.parameters ?? [];
  const channels: Record<string, number> = { ...channelsFor(driver), ...spec.channels };
  const spoken = spec.ports.find((p) => p.spoken)?.id;
  // where its notes are played: a sibling's port that plays (decision 164), else the port it is spoken to by
  const playing = spec.ports.find((p) => p.plays)?.id ?? spoken;
  const reading = spec.ports.find((p) => p.reads)?.id ?? spoken;
  const held = new Set<string>();
  let state: ParameterState = UNKNOWN_STATE;
  // what a held key sounds on: the sounds whose parts are on its channel and whose keys it is
  const soundsOf = (key: string) => {
    const [channel, note] = key.split(':').map(Number);
    return (spec.sounds ?? []).filter((s) => s.parts.some((part) => channels[part] === channel) && (!s.notes || s.notes.includes(note!)));
  };
  const on = (out: (readonly number[])[]): Emitted[] => (spoken ? out.map((bytes) => ({ port: spoken, bytes })) : []);
  return {
    driver: driver.id,
    ports: spec.ports,
    audio: spec.audio ?? [],
    behaviours: spec.behaviours,
    unmodelled: spec.unmodelled,
    get state() {
      return state;
    },
    get channels() {
      return channels;
    },
    receive(bytes, port, at) {
      if (!bytes.length) return [];
      if (port === reading) {
        const own = spec.receive?.(bytes);
        if (own) return own.map((b) => ({ port, bytes: b }));
      }
      if (port !== spoken && port !== playing) return [];
      const kind = bytes[0]! & 0xf0;
      const channel = (bytes[0]! & 0x0f) + 1;
      const note = kind === 0x90 || kind === 0x80;
      // its notes held where they are played (decision 164); a port that only plays takes nothing else
      if (note) {
        if (port === playing) {
          const key = `${channel}:${bytes[1]}`;
          if (kind === 0x90 && (bytes[2] ?? 0) > 0) held.add(key);
          else held.delete(key);
        }
        return [];
      }
      if (port !== spoken) return [];
      state = follow(state, parameters, bytes, channels, 'sent', at);
      return [];
    },
    operate(op, at) {
      if (op.kind === 'channel') {
        if (op.part in channels && op.channel >= 1 && op.channel <= 16) channels[op.part] = op.channel;
        return [];
      }
      if (op.kind === 'set') {
        const p = parameters.find((x) => x.id === op.parameter);
        if (!p || p.address.kind === 'menu') return [];
        const sent = messagesFor([{ parameter: p, to: clampTo(p.domain, op.value) }], channels);
        // its own message followed as the app follows it, so a recall forgets what it sets; the value then said by hand
        for (const m of sent) state = follow(state, parameters, m, channels, 'sent', at);
        state = assign(state, [p], { [p.id]: op.value }, 'said', at);
        return on(sent);
      }
      return on(spec.operate?.(op) ?? []);
    },
    sounding() {
      const out = new Set<string>();
      for (const key of held) for (const s of soundsOf(key)) s.jacks.forEach((j) => out.add(j));
      return [...out];
    },
    pitches() {
      return [...held].filter((key) => soundsOf(key).length).map((key) => Number(key.split(':')[1]));
    },
    voices() {
      const parts = [...new Set((spec.sounds ?? []).flatMap((s) => s.parts))];
      return parts.map((part): ModelVoice => {
        const mine = (spec.sounds ?? []).filter((s) => s.parts.includes(part));
        const channel = channels[part] ?? 0;
        const keys = [...held]
          .map((key) => key.split(':').map(Number) as [number, number])
          .filter(([c, note]) => c === channel && mine.some((s) => !s.notes || s.notes.includes(note)))
          .map(([, note]) => note);
        const own = spec.voice?.(part);
        return {
          part,
          channel,
          keys,
          jacks: [...new Set(mine.flatMap((s) => s.jacks))],
          ...(own ? { engine: own.engine, ...(own.patch ? { patch: own.patch } : {}) } : {}),
        };
      });
    },
  };
}

/** A driver's model, where it brings one. */
export const modelOf = (driver: Driver, options?: Readonly<Record<string, unknown>>): DeviceModel | undefined => driver.model?.(driver, options);

/** The port a model is spoken to by. */
export const spokenPort = (model: DeviceModel): ModelPort | undefined => model.ports.find((p) => p.spoken);

/** The port a model's driver reads it over (decision 227): its own for that, else the one it is spoken to by. */
const readPort = (model: DeviceModel): string => (model.ports.find((p) => p.reads) ?? spokenPort(model))?.id ?? '';

/**
 * A model as a driver's link, for its tests, over `port`, by default the one it is spoken to by (`read`, the one it is read over): a request answered by the first reply that fits, at once, else none; a
 * pause nothing. What it sent that no request took is kept in `heard`.
 */
export function modelLink(model: DeviceModel, at: () => string = () => '1970-01-01T00:00:00.000Z', over?: 'read'): Link & { readonly heard: Emitted[] } {
  const port = over === 'read' ? readPort(model) : (spokenPort(model)?.id ?? '');
  const heard: Emitted[] = [];
  return {
    heard,
    send(bytes) {
      heard.push(...model.receive(bytes, port, at()));
    },
    async request(bytes, fits) {
      const out = model.receive(bytes, port, at());
      const hit = out.find((e) => e.port === port && fits(Uint8Array.from(e.bytes)));
      heard.push(...out.filter((e) => e !== hit));
      return hit ? Uint8Array.from(hit.bytes) : null;
    },
    async gather(bytes, take) {
      const out = model.receive(bytes, port, at());
      const kept: Uint8Array[] = [];
      for (const [i, e] of out.entries()) {
        const said = e.port === port ? take(Uint8Array.from(e.bytes)) : 'skip';
        if (said === 'skip') heard.push(e);
        else kept.push(Uint8Array.from(e.bytes));
        if (said === 'done') {
          heard.push(...out.slice(i + 1));
          return kept;
        }
      }
      return null;
    },
    pause: async () => {},
  };
}

/** Its MIDI ports as the browser would list them, each name an input and an output: what `discover` finds it by, plugged in or not. */
export const portsOf = (model: DeviceModel): { readonly inputs: readonly Port[]; readonly outputs: readonly Port[] } => ({
  inputs: model.ports.map((p) => ({ id: `in:${p.id}`, name: p.name, manufacturer: p.manufacturer })),
  outputs: model.ports.map((p) => ({ id: `out:${p.id}`, name: p.name, manufacturer: p.manufacturer })),
});

/** A byte transport as a protocol's session takes one (ep133-sysex's `Transport`). */
export interface ByteTransport {
  send(bytes: Uint8Array): void;
  onMessage(listener: (bytes: Uint8Array) => void): () => void;
}

/**
 * A model as a transport, for a driver's tests that open a protocol's session over it: what it sends back delivered once
 * the send has returned, as a wire does, on a promise and not a timer. What was sent to it is kept in `sent`.
 */
export function modelTransport(model: DeviceModel, at: () => string = () => '1970-01-01T00:00:00.000Z'): ByteTransport & { readonly sent: Uint8Array[] } {
  const port = spokenPort(model)?.id ?? '';
  const listeners = new Set<(bytes: Uint8Array) => void>();
  const sent: Uint8Array[] = [];
  return {
    sent,
    send(bytes) {
      sent.push(bytes);
      const out = model.receive(bytes, port, at()).filter((e) => e.port === port);
      if (out.length) void Promise.resolve().then(() => out.forEach((e) => listeners.forEach((l) => l(Uint8Array.from(e.bytes)))));
    },
    onMessage(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** Its audio interface as the browser would list it, an input and an output of its label: what `discoverAudio` finds it by. */
export const audioPortsOf = (model: DeviceModel): readonly AudioPort[] =>
  model.audio.flatMap((a, i) => [
    { id: `${model.driver}:${i}:in`, label: a.label, kind: 'input' as const },
    { id: `${model.driver}:${i}:out`, label: a.label, kind: 'output' as const },
  ]);
