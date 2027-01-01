// The person's cells pages (decision 039): the Cells view offered from the scores and the home, a line beside it in the
// context, a cells page's body read by cells in place of the line that only named it, and its actions: heard, rendered,
// opened among the fragments nearest it (decision 042); an instrument of cells played from its page, its keys auto-playing
// an audition on it, its knobs there (decisions 122 and 125).
import { converterOf, isItem, type ItemPage } from '../../core';
import { cellsTarget, cellsTargets, isCellsProcessor } from '../auditions.svelte';
import CellsPage from '../CellsPage.svelte';
import InstrumentPanel from '../InstrumentPanel.svelte';
import { instrument, isCellsInstrument } from '../instrument.svelte';
import { hands } from '../hands.svelte';
import { HELD_ARP } from '../../core/cells/hands';
import CellsView from '../CellsView.svelte';
import { cells, HEAR_SECONDS } from '../cells.svelte';
import { route } from '../route.svelte';
import { everyPage } from '../remotes.svelte';
import { renderSamples } from '../samples.svelte';
import { action, block, section, type Provider } from './types';
import { playableOf } from './index';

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
      id: 'cells-render',
      on: 'page',
      remote: true,
      label: 'Render to a recording',
      icon: 'render',
      hint: 'up to 30 s, under recordings/rendered',
      // (an instrument is rendered note by note instead, a kit whole until its drums are, decision 128)
      when: (s) => isItem(s.page) && !!s.page.cells && !(isCellsInstrument(s.page) && !s.page.tags.includes('drums')),
      run: (s) => isItem(s.page) && cells.renderPage(s.page),
    }),
    action({
      id: 'cells-samples',
      on: 'page',
      remote: true,
      label: 'Render samples',
      icon: 'render',
      hint: 'each note over its range, a recording with its note, gathered in a crate',
      // (a patch of another engine as its converter writes it for each key, decision 226)
      when: (s) => isItem(s.page) && ((isCellsInstrument(s.page) && !s.page.tags.includes('drums')) || !!converterOf(s.page)),
      run: (s) => isItem(s.page) && renderSamples(s.page),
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
  // an instrument of cells plays here at once: no precondition, its keys auto-playing on it (decisions 123 and 125) and
  // played by hand, pressed into it on cells' live shell note for note (#202 rung 3, cells' decision 129)
  playables: (page) => {
    if (!isItem(page) || !isCellsInstrument(page)) return undefined;
    const low = page.tags.includes('drums') || page.tags.includes('bass') ? 36 : 48;
    const voice = cellsTarget(page);
    const send = (data: readonly number[]) => hands.send(page.name, voice, data, instrument.knobs[page.name]);
    const drums = page.tags.includes('drums');
    // (a pitched one's keys may go through cells' arpeggiator over the keys held, #158, or a processor's page, #272)
    const choices = drums
      ? undefined
      : {
          label: 'Its keys play',
          options: [
            { value: '', label: 'note for note' },
            { value: HELD_ARP, label: 'through the arpeggiator' },
            // (every processor written in cells, over a score's `&in` or the keys' `&held`: the keys held its input, #272)
            ...everyPage()
              .filter((p): p is ItemPage => isItem(p as ItemPage) && (p as ItemPage).kind === 'processor' && isCellsProcessor(p as ItemPage))
              .sort((a, b) => a.title.localeCompare(b.title))
              .map((p) => ({ value: p.name, label: `through ${p.title}` })),
          ],
          value: hands.through[page.name] ?? '',
          choose: (v: string) => hands.choose(page.name, v || undefined),
        };
    return { lines: [], fix: () => {}, keys: { low, high: low + 24, label: `${page.title}’s keys`, send }, voice, ...(choices ? { choices } : {}) };
  },
  screens: [{ view: 'cells', component: CellsView, holds: (p) => isItem(p) && !!p.cells, icon: 'cells' }],
  blocks: [
    block({ id: 'cells-page', on: 'page', order: 10, replaces: 'cells', when: (s) => isItem(s.page) && !!s.page.cells, component: CellsPage, props: (s) => ({ page: s.page }) }),
    block({
      id: 'cells-instrument',
      on: 'page',
      order: 5,
      // (on its play panel's front panel where it has one, decision 190)
      when: (s) => isItem(s.page) && isCellsInstrument(s.page) && !playableOf(s.page),
      component: InstrumentPanel,
      props: (s) => ({ page: s.page }),
    }),
  ],
};
