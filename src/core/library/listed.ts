/**
 * Listed or for reference (decision 043): whether a page stands in the lists the app opens on (its kind's view, the
 * tree's heads) or only where it is asked for (its repository, a query that names it). A page at home is the person's
 * and listed. A remote repository's page is for reference unless the person may write it, its repository lists its kind
 * (its page's `lists`, decision 044, or else its adapter's),
 * or the person put it in a crate of theirs: what you may write is yours, what you only read is for reference until you
 * choose it. A snapshot, a kept performance and an audition are never listed: each is read on the page it is of. Pure; a view asks it as the query field `listed`.
 */
import { auditionedBy } from '../format/audition';
import { draftedBy } from '../format/draft';
import { isSnapshot, type LibraryPage, type RepositoryPage } from '../format/library';
import { mayWrite, type Adapter } from '../repositories/repository';
import { isPerformancePage } from '../perform/performance';

/** Where a remote page is: its repository's page and that repository's adapter, if the app has it. */
export interface RemotePlace {
  readonly repository: Pick<RepositoryPage, 'name' | 'access' | 'editable' | 'lists'>;
  readonly adapter: Pick<Adapter, 'writes' | 'lists'> | undefined;
  /** Whether the adapter made the page (a folder's crate), with nothing to write back to. */
  readonly made?: boolean;
}

/** What `listed` asks: where a page is when it isn't at home, and the pages the person's crates hold. */
export interface ListedAsk {
  readonly remote: (name: string) => RemotePlace | undefined;
  readonly crated: ReadonlySet<string>;
}

export function isListed(page: LibraryPage, ask: ListedAsk): boolean {
  // a snapshot is its device's history, read on the device's page, never a list's (decision 087)
  if (isSnapshot(page)) return false;
  // a kept performance is how its score plays, read on the score's page, never Processors' list (#272)
  if (isPerformancePage(page)) return false;
  // an audition is how its page is heard, read there (decision 210)
  if (auditionedBy(page) !== undefined) return false;
  // a draft is what its page has open, listed among the open changes (decision 211)
  if (draftedBy(page) !== undefined) return false;
  const place = ask.remote(page.name);
  if (!place) return true;
  if (ask.crated.has(page.name)) return true;
  if ((place.repository.lists ?? place.adapter?.lists)?.includes(page.kind)) return true;
  return mayWrite(place.repository, page.name.slice(place.repository.name.length + 1), place.adapter, { made: !!place.made });
}

/** Every page a crate of the person's holds, by name. */
export function cratedIn(pages: Iterable<LibraryPage>): Set<string> {
  const out = new Set<string>();
  for (const p of pages) if (p.kind === 'crate') for (const m of p.members) out.add(m);
  return out;
}
