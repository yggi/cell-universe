// The library's own actions (decision 033): making pages and bringing them in, offered in the palette everywhere and in
// the heads of the views they serve.
import { askNote } from '../pages.svelte';
import { askNewBundle } from '../organize.svelte';
import { dialogs } from '../dialogs.svelte';
import { makeCrate } from '../edits.svelte';
import { route } from '../route.svelte';
import { session } from '../session.svelte';
import { theme } from '../theme.svelte';
import { action, type Provider } from './types';

export const library: Provider = {
  id: 'library',
  actions: [
    action({
      id: 'import',
      on: 'library',
      label: 'Import files',
      glyph: '⇣',
      rank: 'primary',
      views: ['overview', 'recordings', 'scores'],
      idle: true,
      run: () => route.go('import'),
    }),
    action({ id: 'record', on: 'library', label: 'Record', glyph: '●', views: ['overview', 'recordings'], idle: true, run: () => route.go('record') }),
    action({ id: 'compose', on: 'library', label: 'Compose a pack', glyph: '▦', views: ['overview', 'bundles'], idle: true, run: () => route.go('compose') }),
    action({ id: 'note', on: 'library', label: 'New note', glyph: '+', hint: 'a page of prose', views: ['overview', 'data'], run: () => askNote() }),
    action({
      id: 'crate',
      on: 'library',
      label: 'New crate',
      glyph: '+',
      hint: 'pages by your choosing',
      views: ['overview', 'crates'],
      run: async () => {
        const t = await dialogs.text({ title: 'A new crate', label: 'Title', placeholder: 'Favourites', confirm: 'Make' });
        if (t) await makeCrate(t, []);
      },
    }),
    action({ id: 'bundle', on: 'library', label: 'New bundle', glyph: '+', hint: 'parts in slots, as one', views: ['bundles'], run: () => askNewBundle() }),
    action({
      id: 'sync',
      on: 'library',
      label: 'Sync with the mirror',
      glyph: '⇅',
      views: ['overview'],
      when: () => !!session.mirror,
      run: () => session.syncNow(),
    }),
    action({ id: 'theme', on: 'library', label: 'Switch light or dark', idle: true, rank: 'more', run: () => theme.toggle() }),
  ],
};
