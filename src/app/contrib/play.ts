// An instrument played from its page (decision 123): whatever provider plays a page says what stands in the way, each
// line with its fixes, and once they hold, its keys; one panel draws them for every instrument and names none.
import PlayPanel from '../PlayPanel.svelte';
import { playableOf } from './index';
import { block, type Provider } from './types';

export const playProvider: Provider = {
  id: 'play',
  blocks: [
    block({
      id: 'play',
      on: 'page',
      order: 4,
      when: (s) => !!playableOf(s.page),
      component: PlayPanel,
      props: (s) => ({ page: s.page }),
    }),
  ],
};
