// The NTS-1 mkII's inside as a graph (decision 207): its keys and its MIDI in into its one voice, its audio in joining it
// before the modulation effect, as the unit ships; then its modulation, its delay and its reverb in turn, and its master
// volume. From Korg's Owner's Manual E2 (read 2026-12-23) and MIDI Implementation 1.00; not yet seen on hardware.
import { channelRouter, effectNode, notes, SOUND, type DeviceGraph } from '../sdk';
import { NTS_1_MANUAL, NTS_1_MIDI, NTS_1_PART } from './parameters';

const MANUAL = `Korg's ${NTS_1_MANUAL}`;
const VOICE = { id: 'voice', label: 'Voice' };

export const NTS_1_GRAPH: DeviceGraph = {
  seen: `${MANUAL}, p. 25, its Input route's places in order: OSC mod, before filter, before EG, before mod, before delay, before reverb, before master, after master; ${NTS_1_MIDI}, 2-1, what sets each. Read, not run`,
  read: {
    // (every setting of the route reaches the output, each past less of the chain, so it passes whatever the unit is set to)
    '#audio-in': {
      seen: `${MANUAL}, global parameters: "Input route" sets the routing for AUDIO IN, 0 OSC mod to 7 after master (3, before mod, by default); not heard on hardware`,
    },
  },
  nodes: [
    channelRouter([{ ...VOICE, out: [notes], cells: { channel: NTS_1_PART.id } }]),
    { id: 'keys', title: 'Its keys', role: 'sequencer', rows: [{ ...VOICE, out: [notes] }] },
    {
      id: 'voices',
      title: 'Voices',
      role: 'instrument',
      columns: [{ id: 'program', label: 'Program', is: 'patch' }],
      rows: [{ ...VOICE, in: [notes], out: SOUND, cells: { program: 'osc.type' } }],
    },
    {
      id: 'mixer',
      title: 'Input route',
      role: 'mixer',
      columns: [{ id: 'level', label: 'Level', is: 'level' }],
      says: 'Where its audio in joins its voice is a global setting, Input route, which no message tells: before Mod as it ships, and drawn so. How loud it comes in is another, Input Gain, −6 dB as it ships.',
      rows: [
        { ...VOICE, in: SOUND, says: 'all of it' },
        { id: 'input', label: 'Audio In', in: SOUND, says: 'by Input Gain' },
        { id: 'main', label: 'Main', out: SOUND },
      ],
    },
    effectNode('mod', 'Mod FX', ['mod.type', 'mod.a', 'mod.b'], { type: 'mod.type' }),
    effectNode('delay', 'Delay', ['delay.type', 'delay.a', 'delay.b', 'delay.mix'], { type: 'delay.type' }),
    effectNode('reverb', 'Reverb', ['reverb.type', 'reverb.a', 'reverb.b', 'reverb.mix'], { type: 'reverb.type' }),
    effectNode('master', 'Master volume', ['master.master-volume'], { now: 'level' }),
  ],
  wires: [
    '#usb/midi, #midi-in > channels/midi',
    'keys, channels > voices',
    'voices > mixer',
    '#audio-in > mixer/input',
    'mixer/main > mod',
    'mod > delay',
    'delay > reverb',
    'reverb > master',
    'master > #audio-out',
  ],
};
