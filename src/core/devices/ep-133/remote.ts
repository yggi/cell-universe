/**
 * The EP-133's remote control (decisions 020 and 047), built here: KO-Multitool has no remote control (its `src/views/PadGrid.svelte`
 * @ 8b4b49e is a read-only view of the pads), so nothing of it is lifted; the pads' physical order is ep133-sysex's
 * (`padLabel`, at its tag v0.3.0), the order that PadGrid draws. Every message is from Teenage Engineering's EP-133
 * K.O. II online guide, section 14 "system" (teenage.engineering/guides/ep-133/system, read 2026-12-05), not yet run here:
 *
 * - 14.1, the MIDI implementation chart: basic channel 1 by default, 1–16; notes 36–47 group A, 48–59 B, 60–71 C, 72–83 D.
 * - 14.2, the MIDI note map: within a group, from its lowest note, the pads `.`, `0`, `ENTER`, `1` … `9`.
 * - 14.5, the MIDI CC map: CC 1 vibrato, CC 12 and 13 the FX parameter (knobs X and Y, asked first: decision 022) and
 *   CC 64 the sustain pedal, each 1–127 as the map writes it.
 */
import type { NamedControl } from '../../midi/controls';
import { channelsOf, type MoreControl, type RemoteControl } from '../remote-control';
import type { DeviceVoice } from '../voices';
import { EP133_CCS, EP133_GROUP_NOTES, EP133_GROUPS, EP133_PAD_OFFSETS, ep133Face, ep133Panel } from './face';

const GUIDE = 'Teenage Engineering, EP-133 K.O. II guide, 14 system';

/** What its MIDI offers beyond the pads (decision 021): vibrato and the sustain pedal (14.5), keys mode's notes, 0–127 (14.1), here C3–C5. */
function more(given: Readonly<Record<string, number>>): MoreControl[] {
  const { ep133 } = channelsOf(EP_133_CONTROL, given);
  return [
    {
      id: 'play',
      label: `Vibrato and sustain · CH ${ep133}`,
      note: 'CC 1 vibrato and CC 64 the sustain pedal for key and legato voices, each 1–127 (14.5): no control of the device sends them.',
      panel: {
        id: 'ep-133-play',
        name: 'Vibrato and sustain',
        channel: ep133!,
        children: [
          { type: 'knob', id: 'vibrato', label: 'Vibrato', bind: [{ kind: 'cc', number: EP133_CCS.vibrato.cc, range: [...EP133_CCS.vibrato.range] }] },
          { type: 'switch', id: 'sustain', label: 'Sustain', bind: [{ kind: 'cc', number: EP133_CCS.sustain.cc, range: [...EP133_CCS.sustain.range] }] },
        ],
      },
    },
    {
      id: 'keys',
      label: `Keys mode · CH ${ep133}`,
      note: 'Notes 0–127 play the sound chosen while the device is in keys mode, a mode set on the device (14.1); here two octaves from C3.',
      panel: { id: 'ep-133-keys', name: 'Keys mode', channel: ep133!, children: [{ type: 'keyboard', id: 'keys', label: 'Keys', low: 48, high: 72 }] },
    },
  ];
}

/**
 * Where it plays a score (decision 068), all on its one channel (14.1): each group's twelve pads as drums, a General MIDI
 * drum note on the pad at its place in the octave from 36 (14.2's order: `.`, `0`, `ENTER`, `1` … `9`), which is
 * group A's own notes as they are; and keys mode's notes as written, the sound chosen on the device.
 */
function voices(given: Readonly<Record<string, number>>): DeviceVoice[] {
  const { ep133 } = channelsOf(EP_133_CONTROL, given);
  const channel = ep133!;
  const labels = Object.entries(EP133_PAD_OFFSETS).sort((a, b) => a[1] - b[1]);
  return [
    ...EP133_GROUPS.map((g): DeviceVoice => ({
      id: `ep133:${g}`,
      label: `Group ${g}`,
      part: 'ep133',
      channel,
      role: 'drums',
      about: `group ${g}'s twelve pads, notes ${EP133_GROUP_NOTES[g]}–${EP133_GROUP_NOTES[g] + 11}: a drum note on the pad at its place from 36`,
      seen: `${GUIDE}, 14.1 and 14.2`,
      drum: (key) => EP133_GROUP_NOTES[g] + ((((key - 36) % 12) + 12) % 12),
      pads: labels.map(([label, off]) => ({ key: EP133_GROUP_NOTES[g] + off, label })),
    })),
    {
      id: 'ep133:keys',
      label: 'Keys',
      part: 'ep133',
      channel,
      role: 'pitched',
      about: 'the sound chosen while the device is in keys mode, a mode set on the device',
      seen: `${GUIDE}, 14.1`,
    },
  ];
}

export const EP_133_CONTROL: RemoteControl = {
  voices,
  parts: [{ id: 'ep133', label: 'EP-133', channel: 1, channels: [1, 16], seen: `${GUIDE}, 14.1 (the basic channel) and its system settings 111–126` }],
  controls(given) {
    const { ep133 } = channelsOf(EP_133_CONTROL, given);
    const channel = ep133!;
    const cc = (name: string, number: number): NamedControl => ({ name, part: 'EP-133', channel, kind: 'cc', number, source: 'driver' });
    return [
      cc('Vibrato', EP133_CCS.vibrato.cc),
      cc('FX knob X', EP133_CCS.x.cc),
      cc('FX knob Y', EP133_CCS.y.cc),
      cc('Sustain', EP133_CCS.sustain.cc),
      ...Object.entries(EP133_GROUP_NOTES).flatMap(([g, low]) =>
        Object.entries(EP133_PAD_OFFSETS).map(([pad, off]): NamedControl => ({
          name: `Pad ${g} ${pad}`,
          part: `Group ${g}`,
          channel,
          kind: 'note',
          number: low + off,
          source: 'driver',
        })),
      ),
    ];
  },
  panel: (given) => ep133Panel(channelsOf(EP_133_CONTROL, given).ep133!),
  face: (given) => ep133Face(channelsOf(EP_133_CONTROL, given).ep133!),
  more,
  impacts(given) {
    const { ep133 } = channelsOf(EP_133_CONTROL, given);
    const status = 0xb0 | (ep133! - 1);
    return [
      {
        id: 'ep-133-fx',
        impact: 'persistent',
        says: 'Turning X or Y changes the FX setting the EP-133 keeps in its project. It appears to save it on its own (its guide, 14.3), so this can’t be undone from here.',
        matches: (d) => d[0] === status && (d[1] === EP133_CCS.x.cc || d[1] === EP133_CCS.y.cc),
      },
    ];
  },
  leftOut: [
    {
      what: 'Program change and bank select (14.1: "use bank select to reach all sounds 1-999")',
      why: 'which sound a bank and a program reach, and what the choice replaces, is not documented beyond that line: untried behaviour stays off until it is verified on the device (decision 022)',
    },
    { what: 'A pad’s own channel (sound edit’s MIDI page, 8.2.5)', why: 'set on the device per pad; the remote control plays on the one channel set here' },
  ],
  sources: [`${GUIDE} (teenage.engineering/guides/ep-133/system)`, 'Teenage Engineering, EP-133 K.O. II guide, 8.2.5 midi (teenage.engineering/guides/ep-133/modes)'],
};
