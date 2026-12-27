// What the EP-133's driver brings to the app: what each group's pads hold at the nodes of its Stage (cell-universe#442).
import { EP_133_DRIVER } from '../../../core';
import type { Provider } from '../../contrib/types';
import { groupPads } from './pads.svelte';
import PadsFace from './PadsFace.svelte';

export const ep133: Provider = {
  id: 'ep-133',
  stageNodes: {
    when: (page) => page.driver === EP_133_DRIVER.id,
    watch: (page) => groupPads.watch(page),
    knows: (page) => groupPads.knows(page),
    face: PadsFace,
  },
};
