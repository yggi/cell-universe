// Repositories (decision 040): a repository page's body and its removal with an Undo; adding one in the repositories'
// view, by adapter (the folder that mirrors the library, for now); a line beside the view in the context.
import { ADAPTERS, FOLDER } from '../../core';
import RepositoryBlock from '../blocks/RepositoryBlock.svelte';
import { session } from '../session.svelte';
import { action, block, section, type Provider } from './types';

export const repositories: Provider = {
  id: 'repositories',
  actions: [
    action({
      id: 'add-folder',
      on: 'library',
      label: `Add ${FOLDER.label.replace(/^A /, 'a ')}…`,
      glyph: '+',
      hint: 'synced both ways with the library',
      rank: 'primary',
      views: ['repositories'],
      when: () => session.canMirror && !session.mirror,
      run: () => session.pickMirror(),
    }),
    action({
      id: 'remove-repository',
      on: 'page',
      label: 'Remove…',
      danger: true,
      rank: 'more',
      when: (s) => s.page.kind === 'repository',
      run: (s) => s.page.kind === 'repository' && session.removeRepository(s.page),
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
        `This app has ${ADAPTERS.length === 1 ? 'one adapter' : `${ADAPTERS.length} adapters`}: ${ADAPTERS.map((a) => a.label.toLowerCase()).join(', ')}. cells, SilverBullet, a shared library and the web come next (cell-universe#37).`,
        'A credential a repository needs is kept in this browser, never in its page.',
      ],
    }),
  ],
  blocks: [block({ id: 'repository', on: 'page', order: 10, when: (s) => s.page.kind === 'repository', component: RepositoryBlock, props: (s) => ({ page: s.page }) })],
};
