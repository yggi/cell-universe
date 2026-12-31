// The app's state: the open library, its mirror or its backend, what it is doing, and what went wrong. One per page.
import {
  FOLDER,
  FORMATS,
  LIBRARY_PAGE,
  attachmentPath,
  lazyFiles,
  withKey,
  spaceUrl,
  mirrorPageOf,
  readEntry,
  repositoryPage,
  rewrite,
  type Library,
  type LibraryFile,
  type RepositoryPage,
  type Step,
  type SyncReport,
  type LibraryPage,
  FORMAT,
  formatAtLeast,
} from '../core';
import { canMirror, forgetMirror, pickMirror, readRecord, regrant, rememberedMirror, storageStanding, syncMirror } from '../web/mirror';
import { backendFile, backendLazyFiles, readBackendRecord, syncBackend } from '../web/backend';
import { declaredBackend } from '../web/silverbullet';
import { browserStore, load, readBytes, removeFiles, writeFiles, type Store } from '../web/store';
import { dialogs } from './dialogs.svelte';
import { notify, type Notice } from './notify.svelte';
import { keepJson, keptJson } from './kept';
import { perf } from './perf.svelte';

/** The mirror as the app shows it: its folder, whether it may be written without a click, and its last sync. */
export interface MirrorView {
  readonly folder: FileSystemDirectoryHandle;
  readonly granted: boolean;
  readonly synced?: string;
  readonly report?: SyncReport;
}

/**
 * The library's backend as the app shows it (decision 060): the SilverBullet space it is kept in, its last sync and what
 * it did, and what stopped the latest one (the person signed out, the server down).
 */
export interface BackendView {
  readonly space: string;
  readonly synced?: string;
  readonly report?: SyncReport;
  readonly problem?: string;
  readonly syncing?: boolean;
}

/** How often the home asks the backend what changed while the app is in sight, and how long it waits after a change here. */
const POLL_MS = 10_000;
const SETTLE_MS = 1_000;
/** More deletions at home than this in one sync are shown first: a backend emptied by mistake must not empty the home. */
const ASK_OVER = 10;

/** A problem shown (decision 174): its words, the key it is ignored by, and the page and line it is on, where it is a page's. */
export interface Problem {
  readonly key: string;
  readonly text: string;
  readonly page?: string;
  readonly line?: number;
}

/** Where the library's ignored problems are kept in this browser. */
const IGNORED = 'ignored-problems';
const stringsOf = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** A running task's own words: what it is, how far it got, what it did. */
export interface TaskWords {
  readonly what: string;
  progress: string;
  said: string;
  /** What its toast offers, when the run chose it (a change's Undo, decision 062). */
  offer?: Notice['action'];
}

/** Files changed on the other side while a sync ran, their writes refused and left for the next (cell-universe#104), in words. */
const laterWords = (n: number) => (n ? `, ${n} changed there meanwhile, for the next sync` : '');

class Session {
  store = $state<Store | null>(null);
  library = $state<Library | null>(null);
  mirror = $state<MirrorView | null>(null);
  backend = $state<BackendView | null>(null);
  /** The attachments left in the backend's space, by path, with the space's version of each. */
  lazy = $state.raw<ReadonlyMap<string, string>>(new Map());
  #syncing = false;
  #again = false;
  #settle: ReturnType<typeof setTimeout> | undefined;
  storage = $state<{ persisted: boolean; used?: number; quota?: number } | null>(null);
  /** What the latest action found wrong (an import's files it couldn't read), until dismissed or the next one says. */
  problems = $state<readonly string[]>([]);
  /** The tasks running, the latest last: each its own words, so one ending never clears another's. */
  #tasks = $state<TaskWords[]>([]);
  readonly #canMirror = canMirror();
  /** Whether a folder may mirror the library here: a desktop browser, and no backend keeping it. */
  get canMirror(): boolean {
    return this.#canMirror && !this.backend;
  }

  /** The tasks running, the latest last, for the system tab. */
  get tasks(): readonly TaskWords[] {
    return this.#tasks;
  }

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

  /** What the latest running task's toast offers (a change's Undo), in place of what it was started with. */
  set offer(action: Notice['action']) {
    const t = this.#tasks.at(-1);
    if (t) t.offer = action;
  }

  /** What the library's pages have wrong, as read: each with its page and line, so it can be opened or set aside. */
  readonly libraryProblems = $derived<readonly Problem[]>(
    this.library?.problems.map((p) => ({ key: `${p.page}:${p.line} ${p.message}`, text: `${p.page}:${p.line} ${p.message}`, page: p.page, line: p.line })) ?? [],
  );

