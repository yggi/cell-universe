// The seed and the tools built on it (decision 049): the seed added to the library, an event processor's page run over a
// score, and a sound auditioned over the pages tagged `audition` (a driver places the audition where it plays, as the
// Circuit Tracks' editor does); a score's or a processor's own page heard through every target declared now, cells'
// instruments always, a device's synths while it is online (decision 052).
import { cellsProcessorPage, eventEngineOf, isItem, type ItemPage } from '../../core';
import { keep } from '../changes.svelte';
import { route } from '../route.svelte';
import { now, session } from '../session.svelte';
import Audition from '../Audition.svelte';
import { addSeed, chosenFor, isEventProcessor, isMidiScore } from '../auditions.svelte';
import ProcessorView from '../ProcessorView.svelte';
import { auditionTargets } from './index';
import Perform from '../Perform.svelte';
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
    // an engine's page as the cells piece it plays (decision 066): a page of its own to change from there
    action({
      id: 'processor-in-cells',
      on: 'page',
      label: 'Write it in cells',
      icon: 'cells',
      hint: 'a processor page of engine cells, the piece this one plays',
      rank: 'shown',
      remote: true,
      when: (s) => isItem(s.page) && s.page.kind === 'processor' && !!eventEngineOf(s.page.engine),
      run: (s) => {
        const page = s.page;
        const engine = isItem(page) ? eventEngineOf(page.engine) : undefined;
        if (!engine || !isItem(page)) return;
        return session.task('Writing it in cells…', async () => {
          const made = cellsProcessorPage(page, engine, { taken: session.taken, added: now() });
          await keep({ say: `Wrote ${made.name}.`, write: [made.file] });
          route.go('processors', made.name);
        });
      },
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
    // a score of more than one part, each part on a target of its own, together (decision 069)
    block({ id: 'perform', on: 'page', order: 25, when: (s) => isMidiScore(s.page), component: Perform, props: (s) => ({ page: s.page }) }),
  ],
};
