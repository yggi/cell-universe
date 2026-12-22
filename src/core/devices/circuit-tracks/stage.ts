// The Circuit Tracks' inside as a stage (decision 196): its sequencer and its MIDI in into five parts, each on its
// channel; its synths and drums its own, its MIDI tracks played outside it and heard back on Inputs 1 and 2; its mixer,
// the one reverb and the one delay every strip sends to, and the master filter. Read, not run.
import { inp, outp, streamKey, type DeviceStage, type StagePart, type StageStrip } from '../sdk';
import { GUIDE } from './jacks';

const SOURCES = ['sequencer', 'midi'] as const;
const sends = (of: string) => ({ reverb: `project.reverb.${of} send`, delay: `project.delay.${of} send` });
const synth = (n: 1 | 2): StagePart => ({
  id: `synth${n}`,
  label: `Synth ${n}`,
  from: SOURCES,
  channel: { part: `synth${n}` },
  plays: { kind: 'own', label: `Synth ${n}`, sub: 'patch', program: { parameter: `synth${n}.patch` } },
  strips: [{ label: `Synth ${n}`, level: `project.mix.Synth ${n} level`, pan: `project.mix.Synth ${n} pan`, sends: sends(`Synth ${n}`) }],
});
const midi = (n: 1 | 2): StagePart => ({
  id: `midi${n}`,
  label: `MIDI ${n}`,
  from: SOURCES,
  channel: { part: `midi${n}` },
  plays: {
    kind: 'outside',
    out: streamKey('midi-out', outp('midi')),
    back: streamKey('inputs', inp('audio')),
    channel: n,
    seen: `${GUIDE}: Inputs 1 and 2 "can be mixed with the internally-generated sounds"`,
  },
  // (its level, pan and sends are there, but the guide names no channel for their controls: `leftOut` in remote.ts)
  strips: [{ label: `MIDI ${n} (Input ${n})` }],
});
const drum = (n: number): StageStrip => ({ label: `Drum ${n}`, level: `drums.drum${n}.level`, pan: `drums.drum${n}.pan`, sends: sends(`Drum ${n}`) });

export const CIRCUIT_TRACKS_STAGE: DeviceStage = {
  sources: [
    { id: 'sequencer', label: 'Its sequencer', sub: 'the project playing' },
    { id: 'midi', label: 'MIDI in', sub: 'USB, MIDI In', streams: [streamKey('usb', inp('midi')), streamKey('midi-in', inp('midi'))] },
  ],
  parts: [
    synth(1),
    synth(2),
    midi(1),
    midi(2),
    {
      id: 'drums',
      label: 'Drums',
      from: SOURCES,
      channel: { part: 'drums' },
      plays: { kind: 'own', label: 'Drums 1 to 4', sub: 'a sample each' },
      strips: [1, 2, 3, 4].map(drum),
    },
  ],
  sends: [
    { id: 'reverb', label: 'Reverb', parameters: ['project.reverb.Type', 'project.reverb.Decay', 'project.reverb.Damping'] },
    { id: 'delay', label: 'Delay', parameters: ['project.delay.Time', 'project.delay.Time sync', 'project.delay.Feedback', 'project.delay.Width'] },
  ],
  main: [{ id: 'filter', label: 'Master filter', sub: 'frequency, resonance', parameters: ['project.master.Frequency', 'project.master.Resonance'] }],
  to: ['outputs', 'headphones'].map((j) => streamKey(j, outp('audio'))),
  seen: 'Novation\'s Circuit Tracks User Guide v3, "Mixer", pp. 88-89, and its Programmer\'s Reference Guide v3, pp. 10-12: one reverb and one delay on the project, a send a track; where they come back, before or after the master filter, is not said there. Read, not run',
  mixer: 'Novation\'s Circuit Tracks User Guide v3, "Mixer", pp. 88-89: eight tracks, each its level and pan; read, not run',
};
