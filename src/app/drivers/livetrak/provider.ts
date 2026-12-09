// What the LiveTrak L6max's driver brings to the app (decisions 055 and 056): its mixer, heard and set, on its device's
// page; a mixer preset's values, and sending them, on the preset's page.
import { L6MAX_ENGINE, type DevicePage, type ItemPage, LIVETRAK_L6MAX_DRIVER } from '../../../core';
import { block, type Provider } from '../../contrib/types';
import Mixer from './Mixer.svelte';
import Preset from './Preset.svelte';

const isL6max = (p: { kind: string; driver?: string }): p is DevicePage => p.kind === 'device' && p.driver === LIVETRAK_L6MAX_DRIVER.id;
const isPreset = (p: { kind: string; engine?: string }): p is ItemPage => p.kind === 'processor' && p.engine === L6MAX_ENGINE;

export const liveTrak: Provider = {
  id: 'zoom-livetrak',
  blocks: [
    block({
      id: 'livetrak-mixer',
      side: 'do',
      do: { group: 'control', label: 'Mixer', icon: 'gain', roles: ['mixer', 'effect'] },
      on: 'page',
      when: (s) => isL6max(s.page),
      order: 30,
      component: Mixer,
      props: (s) => ({ page: s.page as DevicePage }),
    }),
    block({
      id: 'livetrak-preset',
      on: 'page',
      when: (s) => isPreset(s.page as ItemPage),
      order: 20,
      component: Preset,
      props: (s) => ({ page: s.page as ItemPage }),
    }),
  ],
};
