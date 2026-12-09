// What the mockups draw (2026-12-09): the owner's four devices, each with its roles as its driver holds them or as the
// owner said them (decision 102, `src/core/devices/roles.test.ts`), two quick actions a role, and the tools of its
// control page. Each action says whether it is built (its id in the app), built elsewhere and to be reached from here,
// or new; each gap is a note the proposal keeps. Patch rows are illustrative, as a library might hold them.
import { driverOf, rolesOf, type Role } from '../../src/core';
import type { DoGroup } from '../../src/app/contrib/types';
import type { IconName } from '../../src/app/icons';

/** How far an action is from being there: built and on the device's page, built but elsewhere, or not built. */
export type Built = 'built' | 'elsewhere' | 'new';

export interface Quick {
  readonly label: string;
  readonly icon: IconName;
  /** When it is safe (decision 091's groups). */
  readonly safety: DoGroup;
  readonly built: Built;
  /** Where it is now, or what it needs. */
  readonly note: string;
}

export interface Tool {
  readonly id: string;
  readonly label: string;
  /** The roles it serves. */
  readonly roles: readonly Role[];
  readonly built: Built;
}

export interface Mock {
  readonly id: string;
  readonly driver: string;
  readonly title: string;
  readonly port: string;
  readonly firmware: string;
  /** The roles the owner said and the driver doesn't show (decision 102 §4). */
  readonly said: readonly Role[];
  readonly quick: Readonly<Partial<Record<Role, readonly [Quick, Quick]>>>;
  readonly tools: readonly Tool[];
  /** Its voices to play from its page, where it is an instrument. */
  readonly voices: readonly string[];
  /** Its history's last change and its sides counted, in a line each (illustrative). */
  readonly last: readonly [string, string];
}

const learn: Quick = { label: 'Learn a knob', icon: 'link', safety: 'control', built: 'elsewhere', note: 'knob-learn (decisions 115, 129): from a setup’s controls today' };
const log: Quick = { label: 'MIDI log', icon: 'log', safety: 'manage', built: 'built', note: 'device-log' };
const through: Quick = { label: 'Play through it', icon: 'play', safety: 'control', built: 'built', note: 'play-through' };
const lead: Quick = { label: 'Lead its clock', icon: 'clock', safety: 'control', built: 'elsewhere', note: 'decision 095: from the setup graph and the MIDI tab' };
const run: Quick = { label: 'Start · Stop', icon: 'play', safety: 'control', built: 'elsewhere', note: 'the clock’s run (decision 080), from the graph’s foot' };

