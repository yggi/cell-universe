// The seed and the tools built on it (decision 049): the seed added to the library, an event processor's page run over a
// score, and a sound auditioned over the pages tagged `audition` (a driver places the audition where it plays, as the
// Circuit Tracks' editor does); a score's or a processor's own page heard through every target declared now, cells'
// instruments always, a device's synths while it is online (decision 052).
import type { ItemPage } from '../../core';
import Audition from '../Audition.svelte';
import { addSeed, chosenFor, isEventProcessor, isMidiScore } from '../auditions.svelte';
import ProcessorView from '../ProcessorView.svelte';
import { auditionTargets } from './index';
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
  blocks: [
    block({ id: 'processor', on: 'page', order: 10, when: (s) => isEventProcessor(s.page), component: ProcessorView, props: (s) => ({ page: s.page }) }),
    block({
      id: 'page-audition',
      on: 'page',
      order: 30,
      when: (s) => isMidiScore(s.page) || isEventProcessor(s.page),
      component: Audition,
      props: (s) => {
        const page = s.page as ItemPage;
        const targets = auditionTargets();
        return { targets, plays: [page], chosen: chosenFor(page, targets) };
      },
    }),
  ],
};
