// What the devices offer (decision 034): MIDI connected or looked at again, a device read, the wire's log; the MIDI
// connection and the drivers in the context of the devices' view.
import { driverOf, isDevicePreset, speaksMidi, voicesOf, type ItemPage } from '../../core';
import { devices } from '../devices.svelte';
import Drivers from '../Drivers.svelte';
import AudioOutput from '../AudioOutput.svelte';
import MidiStatus from '../MidiStatus.svelte';
import { output } from '../output.svelte';
import { recorder } from '../record.svelte';
import { route } from '../route.svelte';
import { action, block, section, type Provider } from './types';
import Audition from '../Audition.svelte';
import Drums from '../drivers/Drums.svelte';
import DevicePreset from '../drivers/DevicePreset.svelte';
import { channelsSet } from '../drivers/channels';
import { deviceTargets, voiceTargets } from '../device-targets';
import { auditionTargets } from './index';
import { chosen } from '../targets.svelte';
import type { DevicePage } from '../../core';
import { devicePlayable } from '../device/play.svelte';

export const deviceProvider: Provider = {
  auditionTargets: deviceTargets,
  playables: (page) => (page.kind === 'device' ? devicePlayable(page) : undefined),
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
      do: 'manage',
      on: 'page',
      label: 'Read',
      hint: 'what it holds, as a snapshot',
      rank: 'primary',
      when: (s) => s.page.kind === 'device' && !!devices.foundFor(s.page) && !!driverOf(s.page.driver)?.read,
      run: (s) => s.page.kind === 'device' && devices.sync(s.page),
    }),
    // a device that is an audio interface (decision 046): everything the app plays sent to it, or a take recorded from it
    action({
      id: 'play-through',
      roles: ['effect'],
      do: 'control',
      on: 'page',
      label: 'Play through it',
      icon: 'play',
      hint: 'everything the app plays, to its audio output',
      idle: true,
      when: (s) => s.page.kind === 'device' && !!devices.audioFor(s.page)?.output && output.choosable && output.label !== devices.audioFor(s.page)?.output?.label,
      run: (s) => {
        const out = s.page.kind === 'device' ? devices.audioFor(s.page)?.output : undefined;
        if (out) void output.choose(out.label);
      },
    }),
    action({
      id: 'record-from',
      // offered on its Use › Record (decision 147), and among the page's actions
      on: 'page',
      label: 'Record from it',
      icon: 'record',
      hint: 'its audio input, in Record',
      idle: true,
      when: (s) => s.page.kind === 'device' && !!devices.audioFor(s.page)?.input,
      run: (s) => {
        const input = s.page.kind === 'device' ? devices.audioFor(s.page)?.input : undefined;
        if (!input) return;
        recorder.close();
        recorder.deviceId = input.id;
        route.go('record');
      },
    }),
    action({
      id: 'device-log',
      roles: ['control'],
      do: 'manage',
      on: 'page',
      label: 'MIDI log',
      icon: 'log',
      idle: true,
      when: (s) => s.page.kind === 'device' && speaksMidi(driverOf(s.page.driver)),
      run: () => route.go('midi'),
    }),
  ],
  sections: [
    section({ id: 'midi', on: 'view', title: 'MIDI', views: ['devices'], component: MidiStatus }),
    section({ id: 'audio-output', on: 'view', title: 'Audio output', views: ['devices', 'record'], component: AudioOutput }),
    section({ id: 'drivers', on: 'view', title: 'Drivers', views: ['devices'], component: Drivers }),
  ],
  blocks: [
    // a device preset's values, and sending them (decision 145)
    block({
      id: 'device-preset',
      on: 'page',
      when: (s) => isDevicePreset(s.page),
      order: 20,
      component: DevicePreset,
      props: (s) => ({ page: s.page as ItemPage }),
    }),
    block({
      id: 'audition',
      side: 'do',
      do: { group: 'control', label: 'Audition', icon: 'play', roles: ['synthesizer', 'sampler'] },
      on: 'page',
      // a device's voices heard over the library's auditions (decision 068): the voice last chosen on it, else its first
      when: (s) => s.page.kind === 'device' && voiceTargets(s.page).length > 0,
      order: 45,
      component: Audition,
      props: (s) => {
        const mine = voiceTargets(s.page as DevicePage);
        const last = chosen.for(false, mine);
        return { targets: auditionTargets(), chosen: (last ?? mine[0])?.id };
      },
    }),
    block({
      id: 'drums',
      side: 'for',
      on: 'page',
      // where a drum score's drums land on its pads (decision 070), set while it is away too
      when: (s) => s.page.kind === 'device' && voicesOf(driverOf(s.page.driver)?.remoteControl, channelsSet(s.page)).some((v) => v.role === 'drums' && !!v.pads?.length),
      order: 46,
      component: Drums,
      props: (s) => ({ page: s.page }),
    }),
  ],
};
