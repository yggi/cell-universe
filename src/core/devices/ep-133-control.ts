/**
 * The EP-133's remote control (decision 020), built here: KO-Multitool has no remote control (its `src/views/PadGrid.svelte`
 * @ 8b4b49e is a read-only view of the pads), so nothing of it is lifted; the pads' physical order is ep133-sysex's
 * (`padLabel`, at its tag v0.3.0), the order that PadGrid draws. Every message is from Teenage Engineering's EP-133
 * K.O. II online guide, section 14 "system" (teenage.engineering/guides/ep-133/system, read 2026-12-05), not yet run here:
 *
 * - 14.1, the MIDI implementation chart: basic channel 1 by default, 1–16; notes 36–47 group A, 48–59 B, 60–71 C, 72–83 D.
 * - 14.2, the MIDI note map: within a group, from its lowest note, the pads `.`, `0`, `ENTER`, `1` … `9`.
 * - 14.5, the MIDI CC map: CC 1 vibrato and CC 64 the sustain pedal, each 1–127 as the map writes it.
 */
import { padLabel, padNum } from '@yggi/ep133-sysex';
import type { Panel, PanelNode } from '@yggi/webmidi/panels';
import { channelsOf, type MoreControl, type RemoteControl } from './remote-control';

const GUIDE = 'Teenage Engineering, EP-133 K.O. II guide, 14 system';

/** Each group's lowest note (14.1). */
export const EP133_GROUP_NOTES = { A: 36, B: 48, C: 60, D: 72 } as const;
/** A pad's note above its group's lowest, by the label printed on it (14.2). */
export const EP133_PAD_OFFSETS: Readonly<Record<string, number>> = { '.': 0, '0': 1, ENTER: 2, '1': 3, '2': 4, '3': 5, '4': 6, '5': 7, '6': 8, '7': 9, '8': 10, '9': 11 };
/** The CCs it takes (14.5): its number, its range as the map writes it. */
export const EP133_CCS = { vibrato: { cc: 1, range: [1, 127] }, sustain: { cc: 64, range: [1, 127] } } as const;

/** The pads as they sit on the device, top row first: 7 8 9 / 4 5 6 / 1 2 3 / . 0 ENTER (ep133-sysex's order). */
export const EP133_PAD_LABELS = Array.from({ length: 12 }, (_, i) => padLabel(padNum(i + 1)));

/**
 * The device's face (webmidi's decision 015): one grid of twelve pads, three to a row and labelled as printed, playing the
 * group chosen, A to D, as the device plays one group at a time; beside it the two CCs. Its colours are the device's
 * grey and orange as it looks, not a vendor's value.
 */
const group = (name: keyof typeof EP133_GROUP_NOTES): PanelNode => ({
  group: name,
  label: name,
  children: [
    {
      type: 'pads',
      id: 'pads',
      label: `Group ${name}`,
      notes: EP133_PAD_LABELS.map((l) => EP133_GROUP_NOTES[name] + EP133_PAD_OFFSETS[l]!),
      labels: EP133_PAD_LABELS,
      columns: 3,
      size: 1.25,
    },
  ],
});

/** What its MIDI offers beyond the pads (decision 021): keys mode's notes, 0–127 (14.1), here C2–C6. */
function more(given: Readonly<Record<string, number>>): MoreControl[] {
  const { ep133 } = channelsOf(EP_133_CONTROL, given);
  return [
    {
      id: 'keys',
      label: `Keys mode · CH ${ep133}`,
      note: 'Notes 0–127 play the sound chosen while the device is in keys mode, a mode set on the device (14.1).',
      panel: { id: 'ep-133-keys', name: 'Keys mode', channel: ep133!, children: [{ type: 'keyboard', id: 'keys', label: 'Keys', low: 36, high: 84 }] },
    },
  ];
}

export const EP_133_CONTROL: RemoteControl = {
  parts: [{ id: 'ep133', label: 'EP-133', channel: 1, channels: [1, 16], seen: `${GUIDE}, 14.1 (the basic channel) and its system settings 111–126` }],
  panel(given): Panel {
    const { ep133 } = channelsOf(EP_133_CONTROL, given);
    return {
      id: 'ep-133-control',
      name: `EP-133 · CH ${ep133}`,
      channel: ep133!,
      children: [
        { group: 'pads', label: 'PADS', tabs: true, tint: '#b9bab5', children: [group('A'), group('B'), group('C'), group('D')] },
        {
          group: 'play',
          label: 'PLAY',
          columns: 1,
          tint: '#b9bab5',
          children: [
            { type: 'knob', id: 'vibrato', label: 'Vibrato', tint: '#ff5a1f', bind: [{ kind: 'cc', number: EP133_CCS.vibrato.cc, range: [...EP133_CCS.vibrato.range] }] },
            { type: 'switch', id: 'sustain', label: 'Sustain', tint: '#ff5a1f', bind: [{ kind: 'cc', number: EP133_CCS.sustain.cc, range: [...EP133_CCS.sustain.range] }] },
          ],
        },
      ],
    };
  },
  more,
  leftOut: [
    {
      what: 'CC 12 and 13, the FX parameters (knob X and Y, 14.5)',
      why: 'the device keeps its edits (the guide’s lock mode, 14.3, is what makes them reset), so moving them would store a change: decision 020 sends nothing that stores',
    },
    {
      what: 'Program change and bank select (14.1: "use bank select to reach all sounds 1-999")',
      why: 'what they change is not documented beyond that line, and a sound chosen may be kept in the project',
    },
    { what: 'A pad’s own channel (sound edit’s MIDI page, 8.2.5)', why: 'set on the device per pad; the remote control plays on the one channel set here' },
  ],
  sources: [`${GUIDE} (teenage.engineering/guides/ep-133/system)`, 'Teenage Engineering, EP-133 K.O. II guide, 8.2.5 midi (teenage.engineering/guides/ep-133/modes)'],
};
