// What any page offers (decision 034): its file and its page to download, a new title, a new place, a copy, a bundle
// to go in, and its deletion; a pack opened in the composer, a crate composed into one.
import { compositionOf, isSnapshot, PACK_LAYOUT, slotted } from '../../core';
import { composable, composeFrom, openInComposer } from '../composer.svelte';
import { pageNamed } from '../remotes.svelte';
import { downloadFile, downloadPage } from '../edits.svelte';
import { askBundle, askCrate, askMove } from '../organize.svelte';
import { askDelete, askTitle, duplicate } from '../pages.svelte';
import { isKept } from '../host-page';
import { route } from '../route.svelte';
import { tierEdit } from '../device/tier-edit.svelte';
import { action, type Provider } from './types';
import type { LibraryPage } from '../../core';

const hasFile = (p: LibraryPage) => 'attachment' in p && !!p.attachment;
const isPack = (p: LibraryPage) => p.kind === 'bundle' && (p.layout === PACK_LAYOUT || (p.layout === undefined && p.device === undefined && Object.keys(p.slots).length > 0));

/** A crate's members that are in the library. */
const membersOf = (p: LibraryPage): LibraryPage[] => (p.kind === 'crate' ? p.members.map(pageNamed).filter((x): x is LibraryPage => !!x) : []);

export const page: Provider = {
  id: 'page',
  actions: [
    action({
      id: 'compose',
      on: 'page',
      label: 'Open in the composer',
      icon: 'compose',
      rank: 'primary',
      when: (s) => isPack(s.page),
      idle: true,
      run: async ({ page: p }) => {
        if (p.kind === 'bundle') await openInComposer(compositionOf(p), false);
      },
    }),
    action({
      id: 'compose-crate',
      on: 'page',
      label: 'Compose a pack of it',
      icon: 'compose',
      hint: 'its samples and patches in a new Circuit Tracks pack',
      when: (s) => s.page.kind === 'crate' && composable(membersOf(s.page)),
      idle: true,
      run: ({ page: p }) => composeFrom(p.title, membersOf(p)),
    }),
    action({ id: 'file', on: 'page', label: 'File', icon: 'export', hint: 'its attachment, as it is', when: (s) => hasFile(s.page), run: (s) => downloadFile(s.page) }),
    action({
      id: 'edit-tier',
      on: 'page',
      label: 'Edit this page',
      icon: 'edit',
      hint: 'its blocks and their order, a text of yours',
      rank: 'more',
      idle: true,
      when: (s) => s.page.kind === 'device' && isKept(s.page) && route.page === s.page.name && !!route.tier,
      run: (s) => void (tierEdit.at = s.page.name),
    }),
    action({ id: 'rename', on: 'page', label: 'Rename…', rank: 'more', key: 'F2', when: (s) => isKept(s.page), run: (s) => askTitle(s.page) }),
    action({ id: 'move', on: 'page', label: 'Move…', hint: 'its folder and file name', rank: 'more', when: (s) => isKept(s.page), run: (s) => askMove(s.page) }),
    action({ id: 'duplicate', on: 'page', label: 'Duplicate', rank: 'more', when: (s) => isKept(s.page) && !hasFile(s.page), run: (s) => duplicate(s.page) }),
    action({
      id: 'bundle',
      on: 'page',
      label: 'Put in a bundle…',
      rank: 'more',
      when: (s) => isKept(s.page) && s.page.kind !== 'device' && !isSnapshot(s.page),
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
    action({ id: 'download', on: 'page', label: 'Download the page', icon: 'export', rank: 'more', when: (s) => isKept(s.page), run: (s) => downloadPage(s.page) }),
    action({ id: 'delete', on: 'page', label: 'Delete…', rank: 'more', danger: true, when: (s) => isKept(s.page), run: (s) => askDelete(s.page) }),
  ],
};
