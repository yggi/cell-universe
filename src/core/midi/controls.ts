/**
 * Named controls (decision 027): a channel, a controller, a note or a program change known by its name and its device,
 * not by its number alone. A driver names the ones its vendor documents (its remote control's `controls`); the rest are
 * learned, heard from the device and named by the person, and kept on the device's page (`controls:`). The log labels
 * what it hears with them, and a setup will route by them.
 */
import type { YamlValue } from '../format/yaml';
import type { Described } from './describe';

export type ControlMessage = 'cc' | 'nrpn' | 'note' | 'program';

export interface NamedControl {
  readonly name: string;
  /** The part of the device it belongs to: Synth 1, the drums, the project. */
  readonly part?: string;
  /** 1–16. */
  readonly channel: number;
  readonly message: ControlMessage;
  /** A controller's or a note's number; an NRPN's as `msb × 128 + lsb`; none for a program change. */
  readonly number?: number;
  /** Where the name comes from: the driver's vendor document, or the person who learned it. */
  readonly source: 'driver' | 'learned';
  /** What its values mean, in order from 0, where they mean something. */
  readonly values?: readonly string[];
}

/** A device's part on its channel, which names a channel as the controls name a controller. */
export interface NamedChannel {
  readonly part: string;
  readonly channel: number;
}

const MESSAGES: readonly ControlMessage[] = ['cc', 'nrpn', 'note', 'program'];

/** An NRPN's number from its two halves, as a guide writes it `msb:lsb`. */
export const nrpnNumber = (msb: number, lsb: number): number => msb * 128 + lsb;
const nrpnText = (n: number) => `${Math.floor(n / 128)}:${n % 128}`;

/** The controls a device page keeps (`controls:`), each checked; what can't be read is left out. */
export function learnedControls(meta: { readonly [key: string]: YamlValue }): NamedControl[] {
  const list = meta.controls;
  if (!Array.isArray(list)) return [];
  const out: NamedControl[] = [];
  for (const v of list) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    const o = v as { readonly [key: string]: YamlValue };
    const message = MESSAGES.find((m) => m in o);
    const channel = o.channel;
    if (typeof o.name !== 'string' || !message || typeof channel !== 'number' || channel < 1 || channel > 16) continue;
    const raw = o[message];
    let number: number | undefined;
    if (message === 'nrpn' && typeof raw === 'string' && /^\d+:\d+$/.test(raw)) {
      const [a, b] = raw.split(':').map(Number) as [number, number];
      number = nrpnNumber(a, b);
    } else if (message !== 'program' && typeof raw === 'number' && raw >= 0 && raw <= 127) number = raw;
    else if (message !== 'program') continue;
    out.push({ name: o.name, channel, message, ...(number !== undefined ? { number } : {}), ...(typeof o.part === 'string' ? { part: o.part } : {}), source: 'learned' });
  }
  return out;
}

/** Learned controls as a device page writes them, `cc: 74` rather than a number to decode. */
export function controlsValue(controls: readonly NamedControl[]): YamlValue {
  return controls
    .filter((c) => c.source === 'learned')
    .map((c) => ({
      name: c.name,
      ...(c.part ? { part: c.part } : {}),
      channel: c.channel,
      [c.message]: c.message === 'nrpn' ? nrpnText(c.number ?? 0) : c.message === 'program' ? true : (c.number ?? 0),
    }));
}

/** Where a message goes: its channel, its kind, its number, as a key. */
export const addressOf = (c: { readonly channel: number; readonly message: ControlMessage; readonly number?: number }): string =>
  `${c.channel}:${c.message}:${c.message === 'program' ? '' : (c.number ?? '')}`;

/** A message's address, if it has one a control can name: a CC, a note (on or off), a program change. */
export function addressOfMessage(d: Described): string | undefined {
  if (!d.channel) return undefined;
  if (d.kind === 'cc') return addressOf({ channel: d.channel, message: 'cc', number: d.number });
  if (d.kind === 'note-on' || d.kind === 'note-off') return addressOf({ channel: d.channel, message: 'note', number: d.number });
  if (d.kind === 'program') return addressOf({ channel: d.channel, message: 'program' });
  return undefined;
}

