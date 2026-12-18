// The history kept (decision 176): each change (decision 062) and each moment of attention (decision 175) written as a
// line of the month's file in the library's `.history/`, as it happens; the newest `HISTORY_SHOWN` read back as the
// library opens, so the History outlives a reload and goes with the library to its folder. Written beside the changes,
// never through them: keeping the history is not a change to undo.
import { untrack } from 'svelte';
import { appendHistory, historyPath, HISTORY_SHOWN, previousHistoryPath, readHistory, type HistoryEntry } from '../../core';
import { readBytes, writeFiles, type Store } from '../../web/store';
import { attention } from '../attention/attention.svelte';
import type { Moment } from '../attention/moments';
import { changes, type Change } from '../changes.svelte';
import { session } from '../session.svelte';

async function textAt(store: Store, path: string): Promise<string> {
  try {
    return new TextDecoder().decode(await readBytes(store, path));
  } catch {
    return '';
  }
}

const ofChange = (c: Change): HistoryEntry => ({
  at: c.at.toISOString(),
  kind: 'change',
  what: c.what,
  by: c.by,
  ...(c.before.length ? { paths: c.before.map((b) => b.path) } : {}),
});
const ofMoment = (m: Moment): HistoryEntry => ({ at: new Date(m.at).toISOString(), kind: 'moment', what: m.says, ...(m.subject ? { subject: m.subject } : {}) });

class History {
  /** What was kept before this visit, the newest first: read as the library opens. */
  past = $state.raw<readonly HistoryEntry[]>([]);
  #store: Store | null = null;
  #changes = new Set<number>();
  #moments = new Set<Moment>();
  #queue: Promise<unknown> = Promise.resolve();

  /** Reads the history as a library opens, and writes each change and moment from then on; a function that stops. */
  watch(): () => void {
    return $effect.root(() => {
      $effect(() => {
        const store = session.store;
        untrack(() => void this.#open(store));
      });
      $effect(() => {
        const list = changes.list;
        untrack(() => this.#keep(list.filter((c) => !this.#changes.has(c.id)).map((c) => (this.#changes.add(c.id), ofChange(c)))));
      });
      $effect(() => {
        const list = attention.moments;
        untrack(() => this.#keep(list.filter((m) => !this.#moments.has(m)).map((m) => (this.#moments.add(m), ofMoment(m)))));
      });
    });
  }

  async #open(store: Store | null): Promise<void> {
    if (store === this.#store) return;
    this.#store = store;
    this.past = [];
    if (!store) return;
    const now = new Date().toISOString();
    const [before, current] = await Promise.all([textAt(store, previousHistoryPath(now)), textAt(store, historyPath(now))]);
    if (this.#store !== store) return;
    this.past = [...readHistory(before), ...readHistory(current)].reverse().slice(0, HISTORY_SHOWN);
  }

  #keep(entries: readonly HistoryEntry[]): void {
    const store = this.#store;
    if (!store || !entries.length) return;
    // each month's file read and written again in turn, one write at a time, so two never cut each other's lines
    const turn = this.#queue.then(async () => {
      const byFile = new Map<string, HistoryEntry[]>();
      for (const e of [...entries].sort((a, b) => a.at.localeCompare(b.at))) byFile.set(historyPath(e.at), [...(byFile.get(historyPath(e.at)) ?? []), e]);
      for (const [path, list] of byFile) await writeFiles(store, [{ path, data: appendHistory(await textAt(store, path), list) }]);
    });
    this.#queue = turn.catch((e) => console.warn('The history could not be kept:', e));
  }

  /** What was kept before this visit about a page and what is under it, or all of it. */
  under(name?: string): readonly HistoryEntry[] {
    if (name === undefined) return this.past;
    const within = (p: string) => p === name || p.startsWith(`${name}.`) || p.startsWith(`${name}/`);
    return this.past.filter((e) => (e.subject !== undefined && within(e.subject)) || e.paths?.some(within));
  }
}

export const history = new History();
