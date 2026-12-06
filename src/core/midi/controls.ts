/**
 * Named controls (decision 027): a channel, a controller, a note or a program change known by its name and its device,
 * not by its number alone. A driver names the ones its vendor documents (its remote control's `controls`); the rest are
 * learned, heard from the device and named by the person, and kept on the device's page (`controls:`). The log labels
 * what it hears with them, and a setup will route by them.
 */
import { indexControls as indexByAddress, type NamedControl } from '@yggi/webmidi/core';
import type { YamlValue } from '../format/yaml';

// The control itself, its address in words, the learner and a message's address are webmidi's (its decision 016, at
// v0.17.0), which this app first wrote here; what stays is how a device page keeps them and the parts by channel.
export { addressOf, addressOfMessage, addressText, isParameterPlumbing, Learner, type Address, type HeardControl as Heard, type NamedControl } from '@yggi/webmidi/core';

/** The kinds a device page keeps (`cc: 74`, `nrpn: "2:5"`, `note: 36`, `program: true`); a learned name of another kind waits for the page to keep it. */
export const PAGE_KINDS = ['cc', 'nrpn', 'note', 'program'] as const;
export type PageKind = (typeof PAGE_KINDS)[number];
export const isPageKind = (kind: string): kind is PageKind => (PAGE_KINDS as readonly string[]).includes(kind);

/** A device's part on its channel, which names a channel as the controls name a controller. */
export interface NamedChannel {
  readonly part: string;
  readonly channel: number;
}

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
    const kind = PAGE_KINDS.find((m) => m in o);
    const channel = o.channel;
    if (typeof o.name !== 'string' || !kind || typeof channel !== 'number' || channel < 1 || channel > 16) continue;
    const raw = o[kind];
    let number: number | undefined;
    if (kind === 'nrpn' && typeof raw === 'string' && /^\d+:\d+$/.test(raw)) {
      const [a, b] = raw.split(':').map(Number) as [number, number];
      number = nrpnNumber(a, b);
    } else if (kind !== 'program' && typeof raw === 'number' && raw >= 0 && raw <= 127) number = raw;
    else if (kind !== 'program') continue;
    out.push({ name: o.name, channel, kind, ...(number !== undefined ? { number } : {}), ...(typeof o.part === 'string' ? { part: o.part } : {}), source: 'learned' });
  }
  return out;
}

/** Learned controls as a device page writes them, `cc: 74` rather than a number to decode. */
export function controlsValue(controls: readonly NamedControl[]): YamlValue {
  return controls
    .filter((c) => c.source === 'learned' && isPageKind(c.kind))
    .map((c) => ({
      name: c.name,
      ...(c.part ? { part: c.part } : {}),
      channel: c.channel,
      [c.kind]: c.kind === 'nrpn' ? nrpnText(c.number ?? 0) : c.kind === 'program' ? true : (c.number ?? 0),
    }));
}

/** A device's controls by address, a learned name before a driver's; and its parts by channel. */
export interface ControlIndex {
  readonly controls: ReadonlyMap<string, NamedControl>;
  readonly parts: ReadonlyMap<number, string>;
}

export function indexControls(controls: readonly NamedControl[], channels: readonly NamedChannel[] = []): ControlIndex {
  const parts = new Map<number, string>();
  for (const p of channels) if (!parts.has(p.channel)) parts.set(p.channel, p.part);
  return { controls: indexByAddress(controls), parts };
}
