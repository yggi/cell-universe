// What any page offers (decision 034): its file and its page to download, a new title, a new place, a copy, a bundle
// to go in, and its deletion; a pack opened in the composer.
import { compositionOf, isSnapshot, PACK_LAYOUT, slotted } from '../../core';
import { composer } from '../composer.svelte';
import { dialogs } from '../dialogs.svelte';
import { downloadFile, downloadPage } from '../edits.svelte';
import { askBundle, askCrate, askMove } from '../organize.svelte';
import { askDelete, askTitle, duplicate } from '../pages.svelte';
import { route } from '../route.svelte';
import { action, type Provider } from './types';
import type { LibraryPage } from '../../core';

const hasFile = (p: LibraryPage) => 'attachment' in p && !!p.attachment;
const composable = (p: LibraryPage) => p.kind === 'bundle' && (p.layout === PACK_LAYOUT || (p.layout === undefined && p.device === undefined && Object.keys(p.slots).length > 0));

export const page: Provider = {
  id: 'page',
  actions: [
    action({
      id: 'compose',
      on: 'page',
      label: 'Open in the composer',
      icon: 'compose',
      rank: 'primary',
      when: (s) => composable(s.page),
      idle: true,
      run: async ({ page: p }) => {
        if (p.kind !== 'bundle') return;
        if (composer.dirty && composer.current.bundle !== p.name) {
          const yes = await dialogs.ask({
            title: 'Leave the pack being composed?',
            body: `${composer.current.title} has changes not saved; opening ${p.title} sets them aside.`,
            confirm: 'Open',
            danger: true,
          });
          if (!yes) return;
        }
        if (composer.current.bundle !== p.name || !composer.dirty) composer.set(compositionOf(p), false);
        route.go('compose');
      },
    }),
    action({ id: 'file', on: 'page', label: 'File', icon: 'export', hint: 'its attachment, as it is', when: (s) => hasFile(s.page), run: (s) => downloadFile(s.page) }),
    action({ id: 'rename', on: 'page', label: 'Rename…', rank: 'more', key: 'F2', run: (s) => askTitle(s.page) }),
    action({ id: 'move', on: 'page', label: 'Move…', hint: 'its folder and file name', rank: 'more', run: (s) => askMove(s.page) }),
    action({ id: 'duplicate', on: 'page', label: 'Duplicate', rank: 'more', when: (s) => !hasFile(s.page), run: (s) => duplicate(s.page) }),
    action({
      id: 'bundle',
      on: 'page',
      label: 'Put in a bundle…',
      rank: 'more',
      when: (s) => s.page.kind !== 'device' && !isSnapshot(s.page),
      run: (s) => askBundle([s.page.name]),
    }),
    action({
      id: 'crate-all',
      on: 'page',
      label: 'Put all it holds in a crate…',
      rank: 'more',
      when: (s) => s.page.kind === 'bundle' && slotted(s.page.slots).length > 0,
      run: (s) => s.page.kind === 'bundle' && askCrate(slotted(s.page.slots)),
    }),
    action({ id: 'download', on: 'page', label: 'Download the page', icon: 'export', rank: 'more', run: (s) => downloadPage(s.page) }),
    action({ id: 'delete', on: 'page', label: 'Delete…', rank: 'more', danger: true, run: (s) => askDelete(s.page) }),
  ],
};
