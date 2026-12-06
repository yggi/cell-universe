// The app's state: the open library, its mirror, what it is doing, and what went wrong. One per page.
import {
  FOLDER,
  FORMAT,
  FORMATS,
  LIBRARY_PAGE,
  migrateLibrary,
  mirrorPageOf,
  repositoryPage,
  rewrite,
  type Library,
  type LibraryFile,
  type RepositoryPage,
  type Step,
  type SyncReport,
  type LibraryPage,
} from '../core';
import { canMirror, forgetMirror, pickMirror, readRecord, regrant, rememberedMirror, rememberMirror, storageStanding, syncMirror, writeRecord } from '../web/mirror';
import { browserStore, load, readBytes, removeFiles, writeFiles, type Store } from '../web/store';
import { dialogs } from './dialogs.svelte';
import { notify, type Notice } from './notify.svelte';

/** The mirror as the app shows it: its folder, whether it may be written without a click, and its last sync. */
export interface MirrorView {
  readonly folder: FileSystemDirectoryHandle;
  readonly granted: boolean;
  readonly synced?: string;
  readonly report?: SyncReport;
}

/** A running task's own words: what it is, how far it got, what it did. */
export interface TaskWords {
  readonly what: string;
  progress: string;
  said: string;
}

class Session {
  store = $state<Store | null>(null);
  library = $state<Library | null>(null);
  mirror = $state<MirrorView | null>(null);
  storage = $state<{ persisted: boolean; used?: number; quota?: number } | null>(null);
  /** What the latest action found wrong (an import's files it couldn't read), until dismissed or the next one says. */
  problems = $state<readonly string[]>([]);
  /** The tasks running, the latest last: each its own words, so one ending never clears another's. */
  #tasks = $state<TaskWords[]>([]);
  /** The library's own problems as last read, dismissed until it is read again. */
  #dismissed = $state<Library | null>(null);
  readonly canMirror = canMirror();

  /** Whether any task runs. */
  get busy(): boolean {
    return this.#tasks.length > 0;
  }

  /** What the latest running task is doing, for the bar: its progress, else what it is. */
  get progress(): string {
    const t = this.#tasks.at(-1);
    return t ? t.progress || t.what : '';
  }
  /** The latest running task's progress, a line that changes as it goes (`Writing 3 of 9 files…`). */
  set progress(text: string) {
    const t = this.#tasks.at(-1);
    if (t) t.progress = text;
  }

  /** What the latest running task did, told as a toast when it ends; '' says nothing. */
  get said(): string {
    return this.#tasks.at(-1)?.said ?? '';
  }
  set said(text: string) {
    const t = this.#tasks.at(-1);
    if (t) t.said = text;
  }

  /** What the library's pages have wrong, as read. */
  readonly libraryProblems = $derived(this.library?.problems.map((p) => `${p.page}:${p.line} ${p.message}`) ?? []);