export const MOCKS: readonly Mock[] = [
  {
    id: 'ct',
    last: ['Synth 2 holds “Glass Pad”, was “Initial” · 14:02', 'On it 2 synths · For it 3 pages · 0 of 2 documents kept'],
    driver: 'circuit-tracks',
    title: 'Circuit Tracks',
    port: 'Circuit Tracks MIDI',
    firmware: '1.2 assumed',
    said: ['mixer'],
    voices: ['Synth 1', 'Synth 2', 'MIDI 1', 'MIDI 2'],
    quick: {
      synthesizer: [
        { label: 'Play Synth 1', icon: 'play', safety: 'control', built: 'new', note: 'a device voice as a playable (decision 123), keys on its channel' },
        { label: 'Load a patch', icon: 'import', safety: 'edit', built: 'elsewhere', note: 'ct-load-1/2 on a patch’s page; here from the patches list' },
      ],
      sampler: [
        { label: 'Audition', icon: 'play', safety: 'control', built: 'built', note: 'ct-audition' },
        { label: 'Compose a pack', icon: 'compose', safety: 'edit', built: 'built', note: 'compose (decision 093)' },
      ],
      sequencer: [run, lead],
      effect: [through, { label: 'Reverb · delay', icon: 'gain', safety: 'control', built: 'new', note: 'its FX sends as a face part; CCs in the Programmer’s Reference' }],
      mixer: [
        { label: 'Track levels', icon: 'gain', safety: 'control', built: 'new', note: 'its eight tracks’ levels and mutes, CCs documented; no driver fact for the mix (102 §4)' },
        { label: 'Mute a track', icon: 'stop', safety: 'control', built: 'new', note: 'as above' },
      ],
      control: [learn, log],
    },
    tools: [
      { id: 'face', label: 'Face', roles: ['synthesizer', 'sampler', 'control'], built: 'built' },
      { id: 'patches', label: 'Patches', roles: ['synthesizer'], built: 'new' },
      { id: 'editor', label: 'Patch editor', roles: ['synthesizer'], built: 'built' },
      { id: 'pads', label: 'Pads', roles: ['sampler'], built: 'built' },
      { id: 'mixer', label: 'Mixer', roles: ['mixer', 'effect'], built: 'new' },
      { id: 'clock', label: 'Clock', roles: ['sequencer'], built: 'elsewhere' },
    ],
  },
  {
    id: 'ep',
    last: ['Pad A 0 holds “kick”, was empty · 13:40', 'On it 1 sample · For it 1 page · 0 of 2 documents kept'],
    driver: 'ep-133',
    title: 'EP-133 K.O. II',
    port: 'EP-133',
    firmware: 'OS 2.5 read',
    said: ['effect'],
    voices: ['Group A', 'Group B', 'Group C', 'Group D'],
    quick: {
      sampler: [
        { label: 'Play a pad', icon: 'play', safety: 'control', built: 'built', note: 'its face’s pads, a slot played on its speaker' },
        { label: 'Pull samples', icon: 'import', safety: 'manage', built: 'built', note: 'pull' },
      ],
      sequencer: [run, lead],
      effect: [through, { label: 'Its FX', icon: 'gain', safety: 'control', built: 'new', note: 'its input’s passage through its FX is not declared (102 §4)' }],
      interface: [
        { label: 'Record from it', icon: 'record', safety: 'edit', built: 'built', note: 'record-from' },
        { label: 'Hear its USB audio', icon: 'speaker', safety: 'manage', built: 'elsewhere', note: 'the hearing check (decision 101 §1), in Checks' },
      ],
      control: [learn, log],
    },
    tools: [
      { id: 'face', label: 'Face', roles: ['sampler', 'control'], built: 'built' },
      { id: 'pads', label: 'Pads', roles: ['sampler'], built: 'built' },
      { id: 'samples', label: 'Samples', roles: ['sampler'], built: 'built' },
      { id: 'audio', label: 'Audio', roles: ['interface', 'effect'], built: 'elsewhere' },
      { id: 'clock', label: 'Clock', roles: ['sequencer'], built: 'elsewhere' },
    ],
  },
  {
    id: 'l6',
    last: ['CH 3 level 96, was 64 · 12:15', 'On it 2 scenes · For it 1 preset · 1 of 2 documents kept'],
    driver: 'zoom-livetrak-l6max',
    title: 'LiveTrak L6max',
    port: 'L6max Mixer Control Port',
    firmware: '1.10 announced, unread',
    said: ['effect', 'recorder'],
    voices: [],
    quick: {
      effect: [{ label: 'EFX type · send', icon: 'gain', safety: 'control', built: 'built', note: 'in its mixer, followed (decision 055)' }, through],
      mixer: [
        { label: 'Mixer', icon: 'gain', safety: 'control', built: 'built', note: 'livetrak-mixer' },
        { label: 'Recall a scene', icon: 'sync', safety: 'control', built: 'built', note: 'livetrak-preset and scenes (decision 056)' },
      ],
      interface: [
        { label: 'Record its channels', icon: 'record', safety: 'edit', built: 'built', note: 'record-from, in the background (decision 088)' },
        { label: 'What this computer hears', icon: 'speaker', safety: 'manage', built: 'elsewhere', note: 'the hearing check, in Checks' },
      ],
      recorder: [
        { label: 'Import from its card', icon: 'import', safety: 'edit', built: 'elsewhere', note: 'Import’s multitrack (decision 084)' },
        { label: 'Arm · record', icon: 'record', safety: 'control', built: 'new', note: 'not documented over MIDI: waits for a vendor source (decision 004)' },
      ],
      control: [learn, log],
    },
    tools: [
      { id: 'mixer', label: 'Mixer', roles: ['mixer'], built: 'built' },
      { id: 'efx', label: 'Effect', roles: ['effect'], built: 'built' },
      { id: 'scenes', label: 'Scenes · presets', roles: ['mixer'], built: 'built' },
      { id: 'recording', label: 'Recording', roles: ['interface', 'recorder'], built: 'elsewhere' },
    ],
  },
  {
    id: 'nts',
    last: ['Firmware 1.3 read, was unknown · 11:02', 'For it 0 pages · 0 of 1 documents kept'],
    driver: 'nts-1-mk2',
    title: 'NTS-1 digital kit mkII',
    port: 'NTS-1 digital kit mkII MIDI 2',
    firmware: '1.3 read',
    said: [],
    voices: ['Synth'],
    quick: {
      synthesizer: [
        { label: 'Play it', icon: 'play', safety: 'control', built: 'new', note: 'its voice as a playable (decision 123)' },
        { label: 'Audition', icon: 'play', safety: 'control', built: 'built', note: 'audition' },
      ],
      sequencer: [{ label: 'Arp on · off', icon: 'play', safety: 'control', built: 'elsewhere', note: 'its face’s arpeggiator part' }, lead],
      effect: [through, { label: 'Mod · delay · reverb', icon: 'gain', safety: 'control', built: 'elsewhere', note: 'its face’s effect parts' }],
      control: [learn, log],
    },
    tools: [
      { id: 'face', label: 'Face', roles: ['synthesizer', 'effect', 'control'], built: 'built' },
      { id: 'clock', label: 'Clock', roles: ['sequencer'], built: 'elsewhere' },
    ],
  },
];

/** A mock's roles as the app would hold them: its driver's, then the owner's word. */
export const rolesFor = (m: Mock) => rolesOf(driverOf(m.driver), m.said);
