// A folder's page as providers make it (decision 108): the folders in it, then its pages on an atlas or in a table; a
// folder narrows the tree to it. Another provider adds a block for a folder as a page's are added (decision 037), with
// `on: 'folder'`.
import FolderFolders from '../folder/FolderFolders.svelte';
import FolderPages from '../folder/FolderPages.svelte';
import { find } from '../find.svelte';
import { route } from '../route.svelte';
import { action, block, type Provider } from './types';

export const folders: Provider = {
  id: 'folders',
  blocks: [
    block({ id: 'folder-folders', on: 'folder', order: 10, when: (s) => s.folder.folders.length > 0, component: FolderFolders }),
    block({ id: 'folder-pages', on: 'folder', order: 20, component: FolderPages }),
  ],
  actions: [
    action({
      id: 'folder-up',
      on: 'folder',
      label: 'Up',
      hint: 'The folder this one is in',
      when: (s) => !!s.folder.path,
      idle: true,
      remote: true,
      rank: 'shown',
      run: (s) => route.go('folders', s.folder.path.includes('/') ? s.folder.path.slice(0, s.folder.path.lastIndexOf('/')) : null),
    }),
    action({
      id: 'folder-narrow',
      on: 'folder',
      label: 'Narrow the tree to it',
      hint: 'Show only what is kept in this folder in the tree',
      when: (s) => !!s.folder.path,
      idle: true,
      remote: true,
      rank: 'more',
      run: (s) => (find.folder = s.folder.path),
    }),
  ],
};