  /** Every problem to show: the latest action's, then the library's unless dismissed since it was read. */
  get shownProblems(): readonly string[] {
    return [...this.problems, ...(this.#dismissed === this.library ? [] : this.libraryProblems)];
  }

  /** The problems shown put away: the action's for good, the library's until it is read again. */
  dismissProblems(): void {
    this.problems = [];
    this.#dismissed = this.library;
  }

  /** A page's text as kept at home. */
  async textOf(name: string): Promise<string> {
    if (!this.store) throw new Error('The library is not open.');
    return new TextDecoder().decode(await readBytes(this.store, `${name}.md`));
  }

  /** Whether the library has a page of this name: what a new page's name must not be. */
  readonly taken = (name: string): boolean => !!this.library?.pages.has(name);

  /** Every page of the library, in no order. */
  get pages(): LibraryPage[] {
    return [...(this.library?.pages.values() ?? [])];
  }

  /**
   * Work the app does: `what` shows in the bar while it runs, with its `progress`; what it did is what the run returns, or
   * sets as `said`, told as a toast when it ends, an error as one that stays (decision 023). Tasks may overlap: each
   * keeps its own words, and the app is busy while any runs. Returns whether it went through.
   */
  async task(what: string, run: (own: TaskWords) => Promise<string | void>, action?: Notice['action']): Promise<boolean> {
    // a new action's problems replace the last one's; the library's stay as long as it has them
    this.problems = [];
    this.#tasks.push({ what, progress: '', said: '' });
    // the record as kept (proxied), so what the run sets on it, or as the latest task, is seen
    const own = this.#tasks.at(-1)!;
    try {
      const returned = await run(own);
      const said = typeof returned === 'string' ? returned : own.said;
      if (said) notify(said, 'ok', action);
      return true;
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error');
      return false;
    } finally {
      this.#tasks = this.#tasks.filter((t) => t !== own);
    }
  }

  /** The home opens with the page: the browser's storage needs no permission. The mirror is offered as remembered. */
  start(): Promise<boolean> {
    return this.task('Opening the library…', async () => {
      this.store = await browserStore();
      await this.reload();
      this.storage = await storageStanding(false);
      const remembered = this.canMirror ? await rememberedMirror() : null;
      if (remembered) {
        // a record that can't be read is said when the mirror syncs, not here as the library opens
        const record = await readRecord(this.store).catch(() => null);
        this.mirror = { ...remembered, ...(record && record.folder === remembered.folder.name ? { synced: record.synced } : {}) };
      }
    });
  }

  /** Asks the browser to keep the library: without it, storage pressure may clear a site's data. */
  keep(): Promise<boolean> {
    return this.task('Asking the browser to keep the library…', async () => {
      this.storage = await storageStanding(true);
      this.said = this.storage.persisted ? 'The browser keeps the library.' : 'The browser declined; a mirror on the desktop keeps a copy.';
    });
  }

  async reload(): Promise<void> {
    if (!this.store) return;
    this.library = await load(this.store);
  }

  async write(files: readonly LibraryFile[]): Promise<void> {
    if (!this.store) throw new Error('No library is open.');
    await writeFiles(this.store, files, (done, of) => (this.progress = `Writing ${done} of ${of} files…`));
    await this.reload();
  }

  /** The mirror's repository page (decision 040), when the library has one for its folder. */
  get mirrorPage(): RepositoryPage | undefined {
    return this.mirror && this.library ? mirrorPageOf(this.library.pages.values(), this.mirror.folder.name) : undefined;
  }

  /**
   * A folder picked as the mirror, then synced; given a repository page of a folder this browser hasn't connected (one
   * that came with the library, or brought back by an Undo), the folder picked is that page's.
   */
  pickMirror(page?: RepositoryPage): Promise<boolean> {
    return this.task('Picking a folder…', async () => {
      if (!this.store) return;
      const folder = await pickMirror(this.store);
      if (page && page.address !== folder.name && this.store) {
        const text = rewrite(
          new TextDecoder().decode(await readBytes(this.store, `${page.name}.md`)),
          'address',
          () => JSON.stringify(folder.name),
          'address',
          JSON.stringify(folder.name),
        );
        if (text) await this.write([{ path: `${page.name}.md`, data: text }]);
      }
      this.mirror = { folder, granted: true };
      await this.syncNow(false);
    });
  }

  /**
   * The mirror given its repository page, a folder synced both ways, where it has none (decision 040): a library of
   * version 2 moves to 3 by its page's format line first. Whether a page was written.
   */
  private async adopt(folder: FileSystemDirectoryHandle): Promise<boolean> {
    if (!this.store || !this.library || mirrorPageOf(this.library.pages.values(), folder.name)) return false;
    if (this.library.format === FORMATS[0]) throw new Error(`The library is in ${FORMATS[0]}: upgrade it on the Library view first, then sync.`);
    const files: LibraryFile[] = [];
    if (this.library.format !== FORMAT) files.push(...migrateLibrary({ [`${LIBRARY_PAGE}.md`]: new TextDecoder().decode(await readBytes(this.store, `${LIBRARY_PAGE}.md`)) }));
    const library = this.library;
    const { name, text } = repositoryPage({ title: folder.name, adapter: FOLDER.id, address: folder.name, mode: 'sync', access: 'write', added: now() }, (n) =>
      library.pages.has(n),
    );
    files.push({ path: `${name}.md`, data: text });
    await this.write(files);
    return true;
  }

  /**
   * A repository removed: its page goes, with an Undo; the mirror's also stops this browser syncing with its folder,
   * which keeps its files, and the Undo connects it again as it was.
   */
  async removeRepository(page: RepositoryPage): Promise<boolean> {
    if (!this.store) return false;
    const store = this.store;
    const text = new TextDecoder().decode(await readBytes(store, `${page.name}.md`));
    const mirror = this.mirrorPage?.name === page.name ? this.mirror : null;
    const record = mirror ? await readRecord(store) : null;
    const yes = await dialogs.ask({
      title: `Remove ${page.title}?`,
      body: mirror ? `Its page goes, and this browser stops syncing with ${mirror.folder.name}; the folder keeps its files.` : 'Its page goes; what it holds stays where it is.',
      confirm: 'Remove',
      danger: true,
    });
    if (!yes) return false;
    return this.task(
      `Removing ${page.title}…`,
      async () => {
        await removeFiles(store, [`${page.name}.md`]);
        if (mirror) {
          await forgetMirror(store);
          this.mirror = null;
        }
        await this.reload();
        this.said = `${page.title} is removed${mirror ? `; ${mirror.folder.name} keeps its files` : ''}.`;
      },
      {
        label: 'Undo',
        run: () =>
          void this.task(`Bringing ${page.title} back…`, async () => {
            await this.write([{ path: `${page.name}.md`, data: text }]);
            if (mirror) {
              await rememberMirror(mirror.folder);
              if (record) await writeRecord(store, record);
              this.mirror = { folder: mirror.folder, granted: mirror.granted, ...(record ? { synced: record.synced } : {}) };
            }
            this.said = `${page.title} is back.`;
          }),
      },
    );
  }

  forgetMirror(): Promise<boolean> {
    return this.task('Forgetting the mirror…', async () => {
      if (this.store) await forgetMirror(this.store);
      this.mirror = null;
      this.said = 'The mirror is forgotten; its folder keeps its files.';
    });
  }

  /** The home and the folder brought level; a plan that deletes anything at home is shown to the person first. */
  syncNow(asTask = true): Promise<boolean> {
    const run = async () => {
      const m = this.mirror;
      if (!this.store || !m) return;
      const store = this.store;
      // a mirror whose page was removed (in another tab, by SilverBullet) is no longer the library's
      const record = await readRecord(store);
      if (record?.page && record.folder === m.folder.name && this.library && !this.library.pages.has(record.page)) {
        await forgetMirror(store);
        this.mirror = null;
        throw new Error(`The mirror's page, ${record.page}, was removed, so ${m.folder.name} is no longer synced: add the folder again under Repositories.`);
      }
      if (!m.granted && !(await regrant(m.folder))) throw new Error(`No permission to write ${m.folder.name}.`);
      this.progress = `Syncing with ${m.folder.name}…`;
      const confirm = (steps: readonly Step[]) => confirmDeletions(steps, m.folder.name);
      let synced = now();
      let r = await syncMirror(store, m.folder, confirm, synced, this.mirrorPage?.name);
      if ('problem' in r) throw new Error(`Not synced: ${r.problem}.`);
      await this.reload();
      // a mirror with no page yet is given one (decision 040), and it goes to the folder at once
      if (await this.adopt(m.folder)) {
        synced = now();
        r = await syncMirror(store, m.folder, confirm, synced, this.mirrorPage?.name);
        if ('problem' in r) throw new Error(`Not synced: ${r.problem}.`);
        await this.reload();
      }
      this.mirror = { folder: m.folder, granted: true, synced, report: r.report };
      const { toHome, toMirror, deleted, merged, conflicts } = r.report;
      this.said = `Synced with ${m.folder.name}: ${toHome.length} in, ${toMirror.length} out, ${deleted.length} deleted, ${merged.length} merged${conflicts.length ? `, ${conflicts.length} left for you` : ''}.`;
    };
    return asTask ? this.task('Syncing…', run) : run().then(() => true);
  }
}

/** A plan that deletes is shown before it runs: what goes, on which side. */
async function confirmDeletions(steps: readonly Step[], folder: string): Promise<boolean> {
  const deletions = steps.filter((s) => s.do === 'delete');
  if (!deletions.length) return true;
  const where = (on: string) => (on === 'home' ? 'this browser' : folder);
  return dialogs.ask({
    title: `This sync deletes ${deletions.length} file${deletions.length === 1 ? '' : 's'}`,
    body: 'Each is gone from the other side since the last sync, so it goes from this one too.',
    list: deletions.map((s) => (s.do === 'delete' ? `${s.path} (from ${where(s.on)})` : '')),
    confirm: 'Sync and delete',
    danger: true,
  });
}

export const session = new Session();

export const now = (): string => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
