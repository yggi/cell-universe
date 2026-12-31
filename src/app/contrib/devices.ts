// What the devices offer (decision 034): MIDI connected or looked at again, a device read, the wire's log; the MIDI
// connection and the drivers in the context of the devices' view.
import { hasSamplesPage } from '../device/tiers';
import { driverFor, isDevicePreset, speaksMidi, voicesOf, type DevicePage, type LibraryPage } from '../../core';
import { devices } from '../devices.svelte';
import { addByHand } from '../describe/describe.svelte';
import Drivers from '../Drivers.svelte';
import AudioOutput from '../AudioOutput.svelte';
import MidiStatus from '../MidiStatus.svelte';
import { output } from '../output.svelte';
import { recorder } from '../record.svelte';
import { route } from '../route.svelte';
import { session } from '../session.svelte';
import { action, block, section, type Provider } from './types';
import Drums from '../drivers/Drums.svelte';
import DevicePreset from '../drivers/DevicePreset.svelte';
import { channelsSet } from '../drivers/channels';
import { deviceTargets } from '../device-targets';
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
    // one no port here shows, or no driver knows: named and described by hand (decision 213)
    action({
      id: 'add-device',
      on: 'library',
      label: 'Add a device…',
      icon: 'plug',
      hint: 'by hand, with its jacks and channels',
      views: ['devices'],
      when: () => !!session.library,
      run: () => addByHand(),
    }),
    action({ id: 'log', on: 'library', label: 'MIDI log', icon: 'log', hint: 'the wire, both ways', views: ['devices'], idle: true, run: () => route.go('midi') }),
    action({
      id: 'read',
      do: 'manage',
      on: 'page',
      label: 'Read',
      hint: 'what it holds, as a snapshot',
      rank: 'primary',
      when: (s) => s.page.kind === 'device' && !!devices.foundFor(s.page) && !!driverFor(s.page)?.read,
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
      // offered on its Play › Record (decision 147), and among the page's actions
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
      when: (s) => s.page.kind === 'device' && speaksMidi(driverFor(s.page)),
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
      props: (s) => ({ page: s.page as LibraryPage }),
    }),
    block({
      id: 'drums',
      side: 'for',
      on: 'page',
      // where a drum score's drums land on its pads (decision 070), set while it is away too
      when: (s) => s.page.kind === 'device' && landsDrums(s.page as DevicePage),
      order: 46,
      component: Drums,
      props: (s) => ({ page: s.page }),
    }),
    // the same map a section of its voices, where it has no samples to stand beside (decision 215)
    block({
      id: 'drum-map',
      side: 'do',
      do: { group: 'edit', page: 'voices', label: 'Drums', icon: 'list', roles: ['synthesizer', 'sampler'] },
      on: 'page',
      when: (s) => s.page.kind === 'device' && !hasSamplesPage(s.page as DevicePage) && landsDrums(s.page as DevicePage),
      order: 46,
      component: Drums,
      props: (s) => ({ page: s.page }),
    }),
  ],
};

/** It plays drums on pads of its own, so a drum score's drums land on some of them. */
function landsDrums(p: DevicePage): boolean {
  return voicesOf(driverFor(p)?.remoteControl, channelsSet(p)).some((v) => v.role === 'drums' && !!v.pads?.length);
}
