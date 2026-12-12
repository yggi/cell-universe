// What the tiers' mockups draw (cell-universe#232, 2026-12-12): a device's pages as Overview, Use, Edit and Manage, each
// tier's sub-pages derived from what its driver declares (its roles, its jacks, its tools) so the generic driver gets
// them as the Circuit Tracks does. What is the driver's is read from core; the setup, the history, the patch and
// recording pages and the checks are illustrative, as a library might hold them, and said so here.
import { driverOf, rolesOf, type Role } from '../../src/core';
import type { Jack, PortSignal } from '../../src/core/devices/jacks';
import { toolsOf } from '../../src/core/devices/tools';
import type { IconName } from '../../src/app/icons';
import type { Built } from './data';

export type Tier = 'overview' | 'control' | 'edit' | 'manage';
export const TIER_LABELS: Readonly<Record<Tier, string>> = { overview: 'Overview', control: 'Use', edit: 'Edit', manage: 'Manage' };
export const TIER_ICONS: Readonly<Record<Exclude<Tier, 'overview'>, IconName>> = { control: 'play', edit: 'edit', manage: 'settings' };

/** What a sub-page is drawn from: a role of the device, one of its jacks' signals, a tool its driver declares, or every device's. */
export type From = 'role' | 'jack' | 'driver' | 'every';

export interface Sub {
  readonly id: string;
  readonly label: string;
  readonly from: From;
  /** The role, signal or tool it comes from, in a word. */
  readonly why: string;
  readonly built: Built;
  /** Where it is today, or what it needs. */
  readonly note: string;
}

/** A device as the mockups hold it: its driver, and what a library and a setup say of it (illustrative). */
export interface TierMock {
  readonly id: string;
  readonly driver: string;
  readonly title: string;
  readonly port: string;
  readonly firmware: string;
  /** The setup the app runs on, where one is loaded: its title and the routes touching this device. */
  readonly setup?: { readonly title: string; readonly routes: readonly MockRoute[]; readonly controls: readonly MockControl[] };
  readonly history: readonly { readonly at: string; readonly what: string }[];
  readonly presets: readonly string[];
  readonly checks: readonly { readonly tier: string; readonly ok: boolean | undefined; readonly says: string }[];
}

export interface MockRoute {
  readonly signal: 'midi' | 'audio' | 'clock';
  /** Out of this device or into it. */
  readonly way: 'out' | 'in';
  /** Its own jack, by id, or `port` for a USB MIDI port it speaks by. */
  readonly jack: string;
  readonly other: string;
  readonly otherJack: string;
  readonly cable: string;
  /** A channel, or channels, where it says. */
  readonly channels?: string;
  readonly checked?: boolean;
}

export interface MockControl {
  readonly from: string;
  readonly cc: string;
  readonly to: string;
}

/** A role's sub-page on Use, where acting on it live is the role's (decision 139: macro, preset, state). */
const USE_BY_ROLE: readonly { readonly roles: readonly Role[]; readonly sub: Omit<Sub, 'from' | 'why'> }[] = [
  {
    roles: ['synthesizer', 'sampler', 'effect'],
    sub: {
      id: 'audition',
      label: 'Audition',
      built: 'elsewhere',
      note: 'today a Use tool of some drivers (Audition) and the Play through it action; one sub-page for every instrument and effect',
    },
  },
  {
    roles: ['interface', 'recorder'],
    sub: { id: 'record', label: 'Record', built: 'elsewhere', note: 'record-from (decision 088) and the Record view, reached from here with this device chosen' },
  },
  {
    roles: ['sequencer'],
    sub: {
      id: 'run',
      label: 'Start · stop',
      built: 'elsewhere',
      note: 'the clock’s run (decision 080) from the setup graph’s foot; only what its driver documents (decision 004)',
    },
  },
];

/** A role's sub-page on Edit: what is kept of it, as pages (the issue's Recordings, Samples, Patches). */
/** A role's sub-page on Edit only where its driver can keep what it lists: a patch tool, sample slots, a recorder. */
const EDIT_BY_ROLE: readonly { readonly role: Role; readonly sub: Omit<Sub, 'from' | 'why'>; readonly keeps: (d: NonNullable<ReturnType<typeof driverOf>>) => boolean }[] = [
  {
    role: 'synthesizer',
    sub: { id: 'patches', label: 'Patches', built: 'elsewhere', note: 'the Circuit Tracks’ Patches tool, a Use tool today; its synths’ lanes from On it' },
    keeps: (d) => toolsOf(d).some((t) => t.id === 'patches' || t.id === 'patch-editor'),
  },
  { role: 'sampler', sub: { id: 'samples', label: 'Samples', built: 'elsewhere', note: 'On it’s samples and For it’s packs, one list' }, keeps: (d) => !!d.samples },
  {
    role: 'recorder',
    sub: { id: 'recordings', label: 'Recordings', built: 'new', note: 'recordings made on or from it: a query by `from:` no store answers yet' },
    keeps: (d) => !!d.recorder,
  },
];

