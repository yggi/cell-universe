// The library's own actions (decision 034): making pages and bringing them in, offered in the palette everywhere and in
// the heads of the views they serve.
import { editHome, editView, queryOf } from '../views.svelte';
import { askNote, askView } from '../pages.svelte';
import { askNewBundle } from '../organize.svelte';
import { dialogs } from '../dialogs.svelte';
import { makeCrate } from '../organize.svelte';
import { kindsOf } from '../kinds';
import { route } from '../route.svelte';
import { session } from '../session.svelte';
import { theme } from '../theme.svelte';
import { update } from '../update.svelte';
import { exportLibrary } from '../archive';
import { action, type Provider } from './types';

export const library: Provider = {
  id: 'library',
  actions: [
    action({
      id: 'import',
      on: 'library',
      label: 'Import files',
      icon: 'import',
      rank: 'primary',
      views: ['overview', 'recordings', 'scores'],
      idle: true,
      run: () => route.go('import'),
    }),
    action({ id: 'record', on: 'library', label: 'Record', icon: 'record', views: ['overview', 'recordings'], idle: true, run: () => route.go('record') }),
    action({ id: 'compose', on: 'library', label: 'Compose a pack', icon: 'compose', views: ['overview', 'bundles'], idle: true, run: () => route.go('compose') }),
    action({ id: 'note', on: 'library', label: 'New note', icon: 'plus', hint: 'a page of prose', views: ['overview', 'data'], run: () => askNote() }),
    action({ id: 'view', on: 'library', label: 'New view…', icon: 'view', hint: 'a note that lists what a query reads', views: ['data'], run: () => askView() }),
    action({
      id: 'edit-view',
      on: 'view',
      label: 'Edit this view',
      icon: 'edit',
      hint: 'its query, a note of yours',
      rank: 'more',
      when: (s) => kindsOf(s.view).length > 0,
      run: (s) => editView(s.view),
    }),
    action({
      id: 'edit-home',
      on: 'view',
      label: 'Edit the home',
      icon: 'edit',
      hint: 'its blocks and their places, a page of yours',
      rank: 'more',
      when: (s) => s.view === 'overview',
      run: () => editHome(),
    }),
    action({
      id: 'save-view',
      on: 'view',
      label: 'Save as a view…',
      hint: 'a note listing these pages, its query yours to change',
      rank: 'more',
      when: (s) => kindsOf(s.view).length > 0,
      run: (s) => askView(queryOf(s.view).text),
    }),
    action({
      id: 'crate',
      on: 'library',
      label: 'New crate',
      icon: 'plus',
      hint: 'pages by your choosing',
      views: ['overview', 'crates'],
      run: async () => {
        const t = await dialogs.text({ title: 'A new crate', label: 'Title', placeholder: 'Favourites', confirm: 'Make' });
        if (t) await makeCrate(t, []);
      },
    }),
    action({ id: 'bundle', on: 'library', label: 'New bundle', icon: 'plus', hint: 'parts in slots, as one', views: ['bundles'], run: () => askNewBundle() }),
    action({
      id: 'sync',
      on: 'library',
      label: 'Sync now',
      hint: 'with the mirror, or SilverBullet where the library is kept',
      icon: 'sync',
      views: ['overview'],
      when: () => !!session.mirror || !!session.backend,
      run: () => (session.backend ? session.syncBackend() : session.syncNow()),
    }),
    action({
      id: 'export',
      on: 'library',
      label: 'Export the library',
      hint: 'every file as one zip, for the app at another address',
      icon: 'export',
      rank: 'more',
      run: () => exportLibrary(),
    }),
    action({ id: 'theme', on: 'library', label: 'Switch light or dark', idle: true, rank: 'more', run: () => theme.toggle() }),
    action({ id: 'reload', on: 'library', label: 'Reload the app', hint: 'the newest version, the library kept', idle: true, rank: 'more', run: () => update.reload() }),
  ],
};
