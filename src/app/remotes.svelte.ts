// Remote repositories' pages (decision 040, cell-universe#37 rung 3): a repository in mode `remote` is read where it is,
// never copied, so its pages live here, beside the library's, not in it. The cells repository at the pinned tag is read
// by cells in its worker from the files the app is built with; another tag is fetched from GitHub once and kept in a
// dot folder. A page here is read-only; made the person's, it is copied home, its `source` its place here.
import {
  adapterOf,
  attachmentPath,
  cratedIn,
  isListed,
  auditionedBy,
  draftedBy,
  tierPageOf,
  isPerformancePage,
  type Library,
  CELLS,
  CELLS_TAG,
  cellsAddress,
  freshId,
  homeOf,
  isItem,
  linkTo,
  LOCAL_SPACE,
  repositoryPage,
  SILVERBULLET,
  SILVERBULLET_VERSION,
  spacePages,
  spaceUrl,
  rewrite,
  tagOf,
  under,
  type LibraryPage,
  type RepositoryPage,
} from '../core';
import { cellsAtTag } from '../web/cells/github';
import { remotePages, type RemotePage } from '../web/cells/client';
import { keptFolderOf, keptSpaceFile, spaceListing, spacePageFiles, spaceTexts } from '../web/silverbullet';
import { removeFolder } from '../web/store';
import { cells } from './cells.svelte';
import { dialogs } from './dialogs.svelte';
import { route, viewOf } from './route.svelte';
import { now, session } from './session.svelte';
import { keep } from './changes.svelte';

/** A remote repository's state here: reading, read (how many pages), or why not. */
export interface RemoteState {
  readonly reading: boolean;
  readonly tag?: string;
  /** A space's URL, for a SilverBullet repository. */
  readonly address?: string;
  readonly count: number;
  readonly problem?: string;
  /** Files of cells' the library can't read, named. */
  readonly skipped: readonly string[];
  readonly fetched?: readonly [number, number];
}

/** Where a remote repository is read from. */
interface Source {
  readonly adapter: string;
  readonly address: string;
}

/** One read of a repository: an object of its own, so a read overtaken by a later one of the same source is told apart. */
type Reading = Source;

class Remotes {
  /** Every remote repository's pages, by name. */
  pages = $state.raw(new Map<string, RemotePage>());
  states = $state.raw(new Map<string, RemoteState>());
  /** Each repository being read or read: by what (its adapter and address), and this read of it, so a read overtaken by a later one lets go. */
  private read = new Map<string, Reading>();
  /** A space's files by path, with when each last changed: an attachment's place in the cache. */
  private listed = new Map<string, Map<string, number>>();

  /** A remote page, by name. */
  get(name: string): LibraryPage | undefined {
    return this.pages.get(name)?.page;
  }
  has(name: string): boolean {
    return this.pages.has(name);
  }
  /** A remote page's text, as its repository holds it. */
  text(name: string): string | undefined {
    return this.pages.get(name)?.text;
  }
  /** Whether the adapter made the page (a crate, a bundle), so there is nothing of the repository's to copy. */
  made(name: string): boolean {
    return !!this.pages.get(name)?.made;
  }
  /** A repository's pages: everything under its page's name. */
  of(root: string): LibraryPage[] {
    return [...this.pages.values()].filter((p) => under(root, p.page.name)).map((p) => p.page);
  }
  /** The repository a remote page is in. */
  rootOf(name: string): string | undefined {
    return [...this.read.keys()].find((root) => under(root, name));
  }
  get all(): LibraryPage[] {
    return [...this.pages.values()].map((p) => p.page);
  }

  /** Read the library's remote repositories (cells, SilverBullet) that aren't read yet, and forget those removed. */
  sync(): void {
    const repos = session.pages.filter((p): p is RepositoryPage => p.kind === 'repository' && (p.adapter === CELLS.id || p.adapter === SILVERBULLET.id) && p.mode === 'remote');
    const want = new Map(repos.map((r) => [r.name, { adapter: r.adapter, address: r.address ?? (r.adapter === CELLS.id ? cellsAddress(CELLS_TAG) : LOCAL_SPACE) }]));
    const same = (a: Source | undefined, b: Source | undefined) => !!a && !!b && a.adapter === b.adapter && a.address === b.address;
    for (const root of [...this.read.keys()]) if (!same(want.get(root), this.read.get(root))) this.drop(root);
    for (const [root, source] of want) {
      if (this.read.has(root)) continue;
      const reading: Reading = { ...source };
      this.read.set(root, reading);
      void (source.adapter === SILVERBULLET.id ? this.loadSpace(root, reading) : this.load(root, reading));
    }
  }

  /** Read a remote repository again: its pages forgotten, then read as it is now. */
  reread(root: string): void {
    this.drop(root);
    this.sync();
  }

  private set(root: string, s: RemoteState): void {
    this.states = new Map(this.states).set(root, s);
  }