const signalsOf = (jacks: readonly Jack[]): Set<PortSignal> => new Set(jacks.flatMap((j) => j.modes.flatMap((m) => m.streams.map((s) => s.signal))));

/** A device's sub-pages by tier, derived from its driver alone: the generic driver's as any other's. */
export function subsOf(m: TierMock): Readonly<Record<Exclude<Tier, 'overview'>, readonly Sub[]>> {
  const driver = driverOf(m.driver);
  const roles = rolesOf(driver, []).map((r) => r.role);
  const tools = toolsOf(driver);
  const signals = signalsOf(driver?.jacks ?? []);
  const midi = signals.has('midi') || !!driver?.ports?.length || !!m.port;
  const audio = signals.has('audio') || roles.some((r) => r === 'interface' || r === 'synthesizer' || r === 'sampler' || r === 'effect');
  const remote = tools.filter((t) => t.group === 'control' && t.id === 'remote');
  // its remote control and its driver's other live tools (the L6max's mixer) first, as today; then what its roles give
  const use: Sub[] = [
    ...remote.map((t): Sub => ({ id: t.id, label: t.label, from: 'driver', why: 'its remote control', built: 'built', note: 'today’s Remote, unchanged' })),
    ...tools
      .filter((t) => t.group === 'control' && t.id !== 'remote' && t.id !== 'patches')
      .map((t): Sub => ({ id: t.id, label: t.label, from: 'driver', why: `its ${t.label.toLowerCase()}`, built: 'built', note: 'its driver’s tool, as today' })),
    ...USE_BY_ROLE.filter((u) => u.roles.some((r) => roles.includes(r))).map((u): Sub => ({ ...u.sub, from: 'role', why: u.roles.filter((r) => roles.includes(r)).join(', ') })),
  ];
  const edit: Sub[] = [
    { id: 'general', label: 'General', from: 'every', why: 'every device', built: 'new', note: 'its checks, history, presets and setups, gathered from On it, For it and Checks' },
    ...(midi
      ? [
          {
            id: 'midi',
            label: 'MIDI',
            from: 'jack',
            why: 'a MIDI jack or port',
            built: 'new',
            note: 'the setup’s MIDI routes, channels and controls for it; Controls folded in',
          } as Sub,
        ]
      : []),
    ...(audio
      ? [{ id: 'audio', label: 'Audio', from: 'jack', why: 'an audio jack', built: 'new', note: 'the setup’s audio routes and channels for it (decision 127)' } as Sub]
      : []),
    ...EDIT_BY_ROLE.filter((e) => roles.includes(e.role) && !!driver && e.keeps(driver)).map((e): Sub => ({ ...e.sub, from: 'role', why: e.role })),
    ...tools
      .filter((t) => t.group === 'edit')
      .map((t): Sub => ({ id: t.id, label: t.label, from: 'driver', why: `its ${t.label.toLowerCase()}`, built: 'built', note: 'its driver’s tool, as today' })),
  ];
  const manage: Sub[] = [
    { id: 'device', label: 'Device', from: 'every', why: 'every device', built: 'elsewhere', note: 'its driver, firmware, Read and delete: Manage and the Overview’s facts today' },
    {
      id: 'probe',
      label: 'Probe',
      from: 'every',
      why: 'every device',
      built: 'elsewhere',
      note: 'the device probe in its parts (decision 139, #242), today a dialog from the head',
    },
    { id: 'log', label: 'MIDI log', from: 'every', why: 'a MIDI port', built: 'built', note: 'device-log' },
    ...tools
      .filter((t) => t.group === 'manage')
      .map((t): Sub => ({ id: t.id, label: t.label, from: 'driver', why: `its ${t.label.toLowerCase()}`, built: 'built', note: 'its driver’s tool, as today' })),
  ];
  return { control: use, edit, manage };
}

/** The routes from an earlier tier's address to its new one: every old address kept as a redirect. */
export const REDIRECTS: readonly (readonly [string, string])[] = [
  ['~do', '~control'],
  ['~on', '~edit/general (its history), or the role’s list: ~edit/patches, ~edit/samples'],
  ['~for', '~edit/general (pages for it)'],
  ['~control/patches', '~edit/patches'],
  ['~edit/controls', '~edit/midi'],
  ['~manage/firmware', '~manage/device'],
];

