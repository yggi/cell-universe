// The person's cells pages (decision 039): the Cells view offered from the scores and the home, a line beside it in the
// context, a cells page's body read by cells in place of the line that only named it, and its actions: heard, rendered,
// opened among its neighbours (decision 042); a cells instrument's page auditioned, the library's auditions heard
// through it (decision 052).
import { isItem, type ItemPage } from '../../core';
import Audition from '../Audition.svelte';
import { cellsTargets } from '../auditions.svelte';
import { auditionTargets } from './index';
import CellsPage from '../CellsPage.svelte';
import CellsView from '../CellsView.svelte';
import { cells, HEAR_SECONDS } from '../cells.svelte';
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
      when: (s) => isItem(s.page) && !!s.page.cells && cells.heard !== s.page.name,
      run: (s) => isItem(s.page) && cells.hearPage(s.page),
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
      label: 'Its neighbours in Cells',
      icon: 'cells',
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
      id: 'cells-audition',
      on: 'page',
      order: 20,
      // the library's auditions through the instrument of cells' library the page takes, rendered by cells, the other targets beside it; a kit's, its drum scores
      when: (s) => isItem(s.page) && s.page.kind === 'instrument' && !!s.page.cells,
      component: Audition,
      props: (s) => {
        const page = s.page as ItemPage;
        return { targets: auditionTargets(), chosen: page.name };
      },
    }),
  ],
};
