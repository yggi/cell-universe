// What the MultiStomp's driver brings to the app: the patch it plays at the nodes of its Stage (cell-universe#442).
import { MS_70CDR_DRIVER } from '../../../core';
import type { Provider } from '../../contrib/types';
import { msPatches } from './patch.svelte';
import SlotFace from './SlotFace.svelte';

export const zoomMs: Provider = {
  id: 'zoom-ms',
  stageNodes: {
    when: (page) => page.driver === MS_70CDR_DRIVER.id,
    watch: (page) => msPatches.watch(page),
    knows: (page) => msPatches.knows(page),
    face: SlotFace,
  },
};
