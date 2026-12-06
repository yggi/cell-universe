// What the Circuit Tracks' driver brings to the app (decision 037): its two synths' patches on a device's page, in place
// of the generic slots; a patch's readout; what a project is; a recording heard as the device plays it.
import { CIRCUIT_TRACKS, isItem, isWav } from '../../core';
import { action, block, type Provider } from '../contrib/types';
import { hearAs } from '../hear';
import CircuitTracks from './CircuitTracks.svelte';
import PatchBlock from './PatchBlock.svelte';

export const circuitTracks: Provider = {
  id: 'circuit-tracks',
  blocks: [
    block({
      id: 'ct-synths',
      on: 'page',
      when: (s) => s.page.kind === 'device' && s.page.driver === 'circuit-tracks',
      replaces: 'slots',
      order: 20,
      compact: true,
      component: CircuitTracks,
      props: (s, compact) => ({ page: s.page, compact }),
    }),
    block({ id: 'ct-patch', on: 'page', when: (s) => isItem(s.page) && s.page.engine === 'circuit', order: 10, component: PatchBlock }),
    block({
      id: 'ct-project',
      on: 'page',
      when: (s) => s.page.kind === 'bundle' && s.page.format === 'circuit-tracks-ncs',
      replaces: 'bundle',
      order: 10,
      text: 'A Circuit Tracks project: it plays on the device with its pack’s samples and patches, by slot.',
    }),
  ],
  actions: [
    action({
      id: 'hear-ct',
      on: 'page',
      label: 'Hear as Circuit Tracks',
      icon: 'play',
      hint: '48 kHz mono 16-bit',
      idle: true,
      when: (s) => isItem(s.page) && s.page.kind === 'recording' && isWav(s.page),
      run: (s) => hearAs(s.page, CIRCUIT_TRACKS),
    }),
  ],
};