  /**
   * A remote page's attachment, fetched from its space when it is first wanted and kept in the home's hidden `.remote/`
   * by the space and the time the space last changed it, so it is heard again with no network; read again, a space's
   * kept files are let go.
   */
  file(name: string, attachment: string): Promise<Uint8Array> {
    const root = this.rootOf(name);
    const address = root && this.states.get(root)?.address;
    if (!root || !address) return Promise.reject(new Error(`${name} keeps no file here: its repository has none to fetch`));
    const path = attachmentPath(name, attachment).slice(root.length + 1);
    const version = String(this.listed.get(root)?.get(path) ?? 0);
    return keptSpaceFile(session.store, keptFolderOf(address), address, path, version);
  }

  private drop(root: string): void {
    const address = this.states.get(root)?.address;
    if (address && session.store) void removeFolder(session.store, keptFolderOf(address)).catch(() => undefined);
    this.listed.delete(root);
    this.read.delete(root);
    this.pages = new Map([...this.pages].filter(([name]) => !under(root, name)));
    const states = new Map(this.states);
    states.delete(root);
    this.states = states;
  }

  /** Whether this read is still the root's: neither dropped nor overtaken by a later one. */
  private current(root: string, reading: Reading): boolean {
    return this.read.get(root) === reading;
  }

  /** A root's pages replaced by what was read now: one gone from the repository is gone here. */
  private replace(root: string, got: readonly RemotePage[]): void {
    const pages = new Map([...this.pages].filter(([name]) => !under(root, name)));
    for (const p of got) pages.set(p.page.name, p);
    this.pages = pages;
  }

  private async load(root: string, reading: Reading): Promise<void> {
    const { address } = reading;
    const tag = tagOf(address);
    if (!tag) return this.set(root, { reading: false, count: 0, skipped: [], problem: `cells is added by a tag, github:yggi/cells#${CELLS_TAG}, not ${address}` });
    this.set(root, { reading: true, tag, count: 0, skipped: [] });
    try {
      const files =
        tag === CELLS_TAG || !session.store
          ? undefined
          : await cellsAtTag(session.store, tag, (done, of) => this.current(root, reading) && this.set(root, { reading: true, tag, count: 0, skipped: [], fetched: [done, of] }));
      const got = await remotePages(root, files);
      if (!this.current(root, reading)) return;
      this.replace(root, got.pages);
      this.set(root, { reading: false, tag, count: got.pages.length, skipped: got.problems });
    } catch (e) {
      if (this.current(root, reading)) this.set(root, { reading: false, tag, count: 0, skipped: [], problem: e instanceof Error ? e.message : String(e) });
    }
  }

  /** A SilverBullet space read where it is (decision 058): its listing, then its pages, read as the library reads a page. */
  private async loadSpace(root: string, reading: Reading): Promise<void> {
    const space = spaceUrl(reading.address, location.origin);
    if (typeof space !== 'string') return this.set(root, { reading: false, count: 0, skipped: [], problem: space.problem });
    this.set(root, { reading: true, address: space, count: 0, skipped: [] });
    try {
      const files = await spaceListing(space);
      if (!this.current(root, reading)) return;
      this.listed.set(root, new Map(files.map((f) => [f.name, f.lastModified])));
      const { texts, skipped } = await spaceTexts(
        space,
        spacePageFiles(files),
        (done, of) => this.current(root, reading) && this.set(root, { reading: true, address: space, count: 0, skipped: [], fetched: [done, of] }),
      );
      if (!this.current(root, reading)) return;
      const got = spacePages(root, texts);
      this.replace(root, got.pages);
      this.set(root, { reading: false, address: space, count: got.pages.length, skipped: [...skipped, ...got.problems] });
    } catch (e) {
      if (this.current(root, reading)) this.set(root, { reading: false, address: space, count: 0, skipped: [], problem: e instanceof Error ? e.message : String(e) });
    }
  }

  /** A SilverBullet space added, remote and read-only: its page written, its address `/sb` where the local stack serves the app beside it. */
  async addSpace(): Promise<boolean> {
    const address = await dialogs.text({
      title: 'Add a SilverBullet space',
      body: `A SilverBullet ${SILVERBULLET_VERSION} space, read where it is, never copied: another space of the server this app is served beside, made in its Dashboard at /spaces/<name>${session.backend ? '' : `, or ${LOCAL_SPACE}, the space the local stack serves`}. A space on another origin can't be read from here, since SilverBullet allows no other site. Sign in to SilverBullet in this browser first.`,
      label: 'Address',
      value: session.backend ? '' : LOCAL_SPACE,
      confirm: 'Add',
      check: (t) => {
        const u = spaceUrl(t, location.origin);
        if (typeof u !== 'string') return u.problem;
        if (new URL(u).origin !== location.origin) return `A space on another origin than ${location.origin} can't be read from here: SilverBullet allows no other site`;
        return u === session.backend?.space ? 'This space keeps the library itself: its pages are already here' : null;
      },
    });
    if (address === null) return false;
    return session.task('Adding the space…', async () => {
      const r = repositoryPage({ title: 'SilverBullet', adapter: SILVERBULLET.id, address: address.trim(), mode: 'remote', access: 'read', added: now() }, session.taken);
      await keep({ say: `The space at ${address.trim()} added.`, write: [{ path: `${r.name}.md`, data: r.text }] });
      route.go('repositories', r.name);
    });
  }

