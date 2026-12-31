/**
 * Named controls (decision 027): a channel's controller, note, parameter, program change, bend or pressure known by its name and its device,
 * not by its number alone. A driver names the ones its vendor documents (its remote control's `controls`); the rest are
 * learned, heard from the device and named by the person, and kept on the device's page (`controls:`). The log labels
 * what it hears with them, and a setup will route by them.
 */
import { addressOf, CONTROL_KINDS, indexControls as indexByAddress, partsByChannel, type Address, type NamedControl } from '@yggi/webmidi/core';
import type { YamlValue } from '../format/yaml';
import { isImpact, type Impact, type ImpactClass } from '../devices/impacts';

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

/** A control with the impact the person gave it (decision 073); a learned control is one of a blank device's, its impact theirs to say. */
export type DeviceControl = NamedControl & { readonly impact?: Impact };

/** A learned control's impact: what the person said, else experimental, nobody having documented it. */
export const learnedImpact = (c: DeviceControl): Impact => c.impact ?? 'experimental';

/** What a control says of its own impact, for `messageImpact`: a learned one's as above, a driver's none beyond its classes. */
export const ownImpact = (c: DeviceControl | undefined): { readonly impact?: Impact } | undefined => (c?.source === 'learned' ? { impact: learnedImpact(c) } : c);

/** The id a name gives on a device's page where none is written: `Drums out` as `drums-out`. */
export const nameId = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '');

type Meta = { readonly [key: string]: YamlValue };
/** The parts a device's page names (`parts:`, decision 212), as far as a control on one needs: the id, the name and the channel. */
const partsOf = (meta: Meta): { readonly id: string; readonly name?: string; readonly channel?: number }[] =>
  (Array.isArray(meta.parts) ? meta.parts : []).flatMap((p) => {
    if (typeof p !== 'object' || p === null || Array.isArray(p)) return [];
    const { id, name, channel } = p as Meta;
    const called = typeof name === 'string' && name.trim() ? name.trim() : undefined;
    const own = typeof id === 'string' && id ? id : called && nameId(called);
    return own ? [{ id: own, ...(called ? { name: called } : {}), ...(typeof channel === 'number' ? { channel } : {}) }] : [];
  });

/**
 * The controls a device page keeps (`controls:`), each checked; what can't be read is left out. One on a part the page
 * names (`parts:`, decision 212) is on that part's channel, said under the part's name; one that stands for a single
 * program (`when:`) is no name for the control itself, so it is left to the device's parameters. `channels`: those its
 * parts were set to here, before the ones the page says.
 */
export function learnedControls(meta: Meta, channels: Readonly<Record<string, number>> = {}): DeviceControl[] {
  const list = meta.controls;
  if (!Array.isArray(list)) return [];
  const parts = partsOf(meta);
  const out: DeviceControl[] = [];
  for (const v of list) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    const o = v as { readonly [key: string]: YamlValue };
    const kind = CONTROL_KINDS.find((k) => k in o);
    const part = parts.find((p) => p.id === o.part);
    const channel = o.channel ?? (typeof o.part === 'string' ? channels[o.part] : undefined) ?? part?.channel;
    if (o.when !== undefined) continue;
    if (typeof o.name !== 'string' || !kind || typeof channel !== 'number' || !Number.isInteger(channel) || channel < 1 || channel > 16) continue;
    const number = numberOf(kind, o[kind]!);
    if (number === undefined) continue;
    out.push({
      name: o.name,
      ...(typeof o.part === 'string' && o.part ? { part: part?.name ?? o.part } : {}),
      channel,
      kind,
      ...(number !== null ? { number } : {}),
      source: 'learned',
      ...(isImpact(o.impact) ? { impact: o.impact } : {}),
    });
  }
  return out;
}

/** Learned controls as a device page writes them, `cc: 74` rather than a number to decode. */
export function controlsValue(controls: readonly DeviceControl[]): YamlValue {
  return controls
    .filter((c) => c.source === 'learned')
    .map((c) => ({
      name: c.name,
      ...(c.part ? { part: c.part } : {}),
      channel: c.channel,
      [c.kind]: (PAIRED as readonly string[]).includes(c.kind) ? pairText(c.number ?? 0) : (FLAGGED as readonly string[]).includes(c.kind) ? true : (c.number ?? 0),
      ...(c.impact ? { impact: c.impact } : {}),
    }));
}

/**
 * A device page's `controls:` with one of them named, or let go (none named): the entry at its address taken away, and
 * what else that entry says of it (its values, what they read as) kept under the new name; every other entry stays as it
 * is written, one this reader passes by too. A part is written by the id the page gives it, and a control on such a part
 * has its channel, so none is written beside it unless one was. Undefined where none is left.
 */
export function controlsWith(meta: Meta, at: Address, named?: DeviceControl, channels: Readonly<Record<string, number>> = {}): YamlValue | undefined {
  const key = addressOf(at);
  const entries = Array.isArray(meta.controls) ? meta.controls : [];
  const read = (v: YamlValue) => learnedControls({ ...meta, controls: [v] }, channels)[0];
  const is = (v: YamlValue) => {
    const c = read(v);
    return !!c && addressOf(c) === key;
  };
  const others = entries.filter((v) => !is(v));
  if (!named) return others.length ? others : undefined;
  const was = entries.find(is);
  const { part: written, channel: wrote, ...kept } = was === undefined ? ({} as Meta) : (was as Meta);
  const { part: shown, channel, ...now } = (controlsValue([named]) as readonly Meta[])[0]!;
  const ours = partsOf(meta).find((p) => p.id === shown || p.name === shown);
  const same = written !== undefined && shown === (was === undefined ? undefined : read(was)?.part);
  const part = same ? written : (ours?.id ?? shown);
  const placed = same ? wrote === undefined : !!ours && (channels[ours.id] ?? ours.channel) === channel;
  return [...others, { ...kept, ...now, ...(part === undefined ? {} : { part }), ...(placed ? {} : { channel: channel! }) }];
}

/**
 * The person's learned controls as classes of messages (decision 073), each of the impact they gave it: a controller's
 * message by its number (a 14-bit one's either half), a note's on and off, a program change, the bend or pressure by
 * kind; an NRPN's or an RPN's by its channel's parameter plumbing (CCs 6, 38, 98–101), the most a learned one there says.
 */
export function learnedClasses(controls: readonly DeviceControl[]): ImpactClass[] {
  const plumbing = new Set([6, 38, 98, 99, 100, 101]);
  return controls
    .filter((c) => c.source === 'learned')
    .map((c): ImpactClass => {
      const status = (kind: number) => (d: ArrayLike<number>) => (d[0]! & 0xf0) === kind && (d[0]! & 0x0f) === c.channel - 1;
      const n = c.number ?? 0;
      const matches: (d: ArrayLike<number>) => boolean =
        c.kind === 'cc'
          ? (d) => status(0xb0)(d) && d[1] === n
          : c.kind === 'cc14'
            ? (d) => status(0xb0)(d) && (d[1] === n || d[1] === n + 32)
            : c.kind === 'note'
              ? (d) => (status(0x90)(d) || status(0x80)(d)) && d[1] === n
              : c.kind === 'program'
                ? status(0xc0)
                : c.kind === 'bend'
                  ? status(0xe0)
                  : c.kind === 'pressure'
                    ? (d) => status(0xd0)(d) || status(0xa0)(d)
                    : (d) => status(0xb0)(d) && plumbing.has(d[1]!);
      return { id: `learned:${c.channel}:${c.kind}:${c.number ?? ''}`, impact: learnedImpact(c), says: `${c.name}, a control you learned`, matches };
    });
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