/** A control's address in words: `CH 1 · CC 74`. */
export const addressText = (c: { readonly channel: number; readonly message: ControlMessage; readonly number?: number }): string =>
  `CH ${c.channel} · ${c.message === 'cc' ? `CC ${c.number}` : c.message === 'nrpn' ? `NRPN ${nrpnText(c.number ?? 0)}` : c.message === 'note' ? `note ${c.number}` : 'program'}`;

/** A device's controls by address, a learned name before a driver's; and its parts by channel. */
export interface ControlIndex {
  readonly controls: ReadonlyMap<string, NamedControl>;
  readonly parts: ReadonlyMap<number, string>;
}

export function indexControls(controls: readonly NamedControl[], channels: readonly NamedChannel[] = []): ControlIndex {
  const map = new Map<string, NamedControl>();
  for (const c of controls) if (c.source === 'driver' && !map.has(addressOf(c))) map.set(addressOf(c), c);
  for (const c of controls) if (c.source === 'learned') map.set(addressOf(c), c);
  const parts = new Map<number, string>();
  for (const p of channels) if (!parts.has(p.channel)) parts.set(p.channel, p.part);
  return { controls: map, parts };
}

/**
 * What a channel has selected for an NRPN (CC 99 then 98), so a Data Entry (CC 6) that follows is read as the NRPN it
 * sets: the MIDI 1.0 specification's parameter numbers, as the Circuit Tracks' guide sends them (p. 3).
 */
export class NrpnFollower {
  #selected = new Map<number, { msb?: number; lsb?: number }>();
  /** The NRPN a message sets, if it is a Data Entry after a selection; it remembers selections as they pass. */
  take(d: Described): number | undefined {
    if (d.kind !== 'cc' || !d.channel) return undefined;
    const s = this.#selected.get(d.channel) ?? {};
    if (d.number === 99) this.#selected.set(d.channel, { msb: d.value });
    else if (d.number === 98) this.#selected.set(d.channel, { ...s, lsb: d.value });
    else if ((d.number === 6 || d.number === 38) && s.msb !== undefined && s.lsb !== undefined) return nrpnNumber(s.msb, s.lsb);
    return undefined;
  }
}

/** The CCs that carry an NRPN rather than being controls of their own. */
export const isNrpnPlumbing = (d: Described): boolean => d.kind === 'cc' && [6, 38, 98, 99, 100, 101].includes(d.number ?? -1);

/** An address heard while learning: how often, the values it took, its last. */
export interface Heard {
  readonly channel: number;
  readonly message: ControlMessage;
  readonly number?: number;
  readonly count: number;
  readonly low: number;
  readonly high: number;
  readonly last: number;
  readonly port?: string;
}

/**
 * Addresses heard, folded one message at a time: a knob turned shows as one CC with its range; an NRPN as one NRPN, its
 * selection and data entry folded into it; notes and program changes as they come.
 */
export class Learner {
  #heard = new Map<string, Heard>();
  #nrpn = new NrpnFollower();

  take(d: Described, port?: string): void {
    const nrpn = this.#nrpn.take(d);
    let at: { channel: number; message: ControlMessage; number?: number; value: number } | undefined;
    if (nrpn !== undefined) at = { channel: d.channel!, message: 'nrpn', number: nrpn, value: d.value ?? 0 };
    else if (isNrpnPlumbing(d)) return;
    else if (d.kind === 'cc') at = { channel: d.channel!, message: 'cc', number: d.number!, value: d.value ?? 0 };
    else if (d.kind === 'note-on') at = { channel: d.channel!, message: 'note', number: d.number!, value: d.value ?? 0 };
    else if (d.kind === 'program') at = { channel: d.channel!, message: 'program', value: d.number ?? 0 };
    if (!at) return;
    const key = `${port ?? ''}|${addressOf(at)}`;
    const was = this.#heard.get(key);
    this.#heard.delete(key);
    this.#heard.set(key, {
      channel: at.channel,
      message: at.message,
      ...(at.number !== undefined ? { number: at.number } : {}),
      count: (was?.count ?? 0) + 1,
      low: Math.min(was?.low ?? at.value, at.value),
      high: Math.max(was?.high ?? at.value, at.value),
      last: at.value,
      ...(port ? { port } : {}),
    });
  }

  /** What was heard, the latest first. */
  heard(): Heard[] {
    return [...this.#heard.values()].reverse();
  }

  clear(): void {
    this.#heard.clear();
  }
}
