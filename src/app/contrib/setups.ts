// What the setups offer (decision 048): each one's match against what is plugged in now as columns of their table, the
// current setup first among them (`#/setups/now`, drawn by the app), and keeping that one as a setup of its own.
import { isNow, MATCH_ORDER, MATCH_WORDS, type LibraryPage, type SetupPage } from '../../core';
import { editPage } from '../pages.svelte';
import { session } from '../session.svelte';
import { setups } from '../setups.svelte';
import { action, type Provider } from './types';

const isSetup = (p: LibraryPage): p is SetupPage => p.kind === 'setup';

export const setupsProvider: Provider = {
  id: 'setups',
  columns: [
    {
      id: 'match',
      label: 'Matches',
      // its rank in `MATCH_ORDER` sorts the current one first; its words show
      value: (p) => (isSetup(p) ? MATCH_ORDER.indexOf(setups.match(p).match) : undefined),
      show: (p) => (isSetup(p) ? MATCH_WORDS[setups.match(p).match] : ''),
      brief: (p) => (isSetup(p) ? MATCH_WORDS[setups.match(p).match] : undefined),
      for: ['setup'],
      order: 3,
    },
    {
      id: 'here',
      label: 'Here',
      value: (p) => (isSetup(p) ? setups.match(p).here.length : undefined),
      show: (p) => {
        if (!isSetup(p)) return '';
        const m = setups.match(p);
        return `${m.here.length} of ${m.here.length + m.away.length}`;
      },
      num: true,
      for: ['setup'],
      order: 4,
    },
    {
      id: 'base',
      label: 'Base',
      // the setup it is a layer on (decision 168), by title
      value: (p) => (isSetup(p) && p.base ? (session.library?.pages.get(p.base)?.title ?? p.base) : undefined),
      for: ['setup'],
      order: 2,
    },
    {
      id: 'against',
      label: 'In the way',
      // what it says must be absent and is there (decision 168)
      value: (p) =>
        isSetup(p) ? setups.match(p).against.map((a) => ('device' in a ? setups.title(a.device) : `${setups.title(a.route.from)} → ${setups.title(a.route.to)}`)) : undefined,
      yields: 2,
      for: ['setup'],
      order: 8,
    },
    {
      id: 'away',
      label: 'Away',
      value: (p) => (isSetup(p) ? setups.match(p).away.map((n) => setups.title(n)) : undefined),
      yields: 2,
      for: ['setup'],
      order: 7,
    },
  ],
  actions: [
    action({
      id: 'keep-now',
      on: 'page',
      label: 'Keep as a setup…',
      icon: 'import',
      rank: 'primary',
      hint: 'what is plugged in now, as a setup of its own, to declare how it is cabled',
      when: (s) => s.page.kind === 'setup' && isNow(s.page.name),
      run: async ({ page }) => void (await editPage('Keeping the setup…', page, (text) => ({ text }), 'declare how its devices are cabled on Routes.')),
    }),
  ],
};
