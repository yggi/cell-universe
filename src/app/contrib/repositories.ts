// Repositories (decision 040): a repository page's body and its removal with an Undo; adding one in the repositories'
// view, by adapter (the folder that mirrors the library, cells at a tag, a SilverBullet space); a line beside the view in the context; a remote
// repository's pages read-only, their crates and bundles as tables, a cells page made the person's.
import { ADAPTERS, CELLS, FOLDER, isItem } from '../../core';
import RemoteMembers from '../blocks/RemoteMembers.svelte';
import RepositoryBlock from '../blocks/RepositoryBlock.svelte';
import RemoteSection from '../RemoteSection.svelte';
import { removeRepository } from '../pages.svelte';
import { remotes } from '../remotes.svelte';
import { session } from '../session.svelte';
import { action, block, section, type Provider } from './types';

export const repositories: Provider = {
  id: 'repositories',
  actions: [
    action({
      id: 'add-folder',
      on: 'library',
      label: `Add ${FOLDER.label.replace(/^A /, 'a ')}…`,
      icon: 'plus',
      hint: 'synced both ways with the library',
      rank: 'primary',
      views: ['repositories'],
      when: () => session.canMirror && !session.mirror,
      run: () => session.pickMirror(),
    }),
    action({
      id: 'add-cells',
      on: 'library',
      label: 'Add cells…',
      icon: 'plus',
      hint: 'its examples and its seed of fragments, read-only',
      views: ['repositories'],
      idle: true,
      run: () => remotes.addCells(),
    }),
    action({
      id: 'add-space',
      on: 'library',
      label: 'Add a SilverBullet space…',
      icon: 'plus',
      hint: 'your library on a server, read where it is',
      views: ['repositories'],
      idle: true,
      run: () => remotes.addSpace(),
    }),
    action({
      id: 'make-mine',
      on: 'page',
      label: 'Make it mine',
      icon: 'import',
      hint: 'copied home, to change it',
      rank: 'primary',
      remote: true,
      when: (s) => remotes.has(s.page.name) && !remotes.made(s.page.name) && isItem(s.page) && !!s.page.cells,
      run: (s) => remotes.makeMine(s.page.name),
    }),
    action({
      id: 'remove-repository',
      on: 'page',
      label: 'Remove…',
      danger: true,
      rank: 'more',
      when: (s) => s.page.kind === 'repository',
      run: (s) => s.page.kind === 'repository' && removeRepository(s.page),
    }),
  ],
  sections: [
    section({
      id: 'repositories',
      on: 'view',
      title: 'Repositories',
      views: ['repositories'],
      text: [
        'A repository is a place outside the library that holds pages, added and removed as a device is; its adapter speaks to it as a driver speaks to a device.',
        `This app has ${ADAPTERS.length === 1 ? 'one adapter' : `${ADAPTERS.length} adapters`}: ${ADAPTERS.map((a) => a.label.toLowerCase()).join('; ')}. A shared library and the web come next (cell-universe#37).`,
        `${CELLS.label[0]!.toUpperCase()}${CELLS.label.slice(1)}: its pages are read where they are, never copied, and none is changed; Make it mine copies one home.`,
        'A SilverBullet space is read where it is, with your own sign-in to SilverBullet in this browser: served beside the app by the local stack, it is /sb (tools/local).',
        'A credential a repository needs is kept in this browser, never in its page.',
      ],
    }),
    section({ id: 'remote', on: 'page', title: 'From a repository', order: 0, remote: true, when: (s) => remotes.has(s.page.name), component: RemoteSection }),
  ],
  blocks: [
    block({
      id: 'remote-crate',
      on: 'page',
      order: 10,
      replaces: 'crate',
      when: (s) => s.page.kind === 'crate' && remotes.has(s.page.name),
      component: RemoteMembers,
      props: (s) => ({ page: s.page }),
    }),
    block({
      id: 'remote-bundle',
      on: 'page',
      order: 10,
      replaces: 'bundle',
      when: (s) => s.page.kind === 'bundle' && remotes.has(s.page.name),
      component: RemoteMembers,
      props: (s) => ({ page: s.page }),
    }),
    block({ id: 'repository', on: 'page', order: 10, when: (s) => s.page.kind === 'repository', component: RepositoryBlock, props: (s) => ({ page: s.page }) }),
  ],
};