  /** The problems ignored, by key: the library's kept in this browser (each until it changes), the actions' for this visit. */
  #ignored = $state<ReadonlySet<string>>(new Set(stringsOf(keptJson(IGNORED))));

  /** Every problem to show: the latest action's, then the library's, neither ignored. */
  get shownProblems(): readonly Problem[] {
    const actions = this.problems.map((text) => ({ key: `action ${text}`, text }));
    return [...actions, ...this.libraryProblems].filter((p) => !this.#ignored.has(p.key));
  }

  /** How many of the library's problems are ignored now. */
  get ignoredProblems(): number {
    return this.libraryProblems.filter((p) => this.#ignored.has(p.key)).length;
  }

  /** Problems set aside (decision 174): an action's for good, a page's in this browser until what it says changes. */
  ignoreProblems(keys: readonly string[] = this.shownProblems.map((p) => p.key)): void {
    const actions = new Set(keys.filter((k) => k.startsWith('action ')).map((k) => k.slice('action '.length)));
    if (actions.size) this.problems = this.problems.filter((t) => !actions.has(t));
    const pages = keys.filter((k) => !k.startsWith('action '));
    if (!pages.length) return;
    // only the library's problems as they are now stay ignored: one fixed and broken again is said again
    const now = new Set(this.libraryProblems.map((p) => p.key));
    this.#ignored = new Set([...this.#ignored, ...pages].filter((k) => now.has(k)));
    keepJson(IGNORED, [...this.#ignored]);
  }

  /** The library's ignored problems shown again. */
  unignoreProblems(): void {
    this.#ignored = new Set();
    keepJson(IGNORED, undefined);
  }

  /** A page's text as kept at home. */
  async textOf(name: string): Promise<string> {
    if (!this.store) throw new Error('The library is not open.');
    return new TextDecoder().decode(await readBytes(this.store, `${name}.md`));
  }

  /** Whether the library writes layers (version 16, decision 210): an earlier one keeps its own ways until it is upgraded. */
  get layered(): boolean {
    return formatAtLeast(this.library?.format ?? FORMAT, 'cell-universe/16');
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
    const began = performance.now();
    let ok = false;
    try {
      const returned = await run(own);
      const said = typeof returned === 'string' ? returned : own.said;
      if (said) notify(said, 'ok', own.offer ?? action);
      ok = true;
      return true;
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error');
      return false;
    } finally {
      this.#tasks = this.#tasks.filter((t) => t !== own);
      perf.ended(what, performance.now() - began, ok);
    }
  }

  /** The home opens with the page: the browser's storage needs no permission. The mirror is offered as remembered. */
  start(): Promise<boolean> {
    return this.task('Opening the library…', async () => {
      this.store = await browserStore();
      const declared = await declaredBackend(document.baseURI);
      const space = declared && spaceUrl(declared.space, location.origin);
      if (typeof space === 'string') {
        const store = this.store;
        this.backend = { space };
        this.lazy = await backendLazyFiles(store, space);
        store.fallback = (path) => {
          const version = this.lazy.get(path);
          if (version === undefined) return Promise.reject(new DOMException(`${path} is not in the library`, 'NotFoundError'));
          return backendFile(store, space, path, version);
        };
        const record = await readBackendRecord(store);
        if (record?.space === space) this.backend = { space, synced: record.synced };
        await this.#load();
        this.storage = await storageStanding(false);
        await this.syncBackend(false);
        this.#watch();
        return;
      }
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

  /** The library read again from home; a change made here goes to the backend once changes settle. */
  async reload(): Promise<void> {
    await this.#load();
    this.#sendSettled();
  }

  #sendSettled(): void {
    if (!this.backend) return;
    clearTimeout(this.#settle);
    this.#settle = setTimeout(() => void this.syncBackend(false), SETTLE_MS);
  }

  /**
   * A page the app keeps by itself (a draft, decision 211) written, or removed where it has no text: the rest of the
   * library isn't read again and nothing that shows it starts anew, so it may be written while a knob is turned.
   */
  async writeAside(name: string, text: string | undefined): Promise<void> {
    if (!this.store) throw new Error('No library is open.');
    const path = `${name}.md`;
    if (text === undefined) await removeFiles(this.store, [path]);
    else await writeFiles(this.store, [{ path, data: text }]);
    // (set in the library as it is, which tells no one: who writes aside says it itself)
    const pages = this.library?.pages as Map<string, LibraryPage> | undefined;
    const read = text === undefined ? undefined : readEntry(name, text, this.library?.format);
    if (read && 'page' in read) pages?.set(name, read.page);
    else pages?.delete(name);
    this.#sendSettled();
  }

  async #load(): Promise<void> {
    if (!this.store) return;
    this.library = await load(this.store, [...this.lazy.keys()]);
  }

  /** The backend asked what changed while the app is in sight: every POLL_MS, and as it comes back into sight. */
  #watch(): void {
    setInterval(() => document.visibilityState === 'visible' && void this.syncBackend(false), POLL_MS);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void this.syncBackend(false));
  }

  /**
   * The home and the backend's space brought level (decision 060): pages both ways, attachments sent and their places
   * held. One runs at a time; asked again meanwhile, it runs once more after. Asked by the person (`asTask`), it is a
   * task told as a toast; otherwise what stopped it is kept on the backend's view and said once.
   */
  async syncBackend(asTask = true): Promise<boolean> {
    const b = this.backend;
    if (!this.store || !b) return false;
    if (this.#syncing) {
      this.#again = true;
      return true;
    }
    const store = this.store;
    const run = async (): Promise<string> => {
      this.#syncing = true;
      this.backend = { ...b, syncing: true };
      try {
        const held = new Set([...(this.library?.pages.values() ?? [])].flatMap((p) => ('attachment' in p && p.attachment ? [attachmentPath(p.name, p.attachment)] : [])));
        const synced = now();
        const r = await syncBackend(
          store,
          b.space,
          (steps) => confirmDeletions(steps, 'SilverBullet', ASK_OVER),
          synced,
          (path) => held.has(path),
        );
        if ('problem' in r) throw new Error(`Not synced: ${r.problem}.`);
        this.lazy = lazyFiles(r.state);
        const { toHome, toMirror, deleted, merged, conflicts, later } = r.report;
        if (toHome.length || merged.length || deleted.some((d) => d.on === 'home')) await this.#load();
        this.backend = { space: b.space, synced, report: r.report };
        return toHome.length + toMirror.length + deleted.length + merged.length + conflicts.length + later.length
          ? `Synced with SilverBullet: ${toHome.length} in, ${toMirror.length} out, ${deleted.length} deleted, ${merged.length} merged${conflicts.length ? `, ${conflicts.length} left for you` : ''}${laterWords(later.length)}.`
          : '';
      } catch (e) {
        const problem = e instanceof Error ? e.message : String(e);
        const before = this.backend?.problem;
        this.backend = { ...b, problem, syncing: false };
        if (asTask) throw e;
        if (problem !== before) notify(problem, 'error');
        return '';
      } finally {
        this.#syncing = false;
        if (this.backend?.syncing) this.backend = { ...this.backend, syncing: false };
        if (this.#again) {
          this.#again = false;
          setTimeout(() => void this.syncBackend(false), 0);
        }
      }
    };
    if (asTask) return this.task('Syncing with SilverBullet…', run);
    await run();
    return true;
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
    // (to version 3 alone: the rest is the person's Upgrade, which writes the pages too)
    if (this.library.format === FORMATS[1]) {
      const at = `${LIBRARY_PAGE}.md`;
      const r = withKey(new TextDecoder().decode(await readBytes(this.store, at)), 'format', FORMATS[2]);
      if ('text' in r) files.push({ path: at, data: r.text });
    }
    const library = this.library;
    const { name, text } = repositoryPage({ title: folder.name, adapter: FOLDER.id, address: folder.name, mode: 'sync', access: 'write', added: now() }, (n) =>
      library.pages.has(n),
    );
    files.push({ path: `${name}.md`, data: text });
    await this.write(files);
    return true;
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
      const { toHome, toMirror, deleted, merged, conflicts, later } = r.report;
      this.said = `Synced with ${m.folder.name}: ${toHome.length} in, ${toMirror.length} out, ${deleted.length} deleted, ${merged.length} merged${conflicts.length ? `, ${conflicts.length} left for you` : ''}${laterWords(later.length)}.`;
    };
    return asTask ? this.task('Syncing…', run) : run().then(() => true);
  }
}

/** A plan that deletes is shown before it runs: what goes, on which side; with `over`, only when more than that go from this browser. */
async function confirmDeletions(steps: readonly Step[], folder: string, over?: number): Promise<boolean> {
  const deletions = steps.filter((s) => s.do === 'delete');
  if (!deletions.length) return true;
  if (over !== undefined && deletions.filter((s) => s.do === 'delete' && s.on === 'home').length <= over) return true;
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
