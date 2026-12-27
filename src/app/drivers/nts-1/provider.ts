// What the NTS-1's driver brings to the app: the user units its program plays, by name on its Stage (cell-universe#442).
import { NTS_1_MK2_DRIVER } from '../../../core';
import type { Provider } from '../../contrib/types';
import { ntsUnits } from './units.svelte';

export const nts1: Provider = {
  id: 'nts-1',
  stageNodes: {
    when: (page) => page.driver === NTS_1_MK2_DRIVER.id,
    watch: (page) => ntsUnits.watch(page),
    knows: (page) => ntsUnits.knows(page),
  },
};
