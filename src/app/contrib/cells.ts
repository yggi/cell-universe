// The person's cells pages (decision 039): the Cells view offered from the scores and the home, a line beside it in the
// context, and a cells page's body read, heard and rendered by cells in place of the line that only named it.
import { isItem } from '../../core';
import CellsPage from '../CellsPage.svelte';
import { route } from '../route.svelte';
import { action, block, section, type Provider } from './types';

export const cellsProvider: Provider = {
  id: 'cells',
  actions: [
    action({
      id: 'cells',
      on: 'library',
      label: 'Cells',
      glyph: '◇',
      hint: 'your fragments beside the seed',
      views: ['overview', 'scores'],
      idle: true,
      run: () => route.go('cells'),
    }),
    action({ id: 'import-cells', on: 'library', label: 'Import', glyph: '⇣', rank: 'primary', views: ['cells'], idle: true, run: () => route.go('import') }),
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
  blocks: [
    block({ id: 'cells-page', on: 'page', order: 10, replaces: 'cells', when: (s) => isItem(s.page) && !!s.page.cells, component: CellsPage, props: (s) => ({ page: s.page }) }),
  ],
};
