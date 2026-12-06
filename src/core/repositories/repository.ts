/**
 * Repositories (decision 040): places outside the library that hold pages, each spoken to by an adapter, as a device is
 * by its driver. An adapter's lower rungs are data, as a driver's are: what it is, the modes it offers, whether it can
 * write; its wire is the web layer's (a `Side`, decision 015). Pure.
 */
import { writePage } from '../format/page';
import { FORMAT, type Access, type LibraryPage, type RepositoryMode, type RepositoryPage } from '../format/library';
import { slug, freeName } from '../format/names';
import { CELLS } from './cells';
import { SILVERBULLET } from './silverbullet';

/** An adapter as data: its id (a repository page's `adapter`), what it speaks to, the modes it offers, whether it writes. */
export interface Adapter {
  readonly id: string;
  readonly label: string;
  /** What it is, in a line. */
  readonly about: string;
  /** The modes a repository of it may take, the first its default. */
  readonly modes: readonly RepositoryMode[];
  /** Whether it can put and remove; a store that can't is read-only whatever the person grants. */
  readonly writes: boolean;
  /** The kinds whose pages stand in the app's lists though the person only reads them (decision 043); absent, none. */
  readonly lists?: readonly string[];
}

/** A folder on this computer, picked by the person: the desktop mirror of decision 015, synced both ways. */
export const FOLDER: Adapter = {
  id: 'folder',
  label: 'A folder on this computer',
  about: 'A folder you pick, synced both ways with the library at home: its pages where you can see them, version them or open them in SilverBullet (decision 015).',
  modes: ['sync'],
  writes: true,
};

/** Every adapter the app has, by id. */
export const ADAPTERS: readonly Adapter[] = [FOLDER, CELLS, SILVERBULLET];
export const adapterOf = (id: string): Adapter | undefined => ADAPTERS.find((a) => a.id === id);

/** What a new repository's page says. */
export interface NewRepository {
  readonly title: string;
  readonly adapter: string;
  readonly address?: string;
  readonly mode: RepositoryMode;
  readonly access: Access;
  readonly editable?: readonly string[];
  readonly scope?: string;
  readonly added?: string;
}

/** Where repositories' pages are kept: `repositories/<name>`. */
export const REPOSITORIES = 'repositories';

/** A repository's page, its name under `repositories/` free of the names given, and its text. */
export function repositoryPage(r: NewRepository, taken: (name: string) => boolean): { readonly name: string; readonly text: string } {
  const name = freeName(`${REPOSITORIES}/${slug(r.title, 'repository')}`, taken);
  const adapter = adapterOf(r.adapter);
  const text = writePage({
    frontmatter: {
      kind: 'repository',
      title: r.title,
      adapter: r.adapter,
      ...(r.address !== undefined ? { address: r.address } : {}),
      mode: r.mode,
      access: r.access,
      ...(r.editable?.length ? { editable: [...r.editable] } : {}),
      ...(r.scope !== undefined ? { scope: r.scope } : {}),
      ...(r.added !== undefined ? { added: r.added } : {}),
    },
    body: `\n${adapter ? adapter.about : `A repository spoken to by the adapter ${r.adapter}.`} Its credentials, if it needs any, are kept in the browser, never here (${FORMAT}).\n`,
  });
  return { name, text };
}

/** The repository pages of a library. */
export const repositoriesIn = (pages: Iterable<LibraryPage>): RepositoryPage[] => [...pages].filter((p): p is RepositoryPage => p.kind === 'repository');

/** The page of the folder that mirrors the library: a folder repository synced both ways at this address. */
export const mirrorPageOf = (pages: Iterable<LibraryPage>, folder: string): RepositoryPage | undefined =>
  repositoriesIn(pages).find((r) => r.adapter === FOLDER.id && r.mode === 'sync' && r.address === folder);

/**
 * Whether a path of a repository may be written: the least of three (decision 040). The adapter's (it writes at all, and
 * the store's own word on the page, SilverBullet's `perm`); the repository's grant (`access: write`, and under an
 * `editable` path where it names any); and what the page is (one the adapter made from what is no page is read-only).
 */
export function mayWrite(
  repository: Pick<RepositoryPage, 'access' | 'editable'>,
  path: string,
  adapter: Pick<Adapter, 'writes'> | undefined,
  page: { readonly perm?: 'ro' | 'rw'; readonly made?: boolean } = {},
): boolean {
  if (!adapter?.writes || page.perm === 'ro') return false;
  if (repository.access !== 'write') return false;
  if (repository.editable.length && !repository.editable.some((e) => path === e.replace(/\/$/, '') || path.startsWith(e.endsWith('/') ? e : `${e}/`))) return false;
  return !page.made;
}
