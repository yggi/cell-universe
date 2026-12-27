// The Circuit Tracks' inside as a graph (decision 207). One sequencer with one transport and eight tracks (the owner,
// 2026-12-25): four of many notes, two of them its synths' and two its MIDI tracks', and four of one sample a step, a drum
// each, each track with a length and a rate of its own. What comes in on MIDI is taken apart by channel: a channel for each of
// the first four and one for all four drums, by note, settable on the device; the project's own channel sets its mix and
// its effects. Its mixer has eight rows, with the reverb, the delay and the master filter inside it. Facts as its stage has
// them (stage.ts); its sidechain, which that had no place for, beside them. Read, not run; how it routes MIDI is only
// drawn as far as its guides say it.
import { audio, clock, midi, notes, type Column, type Graph, type GraphNode, type Row } from '../sdk';
import { CIRCUIT_DRUM_NOTES } from './face';

const SOUND = [audio()];
const TRACKS = [
  { id: 'synth1', label: 'Synth 1' },
  { id: 'synth2', label: 'Synth 2' },
  { id: 'midi1', label: 'MIDI 1' },
  { id: 'midi2', label: 'MIDI 2' },
] as const;
const DRUMS = [1, 2, 3, 4].map((n) => ({ id: `drum${n}`, label: `Drum ${n}` }));
const DRUM_SOUND = ['pitch', 'decay', 'distortion', 'eq'];
const sends = (label: string) => ({ reverb: `project.reverb.${label} send`, delay: `project.delay.${label} send` });

const COLUMNS: readonly Column[] = [
  { id: 'level', label: 'Level', is: 'level' },
  { id: 'pan', label: 'Pan', is: 'pan' },
  { id: 'duck', label: 'Ducked by', is: 'choice' },
  { id: 'reverb', label: 'Reverb', is: 'amount' },
  { id: 'delay', label: 'Delay', is: 'amount' },
];
const STRIPS: readonly Row[] = [
  ...TRACKS.slice(0, 2).map(({ id, label }) => ({
    id,
    label,
    in: SOUND,
    cells: { level: `project.mix.${label} level`, pan: `project.mix.${label} pan`, duck: `project.sidechain.${label} source`, ...sends(label) },
  })),
  // (a level, a pan and sends of their own, but the guide names no channel for their controls: `leftOut` in remote.ts)
  ...[1, 2].map((n) => ({ id: `midi${n}`, label: `MIDI ${n} (Input ${n})`, in: SOUND, says: 'set on the device' })),
  ...DRUMS.map(({ id, label }) => ({ id, label, in: SOUND, cells: { level: `drums.${id}.level`, pan: `drums.${id}.pan`, ...sends(label) } })),
];
const MAIN: Row = { id: 'main', label: 'Main', out: SOUND };

const BUSES = [
  { id: 'main', label: 'Main' },
  { id: 'reverb', label: 'Reverb' },
  { id: 'delay', label: 'Delay' },
];
const effect = (id: string, title: string, parameters: readonly string[]): GraphNode => ({
  id,
  title,
  role: 'effect',
  rows: [{ id: 'audio', label: 'Audio', in: SOUND, out: SOUND }],
  parameters,
});

/** The Mixer opened: its channels onto three buses, two of them through an effect. */
const MIXER: Graph = {
  ports: [...STRIPS, MAIN],
  nodes: [
    { id: 'channels', title: 'Channels', role: 'mixer', columns: COLUMNS, rows: [...STRIPS, ...BUSES.map(({ id, label }) => ({ id, label, out: SOUND }))] },
    effect('reverb', 'Reverb', ['project.reverb.Type', 'project.reverb.Decay', 'project.reverb.Damping']),
    effect('delay', 'Delay', ['project.delay.Time', 'project.delay.Time sync', 'project.delay.Feedback', 'project.delay.Width']),
    { id: 'sum', title: 'Sum', role: 'mixer', rows: [...BUSES.map(({ id, label }) => ({ id, label, in: SOUND })), { id: 'mix', label: 'Mix', out: SOUND }] },
    effect('filter', 'Master filter', ['project.master.Frequency', 'project.master.Resonance']),
  ],
  wires: [
    ...STRIPS.map((r) => `#${r.id} > channels/${r.id}`),
    'channels/main > sum/main',
    'channels/reverb > reverb/audio',
    'channels/delay > delay/audio',
    { wire: 'reverb/audio > sum/reverb', unsure: 'whether it comes back before or after the master filter is not said in its guides' },
    { wire: 'delay/audio > sum/delay', unsure: 'whether it comes back before or after the master filter is not said in its guides' },
    'sum/mix > filter/audio',
    'filter/audio > #main',
  ],
};

/** Its jacks are its ports, put there by the framework (`deviceGraph`). */
export const CIRCUIT_TRACKS_GRAPH: Omit<Graph, 'ports'> = {
  nodes: [
    {
      id: 'channels',
      title: 'Channels',
      role: 'router',
      columns: [{ id: 'channel', label: 'Ch', is: 'channel' }],
      says: 'Each part’s channel is set on the device, in its Setup view; here it is the one said on this device’s page, or as it ships.',
      rows: [
        { id: 'midi', label: 'MIDI', in: [midi()] },
        { id: 'transport', label: 'Clock', out: [clock] },
        ...TRACKS.map((t) => ({ ...t, out: [notes], cells: { channel: t.id } })),
        ...DRUMS.map((d, i) => ({ ...d, out: [notes], cells: { channel: 'drums' }, says: `note ${CIRCUIT_DRUM_NOTES[i]}` })),
        { id: 'project', label: 'Project', cells: { channel: 'project' }, says: 'mix, effects' },
      ],
    },
    {
      id: 'sequencer',
      title: 'Sequencer',
      role: 'sequencer',
      columns: [{ id: 'steps', label: 'Steps', is: 'steps' }],
      says: 'Eight tracks by one transport, each with a length and a rate of its own: four of many notes, and a drum’s one sample a step. Its steps are on its Sequence page.',
      rows: [{ id: 'transport', label: 'Transport', in: [clock], out: [clock] }, ...[...TRACKS, ...DRUMS].map((t) => ({ ...t, in: [notes], out: [notes] }))],
    },
    {
      id: 'synths',
      title: 'Synths',
      role: 'instrument',
      columns: [{ id: 'patch', label: 'Patch', is: 'patch' }],
      rows: TRACKS.slice(0, 2).map((t) => ({ ...t, in: [notes], out: SOUND, cells: { patch: `${t.id}.patch` } })),
    },
    {
      id: 'sampler',
      title: 'Sampler',
      role: 'instrument',
      columns: [{ id: 'sample', label: 'Sample', is: 'sample' }],
      rows: DRUMS.map((d) => ({ ...d, in: [notes], out: SOUND, cells: { sample: `drums.${d.id}.patch` }, parameters: DRUM_SOUND.map((x) => `drums.${d.id}.${x}`) })),
    },
    { id: 'mixer', title: 'Mixer', role: 'mixer', columns: COLUMNS, rows: [...STRIPS, MAIN], graph: MIXER },
  ],
  wires: [
    '#midi-in, #usb/midi > channels/midi',
    'channels > sequencer',
    'sequencer > synths, sampler',
    'sequencer/midi1, sequencer/midi2 > #midi-out',
    'sequencer/transport > #midi-out, #usb/midi, #sync',
    '#inputs/1 > mixer/midi1',
    '#inputs/2 > mixer/midi2',
    'synths, sampler > mixer',
    'mixer/main > #outputs, #headphones',
  ],
};
