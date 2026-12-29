// The EP-133's inside as a graph (decision 207): its sequencer, its own pads and its MIDI in into its four groups, told
// apart by note on its one channel; its input beside them; the one effect chosen that all of them send to; the
// compressor the whole mix passes. From TE's guide (teenage.engineering/guides/ep-133, os 2.5, read 2026-12-23), not run.
import { channelRouter, effectNode, notes, SOUND, type DeviceGraph } from '../sdk';
import { EP133_GROUP_NOTES, EP133_GROUPS } from './face';

const GUIDE = "TE's EP-133 guide";

/** Its groups of twelve pads, by their voices' ids. A fader's level and its send to the effect are told by no message (14.5). */
const GROUPS = EP133_GROUPS.map((g) => ({ id: `ep133:${g}`, label: `Group ${g}`, first: EP133_GROUP_NOTES[g] }));

export const EP_133_GRAPH: DeviceGraph = {
  seen: `${GUIDE}, 4.5, 8.3 and 9.4 the fader a group's level; 11 effects, one chosen and every group sent to it, 11.8 and 11.9 the mix through a master compressor; 14.1, 14.2 and 14.5 its notes and controls. What leaves by USB is not said there. Read, not run`,
  read: {
    // (whether it is heard dry as well isn't said, so only its way through the effect is)
    '#input': { by: 'fx', seen: `${GUIDE}, 11 effects and 11.8 live input fx: the input jack sent to the chosen fx by knob Y in main mode; read, not run` },
  },
  nodes: [
    channelRouter(
      GROUPS.map(({ id, label, first }) => ({ id, label, out: [notes], cells: { channel: 'ep133' }, says: `notes ${first}–${first + 11}` })),
      { title: 'Groups', says: 'Each note goes to a pad of the group its number is in, all on the one channel; in keys mode every note plays the sound chosen on it.' },
    ),
    { id: 'sequencer', title: 'Its pads and sequencer', role: 'sequencer', rows: GROUPS.map(({ id, label }) => ({ id, label, out: [notes] })) },
    {
      id: 'voices',
      title: 'Voices',
      role: 'instrument',
      columns: [{ id: 'program', label: 'Program', is: 'patch' }],
      says: 'Each pad’s sound, level and pan are set on the device, in sound edit.',
      rows: GROUPS.map(({ id, label }) => ({ id, label, in: [notes], out: SOUND })),
    },
    {
      id: 'mixer',
      title: 'Mixer',
      role: 'mixer',
      columns: [
        { id: 'level', label: 'Level', is: 'level' },
        { id: 'fx', label: 'FX', is: 'amount' },
      ],
      rows: [
        ...GROUPS.map(({ id, label }) => ({ id, label, in: SOUND, says: 'by its fader' })),
        { id: 'input', label: 'Input', in: SOUND, says: 'by knob X in main mode' },
        { id: 'main', label: 'Main', out: SOUND },
        { id: 'fx', label: 'FX', out: SOUND },
      ],
    },
    effectNode('fx', 'FX', ['fx-x', 'fx-y'], { now: 'one of six, chosen on it' }),
    effectNode('compressor', 'Master compressor', [], {
      now: 'drive, speed',
      says: 'Set on the device: SHIFT and FX, then drive on knob X and speed on knob Y. No message sets it.',
    }),
  ],
  wires: [
    '#usb/midi, #midi-in > channels/midi',
    'sequencer, channels > voices',
    'voices > mixer',
    '#input > mixer/input',
    'mixer/fx > fx/audio',
    'mixer/main > compressor/audio',
    'compressor/audio > #output',
  ],
};
