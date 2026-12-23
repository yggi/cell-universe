// The NTS-1 mkII's inside as a stage (decision 196): its keys and its MIDI in into its one voice, its audio in joining it
// before the modulation effect, as the unit ships; then its modulation, its delay and its reverb in turn, and its master
// volume. From Korg's Owner's Manual E2 (read 2026-12-23) and MIDI Implementation 1.00; not yet seen on hardware.
import { inp, outp, streamKey, type DeviceStage } from '../sdk';
import { NTS_1_MANUAL, NTS_1_MIDI, NTS_1_PART } from './parameters';

const MANUAL = `Korg's ${NTS_1_MANUAL}`;

export const NTS_1_STAGE: DeviceStage = {
  sources: [
    { id: 'keys', label: 'Its keys', sub: 'its arpeggiator, its sequencer' },
    { id: 'midi', label: 'MIDI in', sub: 'USB, MIDI In', streams: [streamKey('usb', inp('midi')), streamKey('midi-in', inp('midi'))] },
  ],
  parts: [
    {
      id: 'voice',
      label: 'Voice',
      from: ['keys', 'midi'],
      channel: { part: NTS_1_PART.id },
      plays: { kind: 'own', label: 'Its voice', sub: 'oscillator', program: { parameter: 'osc.type' } },
      strips: [{ label: 'Voice', said: 'all of it' }],
    },
    {
      id: 'input',
      label: 'Audio In',
      from: [],
      // (every setting of the route reaches the output, each past less of the chain, so it passes whatever the unit is set to)
      plays: {
        kind: 'input',
        stream: streamKey('audio-in', inp('audio')),
        seen: `${MANUAL}, global parameters: "Input route" sets the routing for AUDIO IN, 0 OSC mod to 7 after master (3, before mod, by default); not heard on hardware`,
      },
      strips: [{ label: 'Audio In', said: 'by Input Gain' }],
    },
  ],
  join: {
    title: 'Input route',
    says: 'Where its audio in joins its voice is a global setting, Input route, which no message tells: before Mod as it ships, and drawn so. How loud it comes in is another, Input Gain, −6 dB as it ships.',
  },
  main: [
    { id: 'mod', label: 'Mod FX', type: 'mod.type', parameters: ['mod.type', 'mod.a', 'mod.b'] },
    { id: 'delay', label: 'Delay', type: 'delay.type', parameters: ['delay.type', 'delay.a', 'delay.b', 'delay.mix'] },
    { id: 'reverb', label: 'Reverb', type: 'reverb.type', parameters: ['reverb.type', 'reverb.a', 'reverb.b', 'reverb.mix'] },
    { id: 'master', label: 'Master volume', sub: 'level', parameters: ['master.master-volume'] },
  ],
  to: [streamKey('audio-out', outp('audio'))],
  seen: `${MANUAL}, p. 25, its Input route's places in order: OSC mod, before filter, before EG, before mod, before delay, before reverb, before master, after master; ${NTS_1_MIDI}, 2-1, what sets each. Read, not run`,
};
