// The app's state: the open library, what it is doing, and what went wrong. One per page.
import type { Library, LibraryFile } from '../core';
import { browserStore, folderStore, load, writeFiles, type Store } from '../web/store';

const REMEMBER = 'cell-universe:store';

class Session {
  store = $state<Store | null>(null);
  library = $state<Library | null>(null);
  status = $state('');
  problems = $state<readonly string[]>([]);
  busy = $state(false);

  async task(what: string, run: () => Promise<void>): Promise<void> {
    this.busy = true;
    this.problems = [];
    this.status = what;
    try {
      await run();
    } catch (e) {
      this.problems = [e instanceof Error ? e.message : String(e)];
      this.status = '';
    } finally {
      this.busy = false;
    }
  }

  open(kind: 'browser' | 'folder'): Promise<void> {
    return this.task('Opening the library…', async () => {
      this.store = await (kind === 'browser' ? browserStore() : folderStore());
      try {
        localStorage.setItem(REMEMBER, kind);
      } catch {
        // a private window: nothing remembered
      }
      await this.reload();
      this.status = `Library in ${this.store.label}: ${this.library!.pages.size} pages.`;
    });
  }

  /** The browser's own storage opens with no prompt, so a library kept there opens with the page. */
  async resume(): Promise<void> {
    let kind: string | null = null;
    try {
      kind = localStorage.getItem(REMEMBER);
    } catch {
      return;
    }
    if (kind === 'browser') await this.open('browser');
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
}

export const session = new Session();

export const now = (): string => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
