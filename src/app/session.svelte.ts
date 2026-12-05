// The app's state: the open library, its mirror, what it is doing, and what went wrong. One per page.
import type { Library, LibraryFile, Step, SyncReport } from '../core';
import { canMirror, forgetMirror, pickMirror, readRecord, regrant, rememberedMirror, storageStanding, syncMirror } from '../web/mirror';
import { browserStore, load, writeFiles, type Store } from '../web/store';
import { notify, type Notice } from './notify.svelte';

/** The mirror as the app shows it: its folder, whether it may be written without a click, and its last sync. */
export interface MirrorView {
  readonly folder: FileSystemDirectoryHandle;
  readonly granted: boolean;
  readonly synced?: string;
  readonly report?: SyncReport;
}

class Session {
  store = $state<Store | null>(null);
  library = $state<Library | null>(null);
  mirror = $state<MirrorView | null>(null);
  storage = $state<{ persisted: boolean; used?: number; quota?: number } | null>(null);
  status = $state('');
  problems = $state<readonly string[]>([]);
  busy = $state(false);
  readonly canMirror = canMirror();

  /**
   * Work the app does, one at a time: `what` shows in the bar while it runs; what it says it did (`status`, set by the run)
   * is told as a toast when it ends, an error as one that stays (decision 023). Returns whether it went through.
   */
  async task(what: string, run: () => Promise<void>, action?: Notice['action']): Promise<boolean> {
    this.busy = true;
    this.problems = [];
    this.status = what;
    try {
      await run();
      if (this.status && this.status !== what && !this.status.endsWith('…')) notify(this.status, 'ok', action);
      return true;
    } catch (e) {
      notify(e instanceof Error ? e.message : String(e), 'error');
      return false;
    } finally {
      this.status = '';
      this.busy = false;
    }
  }

  /** The home opens with the page: the browser's storage needs no permission. The mirror is offered as remembered. */
  start(): Promise<boolean> {
    return this.task('Opening the library…', async () => {
      this.store = await browserStore();
      await this.reload();
      this.status = `Library in ${this.store.label}: ${this.library!.pages.size} pages.`;
      this.storage = await storageStanding(false);
      const remembered = this.canMirror ? await rememberedMirror() : null;
      if (remembered) {
        const record = await readRecord(this.store);
        this.mirror = { ...remembered, ...(record && record.folder === remembered.folder.name ? { synced: record.synced } : {}) };
      }
    });
  }

  /** Asks the browser to keep the library: without it, storage pressure may clear a site's data. */
  keep(): Promise<boolean> {
    return this.task('Asking the browser to keep the library…', async () => {
      this.storage = await storageStanding(true);
      this.status = this.storage.persisted ? 'The browser keeps the library.' : 'The browser declined; a mirror on the desktop keeps a copy.';
    });
  }

  async reload(): Promise<void> {
    if (!this.store) return;
    this.library = await load(this.store);
    this.problems = this.library.problems.map((p) => `${p.page}:${p.line} ${p.message}`);
  }

  async write(files: readonly LibraryFile[]): Promise<void> {
    if (!this.store) throw new Error('No library is open.');
    await writeFiles(this.store, files, (done, of) => (this.status = `Writing ${done} of ${of} files…`));
    await this.reload();
  }

  /** A folder picked as the mirror, then synced. */
  pickMirror(): Promise<boolean> {
    return this.task('Picking a folder…', async () => {
      const folder = await pickMirror();
      this.mirror = { folder, granted: true };
      await this.syncNow(false);
    });
  }

  forgetMirror(): Promise<boolean> {
    return this.task('Forgetting the mirror…', async () => {
      if (this.store) await forgetMirror(this.store);
      this.mirror = null;
      this.status = 'The mirror is forgotten; its folder keeps its files.';
    });
  }

  /** The home and the folder brought level; a plan that deletes anything at home is shown to the person first. */
  syncNow(asTask = true): Promise<boolean> {
    const run = async () => {
      const m = this.mirror;
      if (!this.store || !m) return;
      if (!m.granted && !(await regrant(m.folder))) throw new Error(`No permission to write ${m.folder.name}.`);
      this.status = `Syncing with ${m.folder.name}…`;
      const synced = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
      const r = await syncMirror(this.store, m.folder, (steps) => confirmDeletions(steps, m.folder.name), synced);
      if ('problem' in r) throw new Error(`Not synced: ${r.problem}.`);
      this.mirror = { folder: m.folder, granted: true, synced, report: r.report };
      await this.reload();
      const { toHome, toMirror, deleted, merged, conflicts } = r.report;
      this.status = `Synced with ${m.folder.name}: ${toHome.length} in, ${toMirror.length} out, ${deleted.length} deleted, ${merged.length} merged${conflicts.length ? `, ${conflicts.length} left for you` : ''}.`;
    };
    return asTask ? this.task('Syncing…', run) : run().then(() => true);
  }
}

/** A plan that deletes is shown before it runs: what goes, on which side. */
function confirmDeletions(steps: readonly Step[], folder: string): boolean {
  const deletions = steps.filter((s) => s.do === 'delete');
  if (!deletions.length) return true;
  const where = (on: string) => (on === 'home' ? 'this browser' : folder);
  const list = deletions.slice(0, 12).map((s) => (s.do === 'delete' ? `${s.path} (from ${where(s.on)})` : ''));
  return confirm(
    `This sync deletes ${deletions.length} file${deletions.length === 1 ? '' : 's'}, gone from the other side since the last sync:\n\n${list.join('\n')}${deletions.length > 12 ? '\n…' : ''}\n\nGo ahead?`,
  );
}

export const session = new Session();

export const now = (): string => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
