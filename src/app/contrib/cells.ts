// The person's cells pages (decision 039): the Cells view offered from the scores and the home, a line beside it in the
// context, a cells page's body read by cells in place of the line that only named it, and its actions: heard, rendered,
// opened among the fragments nearest it (decision 042); an instrument of cells heard over an audition chosen on its page,
// its knobs there (decision 122).
import { isItem } from '../../core';
import { cellsTargets } from '../auditions.svelte';
import CellsPage from '../CellsPage.svelte';
import InstrumentPanel from '../InstrumentPanel.svelte';
import { instrument, isCellsInstrument } from '../instrument.svelte';
import CellsView from '../CellsView.svelte';
import { cells, HEAR_SECONDS } from '../cells.svelte';
import { playback } from '../playback.svelte';
import { route } from '../route.svelte';
import { action, block, section, type Provider } from './types';

export const cellsProvider: Provider = {
  id: 'cells',
  actions: [
    action({
      id: 'cells',
      on: 'library',
      label: 'Cells',
      icon: 'cells',
      hint: 'your fragments beside the seed',
      views: ['overview', 'scores'],
      idle: true,
      run: () => route.go('cells'),
    }),
    action({
      id: 'cells-hear',
      on: 'page',
      remote: true,
      label: 'Hear',
      icon: 'play',
      hint: `${HEAR_SECONDS} s, by cells`,
      rank: 'primary',
      idle: true,
      when: (s) => isItem(s.page) && !!s.page.cells && !isCellsInstrument(s.page) && cells.heard !== s.page.name,
      run: (s) => isItem(s.page) && cells.hearPage(s.page),
    }),
    action({
      id: 'instrument-hear',
      on: 'page',
      remote: true,
      label: 'Hear',
      icon: 'play',
      hint: 'over what its panel names, its knobs as set there',
      rank: 'primary',
      idle: true,
      when: (s) => isItem(s.page) && isCellsInstrument(s.page) && !instrument.playing(s.page),
      run: (s) => isItem(s.page) && instrument.hear(s.page),
    }),
    action({
      id: 'instrument-stop',
      on: 'page',
      remote: true,
      label: 'Stop',
      icon: 'stop',
      rank: 'primary',
      idle: true,
      when: (s) => isItem(s.page) && isCellsInstrument(s.page) && instrument.playing(s.page),
      run: () => playback.stop(),
    }),
    action({
      id: 'cells-stop',
      on: 'page',
      remote: true,
      label: 'Stop',
      icon: 'stop',
      rank: 'primary',
      idle: true,
      when: (s) => cells.heard === s.page.name,
      run: () => cells.quiet(),
    }),
    action({
      id: 'cells-render',
      on: 'page',
      remote: true,
      label: 'Render to a recording',
      icon: 'render',
      hint: 'up to 30 s, under recordings/rendered',
      when: (s) => isItem(s.page) && !!s.page.cells,
      run: (s) => isItem(s.page) && cells.renderPage(s.page),
    }),
    action({
      id: 'cells-near',
      on: 'page',
      remote: true,
      label: 'Similar in Cells',
      icon: 'cells',
      hint: 'the Cells view opened on it: the fragments nearest it by sound, each heard there',
      idle: true,
      when: (s) => isItem(s.page) && s.page.cells?.role === 'fragment' && typeof s.page.meta.id === 'string',
      run: (s) => {
        cells.focus = String(s.page.meta.id);
        route.go('cells');
      },
    }),
    action({ id: 'import-cells', on: 'library', label: 'Import', icon: 'import', rank: 'primary', views: ['cells'], idle: true, run: () => route.go('import') }),
  ],
  sections: [
    section({
      id: 'cells',
      on: 'view',
      title: 'Cells',
      views: ['cells'],
      text: [
        'Your fragments and pieces are read, placed and heard by cells in a worker; nothing in them is changed here.',
        'A fragment of yours takes the facet of its folder, `cells/bass/` a bass line’s; one with none is offered a folder to be filed under.',
      ],
    }),
  ],
  auditionTargets: cellsTargets,
  screens: [{ view: 'cells', component: CellsView, holds: (p) => isItem(p) && !!p.cells, icon: 'cells' }],
  blocks: [
    block({ id: 'cells-page', on: 'page', order: 10, replaces: 'cells', when: (s) => isItem(s.page) && !!s.page.cells, component: CellsPage, props: (s) => ({ page: s.page }) }),
    block({
      id: 'cells-instrument',
      on: 'page',
      order: 5,
      when: (s) => isItem(s.page) && isCellsInstrument(s.page),
      component: InstrumentPanel,
      props: (s) => ({ page: s.page }),
    }),
  ],
};