  /** The cells repository added: its page written, at the tag this app pins, or another the person names. */
  async addCells(): Promise<boolean> {
    const tag = await dialogs.text({
      title: 'Add cells',
      body: `cells' examples and its seed of fragments, read where they are, never copied. ${CELLS_TAG} is the tag this app is built with, read with no network; another is fetched from GitHub once.`,
      label: 'Tag',
      value: CELLS_TAG,
      confirm: 'Add',
      check: (t) => (/^v?\d+\.\d+\.\d+$/.test(t.trim()) ? null : `A tag of cells, as ${CELLS_TAG}`),
    });
    if (tag === null) return false;
    const at = tag.trim().startsWith('v') ? tag.trim() : `v${tag.trim()}`;
    return session.task('Adding cells…', async () => {
      const r = repositoryPage(
        { title: at === CELLS_TAG ? 'cells' : `cells ${at}`, adapter: CELLS.id, address: cellsAddress(at), mode: 'remote', access: 'read', added: now() },
        session.taken,
      );
      await keep({ say: `cells ${at} added.`, write: [{ path: `${r.name}.md`, data: r.text }] });
      route.go('repositories', r.name);
    });
  }

  /**
   * A remote page made the person's (decision 040): copied home under `cells/`, its `source` its place there; a
   * fragment takes a fresh id, since cells refuses a layer that files a seed's id (decision 039).
   */
  makeMine(name: string): Promise<boolean> {
    return session.task('Making it yours…', async () => {
      const r = this.pages.get(name);
      const root = this.rootOf(name);
      if (!r || !root || r.made) throw new Error('Only a page of the repository’s own is copied home.');
      let text = r.text;
      text = rewrite(text, 'source', () => JSON.stringify(linkTo(name)), 'source', JSON.stringify(linkTo(name))) ?? text;
      const page = r.page;
      if (isItem(page) && page.cells?.role === 'fragment') {
        const ids = new Set([...cells.entries.map((e) => e.id), ...session.pages.flatMap((p) => (isItem(p) && p.cells?.role === 'fragment' ? [p.cells.id] : []))]);
        const id = freshId(page.cells.id ?? 'fragment', (x) => ids.has(x));
        text = rewrite(text, 'id', () => id) ?? text;
        if (page.meta.title === undefined) text = rewrite(text, 'title', () => '', 'title', JSON.stringify(id)) ?? text;
      }
      const base = homeOf(root, name);
      let home = base;
      for (let i = 2; session.library?.pages.has(home); i++) home = `${base}-${i}`;
      await keep({ say: `${page.title} is yours, in ${home}.`, write: [{ path: `${home}.md`, data: text }] });
      route.go(viewOf(page.kind), home);
    });
  }
}

export const remotes = new Remotes();

const crated = new WeakMap<Library, Set<string>>();
/**
 * Whether a page stands in the app's lists or is for reference (decision 043): at home, listed; in a remote repository,
 * listed where the person may write it, its repository lists its kind (its page's `lists`, else its adapter's, decision
 * 044), or a crate of theirs holds it.
 */
export function listed(page: LibraryPage): boolean {
  const lib = session.library;
  if (!lib) return true;
  // (a kept performance is read on its score's page, at home too, #272; an audition and a draft on theirs, decisions 210 and 211; a device's page kept as text is that page, decision 221)
  if (lib.pages.has(page.name)) return !isPerformancePage(page) && auditionedBy(page) === undefined && draftedBy(page) === undefined && !tierPageOf(page, (n) => lib.pages.get(n));
  let inCrates = crated.get(lib);
  if (!inCrates) crated.set(lib, (inCrates = cratedIn(lib.pages.values())));
  return isListed(page, {
    crated: inCrates,
    remote: (name) => {
      const root = remotes.rootOf(name);
      const repository = root ? lib.pages.get(root) : undefined;
      return repository?.kind === 'repository' ? { repository, adapter: adapterOf(repository.adapter), made: remotes.made(name) } : undefined;
    },
  });
}

/** Every page a query may read: the library's, then every remote repository's (decision 043). */
export const everyPage = (): LibraryPage[] => [...(session.library?.pages.values() ?? []), ...remotes.all];

/** A page by name: the library's, else a remote repository's. */
export const pageNamed = (name: string): LibraryPage | undefined => session.library?.pages.get(name) ?? remotes.get(name);
