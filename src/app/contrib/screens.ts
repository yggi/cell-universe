// The app's views as screens (decision 042): what each draws, and whether it reads its address's page itself or is
// drawn before the library opens. A kind's view is its kinds' table (decision 035); a provider adds a view of its own
// beside these (cells' in `cells.ts`).
import { driverOf, foundByPorts, probedByDefault, type DevicePage } from '../../core';
import Checks from '../Checks.svelte';
import Composer from '../Composer.svelte';
import DeviceProbe from '../DeviceProbe.svelte';
import Devices from '../Devices.svelte';
import HomeScreen from '../HomeScreen.svelte';
import Import from '../Import.svelte';
import KindView from '../KindView.svelte';
import MidiLogView from '../MidiLogView.svelte';
import Record from '../Record.svelte';
import Setups from '../Setups.svelte';
import Soundcheck from '../Soundcheck.svelte';
import { kindsOf } from '../kinds';
import { route, VIEWS } from '../route.svelte';
import TagsView from '../TagsView.svelte';
import FolderView from '../FolderView.svelte';
import { action, type Provider, type Screen } from './types';

export const screens: Provider = {
  id: 'screens',
  screens: [
    { view: 'overview', component: HomeScreen, full: true },
    { view: 'import', component: Import, early: true, owns: true },
    { view: 'record', component: Record, early: true, owns: true },
    { view: 'midi', component: MidiLogView, early: true, owns: true },
    { view: 'tags', component: TagsView, owns: true },
    { view: 'folders', component: FolderView, owns: true },
    { view: 'compose', component: Composer, owns: true },
    { view: 'devices', component: Devices },
    { view: 'setups', component: Setups },
    { view: 'checks', component: Checks, owns: true },
    { view: 'probe', component: DeviceProbe, owns: true },
    { view: 'soundcheck', component: Soundcheck, owns: true },
    ...VIEWS.flatMap((v): Screen[] => (kindsOf(v.id).length ? [{ view: v.id, component: KindView, props: { kinds: kindsOf(v.id), view: v.id } }] : [])),
  ],
  actions: [
    // a device probed (decision 101): played, its programs and CCs swept, heard
    action({
      id: 'device-probe',
      on: 'page',
      label: 'Probe…',
      icon: 'check',
      hint: 'Probe this device: play it or through it, switch its programs and sweep its CCs, and hear what changes',
      // a default operation only where nothing documents the device; else Manage › Probe offers it on demand (decision 158)
      when: (s) =>
        s.page.kind === 'device' && route.view !== 'probe' && probedByDefault(driverOf((s.page as DevicePage).driver)) && foundByPorts(driverOf((s.page as DevicePage).driver)),
      idle: true,
      rank: 'shown',
      run: (s) => route.go('probe', s.page.name),
    }),
    // a setup's checks (decisions 098 and 099): its connections, its routing probed, its sound
    action({
      id: 'checks',
      on: 'page',
      label: 'Checks…',
      icon: 'check',
      hint: 'Check this setup in three tiers: its connections, its routing probed through its mixer, its sound',
      when: (s) => s.page.kind === 'setup' && route.view !== 'checks',
      idle: true,
      rank: 'shown',
      run: (s) => route.go('checks', s.page.name),
    }),
    // a soundcheck in a setup (decision 097): its voices played where its routes are heard
    action({
      id: 'soundcheck',
      on: 'page',
      label: 'Soundcheck…',
      icon: 'gain',
      hint: 'Play a voice note by note where this setup hears it: level, tuning, silence and hum',
      when: (s) => s.page.kind === 'setup' && route.view !== 'soundcheck',
      idle: true,
      rank: 'shown',
      run: (s) => route.go('soundcheck', s.page.name),
    }),
  ],
};
