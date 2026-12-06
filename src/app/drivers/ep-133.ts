// What the EP-133's driver brings to the app (decision 037): its sounds on a device's page, in place of the generic
// slots; pulling them into the library, or listing them, and stopping a pull; a recording heard as the device plays it.
// Reads only: nothing is written to the device (decision 004).
import { EP_133, isItem, isWav } from '../../core';
import { action, block, type Provider } from '../contrib/types';
import { devices } from '../devices.svelte';
import { hearAs } from '../hear';
import Ep133 from './Ep133.svelte';

const online = (p: { kind: string; driver?: string }) => p.kind === 'device' && p.driver === 'ep-133';

export const ep133: Provider = {
  id: 'ep-133',
  blocks: [
    block({
      id: 'ep-sounds',
      on: 'page',
      when: (s) => online(s.page),
      replaces: 'slots',
      order: 20,
      compact: true,
      component: Ep133,
      props: (s, compact) => ({ page: s.page, compact }),
    }),
  ],
  actions: [
    action({
      id: 'pull',
      on: 'page',
      label: 'Pull samples',
      icon: 'import',
      hint: 'what the library lacks, as WAV recordings',
      rank: 'primary',
      when: (s) => s.page.kind === 'device' && online(s.page) && !!devices.foundFor(s.page) && !devices.pull,
      run: (s) => s.page.kind === 'device' && devices.pullSamples(s.page, { download: true }),
    }),
    action({
      id: 'list',
      on: 'page',
      label: 'List samples only',
      hint: 'their names and slots, nothing pulled',
      rank: 'more',
      when: (s) => s.page.kind === 'device' && online(s.page) && !!devices.foundFor(s.page) && !devices.pull,
      run: (s) => s.page.kind === 'device' && devices.pullSamples(s.page, { download: false }),
    }),
    action({
      id: 'stop-pull',
      on: 'page',
      label: 'Stop pulling',
      icon: 'stop',
      rank: 'primary',
      idle: true,
      when: (s) => devices.pull?.device === s.page.name,
      run: () => devices.cancelPull(),
    }),
    action({
      id: 'hear-ep',
      on: 'page',
      label: 'Hear as EP-133',
      icon: 'play',
      hint: '46.875 kHz mono 16-bit',
      idle: true,
      when: (s) => isItem(s.page) && s.page.kind === 'recording' && isWav(s.page),
      run: (s) => hearAs(s.page, EP_133),
    }),
  ],
};
