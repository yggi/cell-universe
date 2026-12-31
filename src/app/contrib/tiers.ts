// A device's sub-pages every driver gets by what it declares (decision 147): Edit's General, Names (decision 213), MIDI and Audio and a
// sampler's Samples and its Settings (decision 153); Use's Programs (decision 153), Record for an interface or a recorder, Sequence for a sequencer (decision 163) and this computer's Start · stop; Manage's Device and
// Probe. Each a block of the Do side in its tier, its roles named so the device's role cards offer it.
import { driverFor, foundByPorts, hostLeads, running, toolsOf, type DevicePage } from '../../core';
import Names from '../describe/Names.svelte';
import DeviceProbe from '../DeviceProbe.svelte';
import History from '../blocks/History.svelte';
import Engines from '../device/Engines.svelte';
import General from '../device/General.svelte';
import Library from '../device/Library.svelte';
import HostKeys from '../device/HostKeys.svelte';
import Jacks from '../device/Jacks.svelte';
import Manage from '../device/Manage.svelte';
import MenuSettings from '../device/MenuSettings.svelte';
import MidiPage from '../device/MidiPage.svelte';
import RecordFrom from '../device/RecordFrom.svelte';
import Programs from '../device/Programs.svelte';
import Run from '../device/Run.svelte';
import Sequence from '../device/Sequence.svelte';
import Samples from '../device/Samples.svelte';
import { hasAudioPage, hasMidiPage, hasSamplesPage } from '../device/tiers';
import { devices } from '../devices.svelte';
import { programs } from '../programs.svelte';
import { clocks } from '../clock.svelte';
import { output } from '../output.svelte';
import { tierHref } from '../route.svelte';
import { block, glance, type GlanceCell, type Provider } from './types';

const isDevice = (p: { kind: string }): p is DevicePage => p.kind === 'device';
const page = (s: { page: unknown }) => ({ page: s.page as DevicePage });

