// A device's sub-pages every driver gets by what it declares (decision 147): Edit's General, MIDI and Audio and a
// sampler's Samples; Use's Record for an interface or a recorder and Start · stop for a sequencer; Manage's Device and
// Probe. Each a block of the Do side in its tier, its roles named so the device's role cards offer it.
import { driverOf, type DevicePage } from '../../core';
import DeviceProbe from '../DeviceProbe.svelte';
import History from '../blocks/History.svelte';
import General from '../device/General.svelte';
import HostKeys from '../device/HostKeys.svelte';
import Jacks from '../device/Jacks.svelte';
import Manage from '../device/Manage.svelte';
import MidiPage from '../device/MidiPage.svelte';
import RecordFrom from '../device/RecordFrom.svelte';
import Run from '../device/Run.svelte';
import Samples from '../device/Samples.svelte';
import { hasAudioPage, hasMidiPage, hasSamplesPage } from '../device/tiers';
import { devices } from '../devices.svelte';
import { isHostPage } from '../host-page';
import { block, type Provider } from './types';

const isDevice = (p: { kind: string }): p is DevicePage => p.kind === 'device';
const page = (s: { page: unknown }) => ({ page: s.page as DevicePage });

export const tiersProvider: Provider = {
  id: 'tiers',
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
    block({
      id: 'record',
      side: 'do',
      do: { group: 'control', label: 'Record', icon: 'record', roles: ['interface', 'recorder'] },
      on: 'page',
      order: 50,
      when: (s) => isDevice(s.page) && (isHostPage(s.page) || !!devices.audioFor(s.page)?.input || !!driverOf(s.page.driver)?.recorder),
      component: RecordFrom,
      props: page,
    }),
    // this computer's keys, played into a voice of its own or a device's (decision 150)
    block({
      id: 'keys',
      side: 'do',
      do: { group: 'control', label: 'Keys', icon: 'instrument', roles: ['control'] },
      on: 'page',
      order: 45,
      when: (s) => isDevice(s.page) && isHostPage(s.page),
      component: HostKeys,
    }),
    block({
      id: 'run',
      side: 'do',
      do: { group: 'control', label: 'Start · stop', icon: 'play', roles: ['sequencer'] },
      on: 'page',
      order: 55,
      when: (s) => isDevice(s.page) && !!driverOf(s.page.driver)?.clock,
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
    // its snapshots as spans (decision 087), a list that grows with every Read: a page of its own, not Edit › General's
    block({
      id: 'history',
      side: 'do',
      do: { group: 'manage', label: 'History', icon: 'list' },
      on: 'page',
      order: 3,
      when: (s) => isDevice(s.page) && !isHostPage(s.page),
      component: History,
      props: page,
    }),
    block({
      id: 'probe',
      side: 'do',
      do: { group: 'manage', label: 'Probe', icon: 'check' },
      on: 'page',
      order: 2,
      when: (s) => isDevice(s.page) && !isHostPage(s.page) && speaksTo(s.page),
      component: DeviceProbe,
      props: () => ({ embedded: true }),
    }),
  ],
};

/** The probe speaks to it over MIDI: a driver that speaks MIDI. */
const speaksTo = (p: DevicePage) => hasMidiPage(p);
