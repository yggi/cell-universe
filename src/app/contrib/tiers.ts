// A device's sub-pages every driver gets by what it declares (decisions 147 and 215): Play's own page, its inside and its keys
// (decision 214), its Programs (decision 153), Start · stop and Record; Edit's by what each changes, Voices, Sequences and
// Controls, each of sections its driver's tools join; Manage's what it is, its Firmware, Settings, Probe, History and Engines,
// and this computer's Audio, MIDI and Library. Each a block of the Do side in its tier, its roles named so its page's table
// puts it at the features it is for.
import { deviceGraph, driverFor, foundByPorts, hostLeads, running, type DevicePage, type ProgramSelect } from '../../core';
import { parametersIn } from '../../core/graph';
import DeviceProbe from '../DeviceProbe.svelte';
import History from '../blocks/History.svelte';
import Engines from '../device/Engines.svelte';
import Firmware from '../blocks/Firmware.svelte';
import HostAudio from '../device/HostAudio.svelte';
import HostPorts from '../device/HostPorts.svelte';
import Controls from '../device/Controls.svelte';
import Patchbay from '../device/Patchbay.svelte';
import Templates from '../device/Templates.svelte';
import Voices from '../device/Voices.svelte';
import Library from '../device/Library.svelte';
import Manage from '../device/Manage.svelte';
import MenuSettings from '../device/MenuSettings.svelte';
import RecordFrom from '../device/RecordFrom.svelte';
import Play from '../device/Play.svelte';
import { devicePlayable } from '../device/play.svelte';
import Programs from '../device/Programs.svelte';
import Run from '../device/Run.svelte';
import Sequence from '../device/Sequence.svelte';
import Samples from '../device/Samples.svelte';
import { hasMidiPage, hasSamplesPage } from '../device/tiers';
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
          { label: 'Plays on', value: output.label || 'the system’s default', href: tierHref(p, 'manage/audio'), brief: true },
          { label: 'Interfaces', value: `${n} interface${n === 1 ? '' : 's'}`, says: 'its own, no driver claims them', href: tierHref(p, 'manage/audio') },
        ];
      },
    }),
  ],
  blocks: [
    // what is on it and for it, and its programs by name: the first of Edit's Voices, its driver's own tools beside it
    block({
      id: 'voices',
      side: 'do',
      do: { group: 'edit', page: 'voices', label: 'On it and for it', icon: 'list', roles: ['synthesizer', 'sampler', 'visual'] },
      on: 'page',
      order: 1,
      when: (s) => isDevice(s.page) && !driverFor(s.page)?.host,
      component: Voices,
      props: page,
    }),
    block({
      id: 'samples',
      side: 'do',
      do: { group: 'edit', page: 'voices', label: 'Samples', icon: 'list', roles: ['sampler'] },
      on: 'page',
      order: 2,
      when: (s) => isDevice(s.page) && hasSamplesPage(s.page),
      component: Samples,
      props: page,
    }),
    // what it plays of its own, as its driver reads it (decision 163)
    block({
      id: 'sequences',
      side: 'do',
      do: { group: 'edit', page: 'sequences', label: 'Its sequences', icon: 'score', roles: ['sequencer'] },
      on: 'page',
      order: 3,
      when: (s) => isDevice(s.page) && !!driverFor(s.page)?.sequencer,
      component: Sequence,
      props: page,
    }),
    // what sets it and what it sends, by name, learned, or routed in a setup
    block({
      id: 'controls',
      side: 'do',
      do: { group: 'edit', page: 'controls', label: 'Controls by name', icon: 'midi', roles: ['control'] },
      on: 'page',
      order: 4,
      when: (s) => isDevice(s.page) && hasMidiPage(s.page),
      component: Controls,
      props: page,
    }),
    block({
      id: 'templates',
      side: 'do',
      do: { group: 'edit', page: 'controls', label: 'Templates', icon: 'midi', roles: ['control'] },
      on: 'page',
      order: 5,
      when: (s) => isDevice(s.page) && !!driverFor(s.page)?.templates,
      component: Templates,
      props: (s) => ({ page: s.page as DevicePage, store: driverFor(s.page as DevicePage)!.templates! }),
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
    // its inside, the part pressed with its face and its keys (decision 214), its first page: with the device or without
    block({
      id: 'play',
      side: 'do',
      do: { group: 'control', label: 'Play', icon: 'play', roles: ['synthesizer', 'sampler', 'effect', 'sequencer', 'mixer', 'control', 'visual'] },
      on: 'page',
      order: 1,
      when: (s) => isDevice(s.page) && (!!driverFor(s.page)?.graph || !!devicePlayable(s.page)),
      component: Play,
      props: page,
    }),
    // its programs, every driver's one way (decision 153): MIDI 1.0's on its channel where its driver says none of its own;
    // those its graph shows on its Play page (decision 214)
    block({
      id: 'programs',
      side: 'do',
      do: { group: 'control', label: 'Programs', icon: 'import', roles: ['synthesizer', 'effect', 'mixer'] },
      on: 'page',
      order: 40,
      when: (s) => isDevice(s.page) && programsApart(s.page).length > 0,
      component: Programs,
      props: (s) => ({ page: s.page as DevicePage, only: programsApart(s.page as DevicePage) }),
    }),
    // what starts and stops it (decisions 147 and 167): this computer's clock deck, or the run of the clock it follows
    block({
      id: 'run',
      side: 'do',
      do: { group: 'control', label: 'Start · stop', icon: 'play', roles: ['sequencer'] },
      on: 'page',
      order: 55,
      when: (s) => isDevice(s.page) && !!driverFor(s.page)?.clock,
      component: Run,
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
    // what it runs, each release and what it lets the app do, and an update where its driver says how (decisions 077 and 161)
    block({
      id: 'firmware',
      side: 'do',
      do: { group: 'manage', label: 'Firmware', icon: 'import' },
      on: 'page',
      order: 1.2,
      when: (s) => isDevice(s.page) && !!driverFor(s.page)?.firmware,
      component: Firmware,
      props: page,
    }),
    // what only its own menus set, said by the person (decision 153)
    block({
      id: 'menus',
      side: 'do',
      do: { group: 'manage', label: 'Settings', icon: 'settings' },
      on: 'page',
      order: 1.4,
      when: (s) => isDevice(s.page) && (driverFor(s.page)?.parameters ?? []).some((p) => p.address.kind === 'menu'),
      component: MenuSettings,
      props: page,
    }),
    // this computer's own interfaces and where it plays, its ports and what goes between them (decision 167)
    block({
      id: 'audio',
      side: 'do',
      do: { group: 'manage', label: 'Audio', icon: 'plug', roles: ['mixer', 'effect', 'interface'] },
      on: 'page',
      order: 1.6,
      when: (s) => isDevice(s.page) && (!!driverFor(s.page)?.output || !!driverFor(s.page)?.unclaimed?.audio),
      component: HostAudio,
      props: page,
    }),
    block({
      id: 'patchbay',
      side: 'do',
      do: { group: 'manage', page: 'midi', label: 'Patchbay', icon: 'midi', roles: ['control'] },
      on: 'page',
      order: 1.7,
      when: (s) => isDevice(s.page) && !!driverFor(s.page)?.patchbay,
      component: Patchbay,
      props: () => ({}),
    }),
    block({
      id: 'ports',
      side: 'do',
      do: { group: 'manage', page: 'midi', label: 'Ports', icon: 'midi', roles: ['control'] },
      on: 'page',
      order: 1.8,
      when: (s) => isDevice(s.page) && !!driverFor(s.page)?.unclaimed?.midi,
      component: HostPorts,
      props: () => ({}),
    }),
    // its snapshots as spans (decision 087), a list that grows with every Read: a page of its own;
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

/** The programs its graph doesn't show, by id: a page of their own for them. */
function programsApart(p: DevicePage): readonly string[] {
  const d = driverFor(p);
  const g = d && deviceGraph(d);
  const shown = new Set(g ? parametersIn(g) : []);
  // (nor one that is a choice its graph has already, by another message: a protocell's preset is its first channel's instrument)
  const lists = new Set((d?.parameters ?? []).flatMap((x) => (shown.has(x.id) && x.programs?.names ? [x.programs.names.join('\n')] : [])));
  const again = (x: ProgramSelect) => lists.has(x.values.map((v) => v.label).join('\n'));
  return programs.of(p).flatMap((x) => (shown.has(x.id) || again(x) ? [] : [x.id]));
}