const ROUTES_CT: readonly MockRoute[] = [
  { signal: 'midi', way: 'in', jack: 'usb', other: 'This computer', otherJack: 'USB', cable: 'USB-C', channels: '1–16', checked: true },
  { signal: 'midi', way: 'out', jack: 'midi-out', other: 'NTS-1 mkII', otherJack: 'MIDI In', cable: 'TRS-A to DIN', channels: '3' },
  { signal: 'clock', way: 'out', jack: 'midi-out', other: 'NTS-1 mkII', otherJack: 'MIDI In', cable: 'TRS-A to DIN' },
  { signal: 'audio', way: 'out', jack: 'outputs', other: 'LiveTrak L6max', otherJack: 'INPUT 5 (L/R)', cable: '2 × ¼″ TS', channels: 'L, R → 5L, 5R', checked: true },
  { signal: 'audio', way: 'in', jack: 'inputs', other: 'NTS-1 mkII', otherJack: 'Out', cable: '⅛″ to 2 × ¼″', channels: 'L, R → In 1, In 2' },
];

export const TIER_MOCKS: readonly TierMock[] = [
  {
    id: 'ct',
    driver: 'circuit-tracks',
    title: 'Circuit Tracks',
    port: 'Circuit Tracks MIDI',
    firmware: '1.2 assumed',
    setup: {
      title: 'Studio desk',
      routes: ROUTES_CT,
      controls: [
        { from: 'Circuit Tracks · Synth 1', cc: 'CC 80 (Macro 1)', to: 'Bass of cells · cutoff' },
        { from: 'Circuit Tracks · Synth 1', cc: 'CC 81 (Macro 2)', to: 'Bass of cells · resonance' },
      ],
    },
    history: [
      { at: '14:02', what: 'Synth 2 holds “Glass Pad”, was “Initial”' },
      { at: '13:40', what: 'Read: 2 synths, 64 samples' },
      { at: 'yesterday', what: 'Pack “Dusty kit” sent with Components' },
    ],
    presets: ['Live set A (both synths, macros)', 'Bass only'],
    checks: [
      { tier: 'Device', ok: true, says: 'answers on Circuit Tracks MIDI, firmware 1.2' },
      { tier: 'Wire', ok: true, says: 'its outputs heard on the L6max’s INPUT 5' },
      { tier: 'Interplay', ok: undefined, says: 'the NTS-1 following its clock: not checked yet' },
    ],
  },
  {
    id: 'l6',
    driver: 'zoom-livetrak-l6max',
    title: 'LiveTrak L6max',
    port: 'L6max Mixer Control Port',
    firmware: '1.10 announced, unread',
    setup: {
      title: 'Studio desk',
      routes: [
        { signal: 'audio', way: 'in', jack: 'input-5', other: 'Circuit Tracks', otherJack: 'Outputs L/Mono and R', cable: '2 × ¼″ TS', channels: 'L, R', checked: true },
        { signal: 'audio', way: 'in', jack: 'input-1', other: 'Vocal mic', otherJack: 'XLR', cable: 'XLR' },
        { signal: 'audio', way: 'out', jack: 'usb', other: 'This computer', otherJack: 'USB audio', cable: 'USB-C', channels: '14 tracks', checked: true },
        { signal: 'audio', way: 'out', jack: 'master', other: 'Monitors', otherJack: 'In', cable: '2 × ¼″ TRS' },
        { signal: 'audio', way: 'out', jack: 'aux-1', other: 'MS-70CDR', otherJack: 'Input', cable: '¼″ TS' },
        { signal: 'midi', way: 'in', jack: 'usb', other: 'This computer', otherJack: 'USB', cable: 'USB-C', channels: 'Mixer Control Port' },
      ],
      controls: [],
    },
    history: [
      { at: '12:15', what: 'CH 3 level 96, was 64' },
      { at: '12:10', what: 'Scene 2 recalled' },
    ],
    presets: ['Rehearsal mix', 'Podcast, two mics'],
    checks: [
      { tier: 'Device', ok: true, says: 'its Mixer Control Port answers' },
      { tier: 'Wire', ok: true, says: 'its USB audio heard by this computer' },
      { tier: 'Interplay', ok: false, says: 'scene 2 not as the setup loads it: CH 3 level differs' },
    ],
  },
  {
    id: 'gen',
    driver: 'midi-device',
    title: 'Mystery Synth',
    port: 'Mystery Synth',
    firmware: 'midi@1.0 assumed',
    history: [{ at: '06:54', what: 'Added, found on the MIDI port Mystery Synth' }],
    presets: [],
    checks: [{ tier: 'Device', ok: undefined, says: 'nothing heard from it yet: it may only listen' }],
  },
];

export const tierMock = (id: string): TierMock => TIER_MOCKS.find((m) => m.id === id)!;
