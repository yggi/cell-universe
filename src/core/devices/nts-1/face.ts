/**
 * The NTS-1 mkII's face, as data (decision 047). Positions are the Owner's Manual E2's front panel (its Features: the display,
 * the TYPE, A and B knobs, the OSC, FILTER, EG, MOD, DELAY and REVERB buttons, SEQ and ARP, the multi-touch keyboard, and
 * VOLUME) [read 2026-12-09]. The unit's three knobs each mean what the button lit makes them, and no message reaches the
 * buttons: so a button that has a section of CCs (MIDI implementation 1.00, 2-1) chooses it, and the section's own knobs
 * (each its CC, and the TYPE a knob over the spans its choices fall in) stand where the unit's three do; SEQ has none
 * and is drawn idle. VOLUME is its master CC 7. The keyboard is the unit's nine keys' strip, notes on its channel.
 * Its colours are the kit's dark case and pale buttons, as it looks, not a vendor's value.
 */
import type { Panel } from '@yggi/webmidi/panels';
import type { DeviceFace } from '../device-face';
import { sectionGroup } from '../parameter-panel';
import { NTS_1_SECTIONS } from './parameters';

/** The buttons that choose a section, in the order the unit prints them: MODE's, then FX's, then ARP. */
const CHOSEN = ['osc', 'filter', 'eg', 'mod', 'delay', 'reverb', 'arp'] as const;
const LABELS: Readonly<Record<(typeof CHOSEN)[number], string>> = { osc: 'OSC', filter: 'FILTER', eg: 'EG', mod: 'MOD', delay: 'DELAY', reverb: 'REVERB', arp: 'ARP' };

const section = (id: string) => NTS_1_SECTIONS.find((s) => s.id === id)!;

const panelOf = (id: string, channel: number, node: Panel['children'][number]): Panel => ({ id: `nts-1-${id}`, name: 'NTS-1 digital kit mkII', channel, children: [node] });

/** The face as the unit stands: the display, the chosen section's knobs and VOLUME, then its keys' strip below. */
export function nts1Face(channel: number): DeviceFace {
  return {
    choices: CHOSEN.map((id) => ({ id, label: LABELS[id], title: `${section(id).label}, channel ${channel}` })),
    chosen: 'osc',
    columns: ['auto', 1, 'auto'],
    areas: ['screen screen screen', 'buttons knobs volume', 'keys keys keys'],
    cells: {
      screen: { kind: 'screen' },
      buttons: { kind: 'keys', keys: [...CHOSEN.map((id) => ({ choice: id })), { label: 'SEQ' }], columns: 4 },
      knobs: { kind: 'part', part: '{choice}-knobs' },
      volume: { kind: 'part', part: 'volume' },
      keys: { kind: 'part', part: 'keys' },
    },
    parts: {
      ...Object.fromEntries(CHOSEN.map((id) => [`${id}-knobs`, panelOf(`${id}-knobs`, channel, sectionGroup(section(id), 5))] as const)),
      volume: panelOf('volume', channel, sectionGroup(section('master'), 1)),
      keys: panelOf('keys', channel, { type: 'keyboard', id: 'keys', label: 'Keys', low: 48, high: 72 }),
    },
    look: { face: '#202124', key: '#c8ccd2', ink: '#e4e6ea', line: '#4a4d54' },
  };
}