export const tiersProvider: Provider = {
  id: 'tiers',
  // what this computer says at a glance (decision 167): the clock it leads, where it plays, its own interfaces
  glances: [
    glance({
      id: 'host',
      on: 'page',
      order: 10,
      when: (s) => isDevice(s.page) && !!driverFor(s.page)?.host,
      cells: (s): GlanceCell[] => {
        const p = s.page as DevicePage;
        const leads = hostLeads(clocks.chosen);
        const n = devices.interfacePages().length + devices.unclaimedAudio().length;
        return [
          {
            label: 'Clock',
            value: leads ? `leads ${Math.round(clocks.own.bpm)} BPM` : clocks.chosen ? 'follows' : 'nobody leads',
            says: leads ? (running(clocks.own) ? 'running' : 'stopped') : 'its own run',
            href: tierHref(p, 'control/run'),
            ...(leads ? { brief: true as const } : {}),
          },
          { label: 'Plays on', value: output.label || 'the system’s default', href: tierHref(p, 'edit/audio'), brief: true },
          { label: 'Interfaces', value: `${n} interface${n === 1 ? '' : 's'}`, says: 'its own, no driver claims them', href: tierHref(p, 'edit/audio') },
        ];
      },
    }),
  ],
  blocks: [
    block({
      id: 'general',
      side: 'do',
      do: { group: 'edit', label: 'General', icon: 'list' },
      on: 'page',
      order: 1,
      when: (s) => isDevice(s.page),
      component: General,
      props: page,
    }),
    // what its page says of it: its jacks, channels, programs and controls by name (decisions 212 and 213)
    block({
      id: 'names',
      side: 'do',
      do: { group: 'edit', label: 'Names', icon: 'tag' },
      on: 'page',
      order: 1.5,
      when: (s) => isDevice(s.page) && !driverFor(s.page)?.host,
      component: Names,
      props: page,
    }),
    block({
      id: 'midi',
      side: 'do',
      do: { group: 'edit', label: 'MIDI', icon: 'midi', roles: ['control', 'sequencer'] },
      on: 'page',
      order: 2,
      when: (s) => isDevice(s.page) && hasMidiPage(s.page),
      component: MidiPage,
      props: page,
    }),
    block({
      id: 'audio',
      side: 'do',
      do: { group: 'edit', label: 'Audio', icon: 'plug', roles: ['mixer', 'effect', 'interface'] },
      on: 'page',
      order: 3,
      when: (s) => isDevice(s.page) && hasAudioPage(s.page),
      component: Jacks,
      props: (s) => ({ page: s.page as DevicePage, signal: 'audio' }),
    }),
    block({
      id: 'samples',
      side: 'do',
      do: { group: 'edit', label: 'Samples', icon: 'list', roles: ['sampler'] },
      on: 'page',
      order: 4,
      when: (s) => isDevice(s.page) && hasSamplesPage(s.page),
      component: Samples,
      props: page,
    }),
    // what only its own menus set, said by the person (decision 153)
    block({
      id: 'menus',
      side: 'do',
      do: { group: 'edit', label: 'Settings', icon: 'settings' },
      on: 'page',
      order: 5,
      when: (s) => isDevice(s.page) && (driverFor(s.page)?.parameters ?? []).some((p) => p.address.kind === 'menu'),
      component: MenuSettings,
      props: page,
    }),
    block({
      id: 'record',
      side: 'do',
      do: { group: 'control', label: 'Record', icon: 'record', roles: ['interface', 'recorder'] },
      on: 'page',
      order: 50,
      when: (s) => isDevice(s.page) && (!!devices.audioFor(s.page)?.input || !!driverFor(s.page)?.recorder),
      component: RecordFrom,
      props: page,
    }),
    // keys played into a voice of its own or a device's (decision 150), where a layer gives the tool: this computer's Use › Voices (decision 181)
    block({
      id: 'keys',
      tool: 'keys',
      side: 'do',
      do: { group: 'control', label: 'Voices', icon: 'instrument', roles: ['control'] },
      on: 'page',
      order: 45,
      when: (s) => isDevice(s.page) && hasTool(s.page, 'keys'),
      component: HostKeys,
      props: page,
    }),
    // its programs, every driver's one way (decision 153): MIDI 1.0's on its channel where its driver says none of its own
    block({
      id: 'programs',
      side: 'do',
      do: { group: 'control', label: 'Programs', icon: 'import', roles: ['synthesizer', 'effect', 'mixer'] },
      on: 'page',
      order: 40,
      when: (s) => isDevice(s.page) && programs.of(s.page).length > 0,
      component: Programs,
      props: page,
    }),
    // a run of its own it leads (decision 167): this computer's clock deck, started and stopped
    block({
      id: 'run',
      side: 'do',
      do: { group: 'control', label: 'Start · stop', icon: 'play', roles: ['sequencer'] },
      on: 'page',
      order: 55,
      when: (s) => isDevice(s.page) && !!driverFor(s.page)?.clock?.leads,
      component: Run,
      props: page,
    }),
    // a sequencer's own (decision 163): its clock, then its sequences as its driver reads them
    block({
      id: 'sequence',
      side: 'do',
      do: { group: 'control', label: 'Sequence', icon: 'play', roles: ['sequencer'] },
      on: 'page',
      order: 55,
      when: (s) => isDevice(s.page) && !driverFor(s.page)?.clock?.leads && (!!driverFor(s.page)?.clock || !!driverFor(s.page)?.sequencer),
      component: Sequence,
      props: page,
    }),
    block({
      id: 'driver',
      side: 'do',
      do: { group: 'manage', label: 'Device', icon: 'device' },
      on: 'page',
      order: 1,
      when: (s) => isDevice(s.page),
      component: Manage,
      props: page,
    }),
    // its snapshots as spans (decision 087), a list that grows with every Read: a page of its own, not Edit › General's;
    // where its driver reads it, or a snapshot was kept
    block({
      id: 'history',
      side: 'do',
      do: { group: 'manage', label: 'History', icon: 'list' },
      on: 'page',
      order: 3,
      when: (s) => isDevice(s.page) && (!!driverFor(s.page)?.read || !!devices.lastSnapshot(s.page)),
      component: History,
      props: page,
    }),
    // the engines its driver names, held or implemented, their voices and what they bring (decisions 155 and 167)
    block({
      id: 'engines',
      side: 'do',
      do: { group: 'manage', label: 'Engines', icon: 'cells', roles: ['synthesizer'] },
      on: 'page',
      order: 4,
      when: (s) => isDevice(s.page) && (driverFor(s.page)?.engines.length ?? 0) > 0,
      component: Engines,
      props: page,
    }),
    // where the library is kept, where its driver keeps it: this computer's (decision 167)
    block({
      id: 'library',
      side: 'do',
      do: { group: 'manage', label: 'Library', icon: 'repository' },
      on: 'page',
      order: 5,
      when: (s) => isDevice(s.page) && !!driverFor(s.page)?.library,
      component: Library,
      props: () => ({}),
    }),
    block({
      id: 'probe',
      side: 'do',
      do: { group: 'manage', label: 'Probe', icon: 'check' },
      on: 'page',
      order: 2,
      when: (s) => isDevice(s.page) && speaksTo(s.page),
      component: DeviceProbe,
      props: () => ({ embedded: true }),
    }),
  ],
};

/** The probe speaks to it over MIDI: a driver that speaks MIDI, found on a port (this computer is found by none). */
const speaksTo = (p: DevicePage) => hasMidiPage(p) && foundByPorts(driverFor(p));

/** Whether its driver gives a tool of this id (decision 146), by a layer. */
const hasTool = (p: DevicePage, id: string) => toolsOf(driverFor(p)).some((t) => t.id === id);
