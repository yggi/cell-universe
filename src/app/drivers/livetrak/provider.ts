// What the LiveTrak L6max's driver brings to the app (decision 055): its mixer as heard, on its device's page.
import type { DevicePage } from '../../../core';
import { block, type Provider } from '../../contrib/types';
import Mixer from './Mixer.svelte';

const isL6max = (p: { kind: string; driver?: string }): p is DevicePage => p.kind === 'device' && p.driver === 'zoom-livetrak-l6max';

export const liveTrak: Provider = {
  id: 'zoom-livetrak',
  blocks: [
    block({
      id: 'livetrak-mixer',
      on: 'page',
      when: (s) => isL6max(s.page),
      order: 30,
      component: Mixer,
      props: (s) => ({ page: s.page as DevicePage }),
    }),
  ],
};
