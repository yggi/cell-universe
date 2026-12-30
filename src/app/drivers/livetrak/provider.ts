// What the LiveTrak L6max's driver brings to the app (decisions 055 and 056): its mixer, heard and set, on its device's
// page; a mixer preset's values, and sending them, on the preset's page.
import { isMixerPreset, type DevicePage, type LibraryPage, LIVETRAK_L6MAX_DRIVER } from '../../../core';
import { block, type Provider } from '../../contrib/types';
import Mixer from './Mixer.svelte';
import Preset from './Preset.svelte';

const isL6max = (p: { kind: string; driver?: string }): p is DevicePage => p.kind === 'device' && p.driver === LIVETRAK_L6MAX_DRIVER.id;

export const liveTrak: Provider = {
  id: 'zoom-livetrak',
  blocks: [
    block({
      id: 'livetrak-mixer',
      side: 'do',
      // the driver's mixer tool (decision 146): the L6max's alone
      tool: 'mixer',
      on: 'page',
      when: (s) => isL6max(s.page),
      order: 30,
      component: Mixer,
      props: (s) => ({ page: s.page as DevicePage }),
    }),
    block({
      id: 'livetrak-preset',
      on: 'page',
      when: (s) => isMixerPreset(s.page),
      order: 20,
      component: Preset,
      props: (s) => ({ page: s.page as LibraryPage }),
    }),
  ],
};
