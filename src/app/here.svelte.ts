// Where the person is, as subjects (decision 034): the library always; the open view, or the open tag, or the open
// page, or the open folder (decision 108); the ticked pages nearest of all. What a provider offers is asked of these.
import { isHost, isNow, type LibraryPage } from '../core';
import { hostPage } from './host-page';
import { setups } from './setups.svelte';
import type { Subject } from './contrib/types';
import { route } from './route.svelte';
import { selection } from './selection.svelte';
import { pageNamed } from './remotes.svelte';
import { folderAt } from './folders.svelte';

class Here {
  readonly page = $derived<LibraryPage | undefined>(
    route.view === 'devices' && isHost(route.page ?? undefined)
      ? hostPage()
      : route.view === 'setups' && isNow(route.page ?? undefined) && !pageNamed(route.page!)
        ? setups.nowPage()
        : route.page && route.view !== 'tags' && route.view !== 'folders'
          ? pageNamed(route.page)
          : undefined,
  );
  /** The open folder, on the Folders view: the library's top when no path is named. */
  readonly folder = $derived(route.view === 'folders' ? folderAt(route.page ?? '') : undefined);
  /** The nearest subject: the page, the tag, the folder, or the view. */
  readonly subject = $derived<Subject>(
    this.page
      ? { type: 'page', page: this.page }
      : route.view === 'tags' && route.page
        ? { type: 'tag', tag: route.page }
        : this.folder
          ? { type: 'folder', folder: this.folder }
          : { type: 'view', view: route.view },
  );
  /** The ticked pages, nearer still when there are any (decision 036). */
  readonly selected = $derived<Subject | undefined>(
    selection.pages.length ? { type: 'pages', pages: selection.pages, ...(this.page?.kind === 'crate' ? { in: this.page } : {}) } : undefined,
  );
}
export const here = new Here();
