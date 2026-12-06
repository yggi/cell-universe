// What the devices offer (decision 034): MIDI connected or looked at again, a device read, the wire's log; the MIDI
// connection and the drivers in the context of the devices' view.
import { driverOf } from '../../core';
import { devices } from '../devices.svelte';
import Drivers from '../Drivers.svelte';
import AudioOutput from '../AudioOutput.svelte';
import MidiStatus from '../MidiStatus.svelte';
import { route } from '../route.svelte';
import { action, section, type Provider } from './types';

export const deviceProvider: Provider = {
  id: 'devices',
  actions: [
    action({
      id: 'connect',
      on: 'library',
      label: 'Connect MIDI',
      rank: 'primary',
      views: ['devices', 'midi'],
      idle: true,
      when: () => !devices.midi,
      run: () => devices.connect(),
    }),
    action({
      id: 'scan',
      on: 'library',
      label: 'Look again',
      hint: 'for devices on the ports',
      views: ['devices'],
      idle: true,
      when: () => !!devices.midi,
      run: () => devices.scan(),
    }),
    action({ id: 'log', on: 'library', label: 'MIDI log', icon: 'log', hint: 'the wire, both ways', views: ['devices'], idle: true, run: () => route.go('midi') }),
    action({
      id: 'read',
      on: 'page',
      label: 'Read',
      hint: 'what it holds, as a snapshot',
      rank: 'primary',
      when: (s) => s.page.kind === 'device' && !!devices.foundFor(s.page) && !!driverOf(s.page.driver)?.read,
      run: (s) => s.page.kind === 'device' && devices.sync(s.page),
    }),
    action({ id: 'device-log', on: 'page', label: 'MIDI log', icon: 'log', idle: true, when: (s) => s.page.kind === 'device', run: () => route.go('midi') }),
  ],
  sections: [
    section({ id: 'midi', on: 'view', title: 'MIDI', views: ['devices'], component: MidiStatus }),
    section({ id: 'audio-output', on: 'view', title: 'Audio output', views: ['devices', 'record'], component: AudioOutput }),
    section({ id: 'drivers', on: 'view', title: 'Drivers', views: ['devices'], component: Drivers }),
  ],
};
