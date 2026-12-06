// Where the person is, as subjects (decision 034): the library always; the open view, or the open tag, or the open
// page; the ticked pages nearest of all. What a provider offers is asked of these.
import type { LibraryPage } from '../core';
import type { Subject } from './contrib/types';
import { route } from './route.svelte';
import { selection } from './selection.svelte';
import { session } from './session.svelte';

class Here {
  readonly page = $derived<LibraryPage | undefined>(route.page && route.view !== 'tags' ? session.library?.pages.get(route.page) : undefined);
  /** The nearest subject: the page, the tag, or the view. */
  readonly subject = $derived<Subject>(
    this.page ? { type: 'page', page: this.page } : route.view === 'tags' && route.page ? { type: 'tag', tag: route.page } : { type: 'view', view: route.view },
  );
  /** The ticked pages, nearer still when there are any (decision 036). */
  readonly selected = $derived<Subject | undefined>(
    selection.pages.length ? { type: 'pages', pages: selection.pages, ...(this.page?.kind === 'crate' ? { in: this.page } : {}) } : undefined,
  );
}
export const here = new Here();
