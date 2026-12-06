/**
 * Named controls (decision 027): a channel's controller, note, parameter, program change, bend or pressure known by its name and its device,
 * not by its number alone. A driver names the ones its vendor documents (its remote control's `controls`); the rest are
 * learned, heard from the device and named by the person, and kept on the device's page (`controls:`). The log labels
 * what it hears with them, and a setup will route by them.
 */
import { CONTROL_KINDS, indexControls as indexByAddress, partsByChannel, type NamedControl } from '@yggi/webmidi/core';
import type { YamlValue } from '../format/yaml';

// The control itself, its address in words, the learner and a message's address are webmidi's (its decisions 016 and
// 017, at v0.18.0), which this app first wrote here; what stays is how a device page keeps them and the parts by channel.
export { addressOf, addressOfMessage, addressText, isParameterPlumbing, Learner, type Address, type HeardControl as Heard, type NamedControl } from '@yggi/webmidi/core';

/**
 * How a device page writes each kind (`controls:`): a number for a controller, a 14-bit controller's MSB (0–31) or a note;
 * `"msb:lsb"` for an NRPN or an RPN; `true` for a program change, the bend or pressure, which have no number.
 */
const NUMBERED = { cc: 127, cc14: 31, note: 127 } as const;
const PAIRED = ['nrpn', 'rpn'] as const;
const FLAGGED = ['program', 'bend', 'pressure'] as const;

/** A device's part on its channel, which names a channel as the controls name a controller. */
export interface NamedChannel {
  readonly part: string;
  readonly channel: number;
}

/** An NRPN's or an RPN's number from its two halves, as a guide writes it `msb:lsb`. */
export const nrpnNumber = (msb: number, lsb: number): number => msb * 128 + lsb;
const pairText = (n: number) => `${Math.floor(n / 128)}:${n % 128}`;

/** A control's number as its page writes it: undefined when the value can't be one of this kind. */
function numberOf(kind: NamedControl['kind'], raw: YamlValue): number | null | undefined {
  if (kind in NUMBERED) return typeof raw === 'number' && Number.isInteger(raw) && raw >= 0 && raw <= NUMBERED[kind as keyof typeof NUMBERED] ? raw : undefined;
  if ((PAIRED as readonly string[]).includes(kind)) {
    const m = typeof raw === 'string' ? /^(\d+):(\d+)$/.exec(raw) : null;
    return m && Number(m[1]) <= 127 && Number(m[2]) <= 127 ? nrpnNumber(Number(m[1]), Number(m[2])) : undefined;
  }
  return raw === true ? null : undefined;
}

/** The controls a device page keeps (`controls:`), each checked; what can't be read is left out. */
export function learnedControls(meta: { readonly [key: string]: YamlValue }): NamedControl[] {
  const list = meta.controls;
  if (!Array.isArray(list)) return [];
  const out: NamedControl[] = [];
  for (const v of list) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    const o = v as { readonly [key: string]: YamlValue };
    const kind = CONTROL_KINDS.find((k) => k in o);
    const channel = o.channel;
    if (typeof o.name !== 'string' || !kind || typeof channel !== 'number' || !Number.isInteger(channel) || channel < 1 || channel > 16) continue;
    const number = numberOf(kind, o[kind]!);
    if (number === undefined) continue;
    out.push({ name: o.name, ...(typeof o.part === 'string' && o.part ? { part: o.part } : {}), channel, kind, ...(number !== null ? { number } : {}), source: 'learned' });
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
      [c.kind]: (PAIRED as readonly string[]).includes(c.kind) ? pairText(c.number ?? 0) : (FLAGGED as readonly string[]).includes(c.kind) ? true : (c.number ?? 0),
    }));
}

/** A device's controls by address, a learned name before a driver's; and its parts by channel, a learned part first. */
export interface ControlIndex {
  readonly controls: ReadonlyMap<string, NamedControl>;
  readonly parts: ReadonlyMap<number, string>;
}

export function indexControls(controls: readonly NamedControl[], channels: readonly NamedChannel[] = []): ControlIndex {
  // a part the person gave a learned control names its channel first, as a learned name comes before a driver's; then the
  // driver's parts on the channels its remote control was set to; then any part a driver's control carries
  const parts = new Map(partsByChannel(controls.filter((c) => c.source === 'learned')));
  for (const p of channels) if (!parts.has(p.channel)) parts.set(p.channel, p.part);
  for (const [channel, part] of partsByChannel(controls)) if (!parts.has(channel)) parts.set(channel, part);
  return { controls: indexByAddress(controls), parts };
}
