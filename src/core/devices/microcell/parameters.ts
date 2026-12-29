/**
 * ChromaField's parameters, parts and programs, read from its manifest (decision 157): each control a parameter by its
 * pinned NRPN, 14 bits over its range (`fine`), on the configuration port, where every channel is control: the
 * device's on channel 1, each engine's on a channel of its own, so a program change and its bank are told apart.
 * Nothing here is listed by hand: a control added to the firmware's table is a parameter here once its manifest is.
 * Pure.
 */
import type { ControlPart, DeviceParameter, ParameterDomain } from '../sdk';
import { insideControls } from './graph';
import type { Manifest, ManifestControl } from './manifest';
import { MICROCELL_DOC } from './protocol';

export const WIRE_MAX = 16383;

/** Its parts on the configuration port: the device, then each engine, channels 1, 2, 3 …; any channel there is control. */
export function chromaParts(m: Manifest): readonly ControlPart[] {
  const seen = `${MICROCELL_DOC}: on the configuration port every channel is control; this app's choice of channels`;
  return [
    { id: 'device', label: m.label, channel: 1, channels: [1, 16], seen },
    ...m.engines.map((e, i) => ({ id: e.id, label: e.label, channel: i + 2, channels: [1, 16] as const, seen })),
  ];
}

/** The smallest 14-bit value the firmware rounds to step `i` of `n` (an enum's option, a switch's on). */
const stepFrom = (i: number, n: number): number => (i === 0 ? 0 : Math.ceil(((i - 0.5) / (n - 1)) * WIRE_MAX));

function domainOf(c: ManifestControl): ParameterDomain {
  if (c.type === 'bool' || c.type === 'trigger') return { kind: 'switch', on: stepFrom(1, 2) };
  if (c.type === 'enum' && c.options) return { kind: 'choice', choices: c.options.map((label, i) => ({ from: stepFrom(i, c.options!.length), label })) };
  return { kind: 'range', lo: 0, hi: WIRE_MAX };
}

/** A value in the control's own units as it goes on the wire, and back. */
export const toWire = (c: ManifestControl, v: number): number => Math.round(Math.min(1, Math.max(0, (v - c.lo) / (c.hi - c.lo || 1))) * WIRE_MAX);
export const fromWire = (c: ManifestControl, w: number): number => {
  const v = c.lo + ((c.hi - c.lo) * Math.min(WIRE_MAX, Math.max(0, w))) / WIRE_MAX;
  return c.type === 'float' ? v : Math.round(v);
};

/** Every control with an NRPN, as a parameter; a restart-only one set in its web UI alone, a menu here. */
export function chromaParameters(m: Manifest): readonly DeviceParameter[] {
  const part = (scope: string) => (m.engines.some((e) => e.id === scope) ? scope : 'device');
  const inside = insideControls(m);
  const controls = m.controls
    .filter((c) => c.nrpn !== undefined)
    .map((c): DeviceParameter => {
      const seen = `${m.device} ${m.version}'s manifest, ${c.id}: NRPN ${c.nrpn} over ${c.lo}–${c.hi}${c.unit ? ` ${c.unit}` : ''}, default ${c.def} (${MICROCELL_DOC})`;
      return {
        id: c.id,
        name: `${c.group} · ${c.label}`,
        aspect: c.id === 'midi.management_channel' ? 'reach' : 'sound',
        domain: domainOf(c),
        address: c.reboot
          ? { kind: 'menu', where: `its web UI, ${c.group} (applied after a restart)` }
          : { kind: 'nrpn', part: part(c.scope), msb: c.nrpn! >> 7, lsb: c.nrpn! & 0x7f, fine: true },
        initial: toWire(c, c.def),
        ...(c.type === 'int' || c.type === 'float' ? { reads: { lo: c.lo, hi: c.hi, ...(c.unit ? { unit: c.unit } : {}), ...(c.type === 'int' ? { step: 1 } : {}) } } : {}),
        ...inside.get(c.id),
        seen,
      };
    });
  const presetIds = (scope?: string) => m.controls.filter((c) => c.preset && (!scope || c.scope === scope)).map((c) => c.id);
  const snapshot: DeviceParameter = {
    id: 'snapshot',
    name: 'Snapshot',
    aspect: 'sound',
    domain: { kind: 'range', lo: 0, hi: m.snapshots.slots - 1 },
    address: { kind: 'program', part: 'device', bank: m.snapshots.bank },
    recalls: true,
    reaches: m.engines.map((e) => e.id),
    loses: {
      says: `Recalling a snapshot sets both engines' ${presetIds().length} preset controls; what they were set to stays only in a snapshot stored on it or a preset kept here.`,
    },
    seen: `${MICROCELL_DOC}: bank ${m.snapshots.bank}, ${m.snapshots.slots} snapshots${m.snapshots.storable ? ', storable by SysEx' : ''}`,
  };
  const presets = m.engines.map((e): DeviceParameter => ({
    id: `${e.id}.preset`,
    name: `${e.label} · Preset`,
    aspect: 'sound',
    domain: { kind: 'choice', choices: e.factory.map((label, i) => ({ from: i, label })) },
    address: { kind: 'program', part: e.id, bank: e.bank },
    recalls: true,
    loses: { says: `Recalling a preset sets ${e.label}'s ${presetIds(e.id).length} preset controls; what they were set to stays only in a snapshot or a preset kept here.` },
    seen: `${MICROCELL_DOC}: bank ${e.bank}, ${e.factory.length} factory presets, read-only`,
  }));
  // a device without snapshots (companion) has no snapshot to recall
  return [...(m.snapshots.slots ? [snapshot] : []), ...presets, ...controls];
}
