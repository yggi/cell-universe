// The seed and the tools built on it (decision 048): the seed added to the library, an event processor's page run over a
// score, and a sound auditioned over the pages tagged `audition` (a driver places the audition where it plays, as the
// Circuit Tracks' editor does).
import { addSeed, isEventProcessor } from '../auditions.svelte';
import ProcessorView from '../ProcessorView.svelte';
import { action, block, type Provider } from './types';

export const seed: Provider = {
  id: 'seed',
  actions: [
    action({
      id: 'add-seed',
      on: 'library',
      label: 'Add the seed',
      icon: 'sparkle',
      hint: 'drums, sounds, scores and processors to start from; nothing of yours is overwritten',
      views: ['overview', 'recordings', 'scores', 'processors'],
      rank: 'more',
      run: () => addSeed(),
    }),
  ],
  blocks: [block({ id: 'processor', on: 'page', order: 10, when: (s) => isEventProcessor(s.page), component: ProcessorView, props: (s) => ({ page: s.page }) })],
};
