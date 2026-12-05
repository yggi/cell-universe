/**
 * A table of a device's parameters as a panel (decision 021): one tab for each section, a knob for each parameter (a
 * switch for one of two values), on the channel given. A CC is sent as itself; an NRPN as webmidi sends one, CC 99 and
 * 98 its number, then Data Entry, its 7-bit value in the coarse half (CC 6), so a control's 0 … 1 is `lo` … `hi` there.
 * A control starts at the guide's default, not at what the device holds: nothing is read back, and moving it sends.
 */
import type { Binding, Panel, PanelNode } from '@yggi/webmidi/panels';

/** One parameter: CC by its number, or NRPN by `msb:lsb`; its range on the wire; the patch's default (the guide's). */
export interface Parameter {
  readonly name: string;
  readonly cc?: number;
  readonly nrpn?: readonly [number, number];
  readonly lo: number;
  readonly hi: number;
  readonly default: number;
  /** For a choice: what its values are, as the guide's tables name them (in order from `lo`). */
  readonly values?: readonly string[];
  /** Two values, off then on: a switch. */
  readonly toggle?: boolean;
}

export interface Section {
  readonly id: string;
  readonly label: string;
  readonly parameters: readonly Parameter[];
}

/** What a parameter is on the wire. */
export function bindingOf(p: Parameter): Binding {
  if (p.nrpn) return { kind: 'nrpn', number: p.nrpn[0] * 128 + p.nrpn[1], range: [p.lo * 128, p.hi * 128] };
  return { kind: 'cc', number: p.cc!, range: [p.lo, p.hi] };
}

/**
 * A parameter at a 7-bit value as the device would say it (channel 1–16): its CC, or its NRPN's number then the coarse
 * half of Data Entry. A panel takes these in (webmidi's `PanelRuntime.receive`) to show a value it was told, never sent.
 */
export function messagesOf(p: Parameter, value: number, channel: number): number[][] {
  const status = 0xb0 | ((channel - 1) & 0x0f);
  const v = value & 0x7f;
  if (p.nrpn)
    return [
      [status, 99, p.nrpn[0]],
      [status, 98, p.nrpn[1]],
      [status, 6, v],
    ];
  return [[status, p.cc!, v]];
}

const idOf = (name: string, taken: Set<string>): string => {
  const base =
    name
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .replace(/^(\d)/, '_$1') || 'p';
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}_${n}`;
  taken.add(id);
  return id;
};

/** A section's controls: up to `columns` to a row. */
export function sectionGroup(section: Section, columns = 8): PanelNode {
  const taken = new Set<string>();
  return {
    group: section.id,
    label: section.label,
    columns: Math.min(columns, section.parameters.length),
    children: section.parameters.map((p) => ({
      type: p.toggle ? 'switch' : 'knob',
      id: idOf(p.name, taken),
      label: p.name,
      value: p.hi === p.lo ? 0 : (p.default - p.lo) / (p.hi - p.lo),
      bind: [bindingOf(p)],
    })),
  };
}

/** A panel of sections, a tab each, on one channel (1–16). */
export function parameterPanel(id: string, name: string, channel: number, sections: readonly Section[], columns = 8): Panel {
  return {
    id,
    name,
    channel,
    children: [{ group: 'sections', tabs: true, children: sections.map((s) => sectionGroup(s, columns)) }],
  };
}
