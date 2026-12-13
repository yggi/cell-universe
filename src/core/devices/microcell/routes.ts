/**
 * A microcell device's inputs and routes (decision 159): the signals its input modules publish and where its route table
 * sends them, a control or a MIDI message out. The manifest says the defaults; the live table, which a host may have
 * edited, is read with SysEx 30. A route on the wire is 12 bytes, as yggi/microcell `route/decl.h` encodes it and
 * `docs/control-protocol.md` writes it @ 4d19826. Pure.
 */
import type { Link } from '../sdk';
import type { Manifest, ManifestRoute, RouteTarget } from './manifest';
import { CMD, isReply, request } from './protocol';

export const ROUTE_BYTES = 12;
/** The targets by their wire number, 1 to 9 (0 none). */
export const ROUTE_TARGETS: readonly RouteTarget[] = ['control', 'mod', 'cc', 'cc_relative', 'nrpn', 'bend', 'note', 'poly_pressure', 'channel_pressure'];
export const CURVES = ['lin', 'exp', 'log', 's'] as const;
/** The number a note route takes for the note the device gives its input (a pad's place in the scale). */
export const NOTE_FROM_SIGNAL = 0x3fff;
const NO_SOURCE = 0x7f;

/** -1..1 as 8192 ± 8191, so 0 is exact; and back. */
const unitToU14 = (v: number): number => 8192 + Math.round(Math.min(1, Math.max(-1, v)) * 8191);
const u14ToUnit = (w: number): number => Math.min(1, Math.max(-1, ((w & 0x3fff) - 8192) / 8191));
const round4 = (v: number): number => Math.round(v * 10000) / 10000;

/** A route's 12 bytes, its source and control named by the manifest (its NRPN where it names one, else `number`); null where it names what the manifest lacks. */
export function encodeRoute(m: Manifest, r: ManifestRoute): number[] | null {
  const source = (m.inputs ?? []).findIndex((i) => i.id === r.source);
  const target = ROUTE_TARGETS.indexOf(r.target) + 1;
  let number: number;
  if (r.control !== undefined) {
    const c = m.controls.find((x) => x.id === r.control);
    if (c?.nrpn === undefined) return null;
    number = c.nrpn;
  } else number = r.number === 'signal' ? NOTE_FROM_SIGNAL : (r.number ?? 0);
  if (source < 0 || target < 1) return null;
  const lo = unitToU14(r.lo);
  const hi = unitToU14(r.hi);
  return [
    source,
    target,
    (number >> 7) & 0x7f,
    number & 0x7f,
    (r.channel ?? 1) & 0x7f,
    lo >> 7,
    lo & 0x7f,
    hi >> 7,
    hi & 0x7f,
    Math.max(0, CURVES.indexOf(r.curve ?? 'lin')),
    Math.round(Math.min(1, Math.max(0, r.amount ?? 0)) * 127),
    r.on === false ? 0 : 1,
  ];
}

/** A route from its 12 bytes, named by the manifest as its `routes` are written; null where a byte is out of range. */
export function decodeRoute(m: Manifest, b: ArrayLike<number>): ManifestRoute | null {
  if (b.length < ROUTE_BYTES) return null;
  for (let i = 0; i < ROUTE_BYTES; i++) if (b[i]! & 0x80) return null;
  const target = ROUTE_TARGETS[b[1]! - 1];
  const curve = CURVES[b[9]!];
  const input = m.inputs?.[b[0]!];
  if (b[0] === NO_SOURCE || !target || !curve || !input || b[4]! < 1 || b[4]! > 16) return null;
  const number = (b[2]! << 7) | b[3]!;
  const byNrpn = target === 'control' || target === 'mod';
  const control = byNrpn ? m.controls.find((c) => c.nrpn === number)?.id : undefined;
  if (byNrpn && !control) return null;
  const signal = (target === 'note' || target === 'poly_pressure') && number === NOTE_FROM_SIGNAL;
  return {
    source: input.id,
    target,
    ...(byNrpn ? { control } : { channel: b[4]! }),
    ...(target === 'bend' || target === 'channel_pressure' ? {} : { number: signal ? ('signal' as const) : number }),
    lo: round4(u14ToUnit((b[5]! << 7) | b[6]!)),
    hi: round4(u14ToUnit((b[7]! << 7) | b[8]!)),
    ...(curve !== 'lin' ? { curve, amount: round4(b[10]! / 127) } : {}),
    ...(b[11]! & 1 ? {} : { on: false }),
  };
}

/** A routes reply's part: the index of its first route, whether it is the last part, and its routes' bytes. */
export function readRoutesPart(b: ArrayLike<number>): { readonly first: number; readonly last: boolean; readonly routes: readonly number[][] } | null {
  if (b[4] !== CMD.routesReply || !isReply(CMD.routesReply)(b) || b.length < 9) return null;
  const count = b[7]!;
  if (b.length < 9 + count * ROUTE_BYTES) return null;
  const routes = Array.from({ length: count }, (_, i) => Array.from({ length: ROUTE_BYTES }, (_, k) => b[8 + i * ROUTE_BYTES + k]!));
  return { first: b[5]!, last: b[6] === 1, routes };
}

/**
 * The live routes a unit holds, read with SysEx 30 (its parts gathered where the host can listen between requests, else
 * the first part alone); null where none came, or the device has no inputs (a nak).
 */
export async function readRoutes(link: Link, m: Manifest, ms = 500): Promise<readonly (ManifestRoute | null)[] | null> {
  const fits = isReply(CMD.routesReply);
  const parts = link.gather
    ? await link.gather(request(CMD.routes), (b) => (!fits(b) ? 'skip' : b[4] !== CMD.routesReply || b[6] === 1 ? 'done' : 'more'), ms)
    : await link.request(request(CMD.routes), fits, ms).then((b) => (b ? [b] : null));
  if (!parts?.length) return null;
  const out: (ManifestRoute | null)[] = [];
  for (const p of parts) {
    const part = readRoutesPart(p);
    if (!part) return null;
    part.routes.forEach((r, i) => (out[part.first + i] = decodeRoute(m, r)));
  }
  return out;
}

/** How a route reads in a line: `pad.1 → note (the pad's) on channel 1`. */
export function routeLine(r: ManifestRoute): string {
  const what =
    r.target === 'control' || r.target === 'mod'
      ? `${r.target === 'mod' ? 'modulates ' : ''}${r.control}`
      : r.target === 'note'
        ? `note ${r.number === 'signal' ? '(its own)' : r.number}`
        : r.target === 'cc' || r.target === 'cc_relative'
          ? `CC ${r.number}${r.target === 'cc_relative' ? ' (relative)' : ''}`
          : r.target === 'nrpn'
            ? `NRPN ${r.number}`
            : r.target === 'bend'
              ? 'pitch bend'
              : r.target === 'poly_pressure'
                ? 'poly pressure'
                : 'channel pressure';
  const midi = r.channel !== undefined && r.target !== 'control' && r.target !== 'mod' ? ` on channel ${r.channel}` : '';
  return `${r.source} → ${what}${midi}${r.on === false ? ' (off)' : ''}`;
}
