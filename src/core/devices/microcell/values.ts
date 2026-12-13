/**
 * What a microcell device's controls are set to, read (decision 164, cell-universe#301): SysEx 12 asks for every
 * control's value, 13 answers in parts of up to 32 pairs, each its NRPN and its value over 14 bits (yggi/microcell
 * docs/control-protocol.md). A read: nothing is set by it. Pure.
 */
import type { Link } from '../sdk';
import type { Manifest } from './manifest';
import { CMD, isReply, rd14, request } from './protocol';

/** The pairs a 13 holds, by NRPN; null where it is no part of the values. */
export function readValuesPart(b: ArrayLike<number>): { readonly last: boolean; readonly pairs: readonly (readonly [number, number])[] } | null {
  if (!isReply(CMD.values)(b) || b[4] !== CMD.values || b.length < 8) return null;
  const count = b[6]!;
  if (b.length < 8 + count * 4) return null;
  return { last: b[5] === 1, pairs: Array.from({ length: count }, (_, i) => [rd14(b, 7 + i * 4), rd14(b, 9 + i * 4)] as const) };
}

/** Every control's value it holds, by NRPN, on the wire's 14 bits; null where no answer came. */
export async function readValues(link: Link, ms = 500): Promise<ReadonlyMap<number, number> | null> {
  const fits = isReply(CMD.values);
  const parts = link.gather
    ? await link.gather(request(CMD.getAll), (b) => (!fits(b) ? 'skip' : b[4] !== CMD.values || b[5] === 1 ? 'done' : 'more'), ms)
    : await link.request(request(CMD.getAll), fits, ms).then((b) => (b ? [b] : null));
  const read = (parts ?? []).map(readValuesPart);
  if (!read.length || read.some((p) => !p)) return null;
  return new Map(read.flatMap((p) => p!.pairs));
}

/**
 * Values as the messages that would set them, for a panel to take in (decision 021): each control's NRPN on the
 * channel of its part on the configuration port, its value's halves by Data Entry; nothing is sent.
 */
export function valuesMessages(m: Manifest, values: ReadonlyMap<number, number>, channels: Readonly<Record<string, number>>): number[][] {
  const out: number[][] = [];
  for (const c of m.controls) {
    const v = c.nrpn === undefined ? undefined : values.get(c.nrpn);
    if (v === undefined) continue;
    const part = m.engines.some((e) => e.id === c.scope) ? c.scope : 'device';
    const status = 0xb0 | ((channels[part] ?? 1) - 1);
    out.push([status, 99, (c.nrpn! >> 7) & 0x7f], [status, 98, c.nrpn! & 0x7f], [status, 6, (v >> 7) & 0x7f], [status, 38, v & 0x7f]);
  }
  return out;
}

/** The pairs a 23 holds, with the bank and slot it answers; null where it is no part of a dump. */
export function readDumpPart(
  b: ArrayLike<number>,
): { readonly bank: number; readonly slot: number; readonly last: boolean; readonly pairs: readonly (readonly [number, number])[] } | null {
  if (!isReply(CMD.dumpReply)(b) || b[4] !== CMD.dumpReply || b.length < 10) return null;
  const count = b[8]!;
  if (b.length < 10 + count * 4) return null;
  return { bank: b[5]!, slot: b[6]!, last: b[7] === 1, pairs: Array.from({ length: count }, (_, i) => [rd14(b, 9 + i * 4), rd14(b, 11 + i * 4)] as const) };
}

/**
 * A program's preset values as it holds them (SysEx 22, its bank and slot): an engine's factory preset (its bank) or a
 * snapshot (bank 0), each preset control's NRPN and value over 14 bits; null where no answer came or a nak did.
 */
export async function readDump(link: Link, bank: number, slot: number, ms = 500): Promise<ReadonlyMap<number, number> | null> {
  const fits = isReply(CMD.dumpReply);
  const ask = request(CMD.dump, bank, slot);
  const parts = link.gather
    ? await link.gather(ask, (b) => (!fits(b) ? 'skip' : b[4] !== CMD.dumpReply || b[7] === 1 ? 'done' : 'more'), ms)
    : await link.request(ask, fits, ms).then((b) => (b ? [b] : null));
  const read = (parts ?? []).map(readDumpPart);
  if (!read.length || read.some((p) => !p || p.bank !== bank || p.slot !== slot)) return null;
  return new Map(read.flatMap((p) => p!.pairs));
}
