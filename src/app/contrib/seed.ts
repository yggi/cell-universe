// The seed and the tools built on it (decision 049): the seed added to the library, an event processor's page run over a
// score (its result performed as a score is, decision 069), and a kept performance's page performing its score.
import { cellsProcessorPage, eventEngineOf, isItem, PERFORM_ENGINE } from '../../core';
import { keep } from '../changes.svelte';
import { route } from '../route.svelte';
import { now, session } from '../session.svelte';
import { addSeed, isAudioCellsProcessor, isEventProcessor } from '../auditions.svelte';
import ProcessorView from '../ProcessorView.svelte';
import AudioThrough from '../AudioThrough.svelte';
import PerformancePage from '../PerformancePage.svelte';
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
      when: (s) => isItem(s.page) && s.page.kind === 'processor' && !!eventEngineOf(s.page.engine)?.piece,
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
    // a processor of audio in cells, a live input played through it (decision 180)
    block({ id: 'through', on: 'page', order: 10, when: (s) => isAudioCellsProcessor(s.page), component: AudioThrough, props: (s) => ({ page: s.page }) }),
    // a kept performance (decision 069): its score performed as kept, changed and kept again
    block({
      id: 'performance',
      on: 'page',
      order: 10,
      when: (s) => isItem(s.page) && s.page.kind === 'processor' && s.page.engine === PERFORM_ENGINE,
      component: PerformancePage,
      props: (s) => ({ page: s.page }),
    }),
  ],
};
