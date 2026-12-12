// The library's changes, one history (decision 062): every change the person, a provider or the agent makes to the library
// goes through `change`, which reads what each path it touches held, writes and removes through the session, and keeps
// that, so the toast's Undo, Ctrl Z, the bell's list and the agent's `undo` all undo the same way. A change is undone
// where its files are still as it left them; where not, the person is asked first and the agent refused. A device's
// change (a mixer set) keeps its own way back, sending what was heard before, in the same history.
import { changedSince, keptOf, sizeOf, touched, undoing, type Before, type LibraryFile, type Left } from '../core';
import { sha256 } from '../web/codec';
import { readBytes, removeFiles, type Store } from '../web/store';
import { dialogs } from './dialogs.svelte';
import { session } from './session.svelte';

/** Who made a change: the person (by hand, or a provider's action they chose) or the agent through the bridge. */
export type By = 'person' | 'agent';

export interface Change {
  readonly id: number;
  /** What the change did, in the toast's words. */
  readonly what: string;
  readonly at: Date;
  readonly by: By;
  readonly before: readonly Before[];
  readonly left: readonly Left[];
  /** What else undoing it does, after its files are back (a mirror remembered again). */
  readonly also?: () => Promise<void>;
  /** A device's change: undone by sending, not by files. */
  readonly device?: () => Promise<void> | void;
  readonly undone: boolean;
}

/** What a change does: the files it writes and removes, what it says, and what else its undoing does. */
export interface Plan {
  readonly say: string;
  readonly write?: readonly LibraryFile[];
  /** The paths among `write` that are new pages: refused, nothing written, where one holds a page or a file already. */
  readonly creates?: readonly string[];
  readonly remove?: readonly string[];
  readonly also?: () => Promise<void>;
}

const digest = (data: Uint8Array | string) => sha256(typeof data === 'string' ? new TextEncoder().encode(data) : data);
const same = (a: Uint8Array | string | null, b: Uint8Array | string) =>
  a !== null && (typeof a === 'string' || typeof b === 'string' ? String(a) === String(b) : a.length === b.length && a.every((x, i) => x === b[i]));

/** What a path holds now: a page's text, another file's bytes, or nothing. */
async function holding(store: Store, path: string): Promise<Uint8Array | string | null> {
  try {
    const bytes = await readBytes(store, path);
    return path.endsWith('.md') ? new TextDecoder().decode(bytes) : bytes;
  } catch (e) {
    if (e instanceof DOMException && (e.name === 'NotFoundError' || e.name === 'TypeMismatchError')) return null;
    throw e;
  }
}

class Changes {
  /** The history, the newest first, within KEPT_CHANGES and KEPT_BYTES. */
  list = $state.raw<readonly Change[]>([]);
  #next = 1;
  #queue: Promise<unknown> = Promise.resolve();

  /**
   * Work that reads the library and then changes it, run after whatever such work came before, so two (an agent's call
   * and the person's click, or two calls at once) never both read the same file before either writes it. Never nested.
   */
  one<T>(run: () => Promise<T>): Promise<T> {
    const turn = this.#queue.then(run, run);
    this.#queue = turn.catch(() => undefined);
    return turn;
  }

  /** The latest change that can still be undone. */
  get latest(): Change | undefined {
    return this.list.find((c) => !c.undone);
  }

  get(id: number): Change | undefined {
    return this.list.find((c) => c.id === id);
  }

  #keep(c: Change): void {
    const all = [c, ...this.list];
    this.list = all.slice(0, keptOf(all.map((x) => sizeOf(x.before))));
  }

  #mark(id: number, undone: boolean): void {
    this.list = this.list.map((c) => (c.id === id ? { ...c, undone } : c));
  }

  /** A plan done through the session and kept; null when it would leave every file as it was. */
  async apply(plan: Plan, by: By): Promise<Change | null> {
    const store = session.store;
    if (!store) throw new Error('No library is open.');
    const write = plan.write ?? [];
    const remove = plan.remove ?? [];
    const before: Before[] = [];
    for (const path of touched(write, remove)) before.push({ path, data: await holding(store, path) });
    // a new page never takes the place of one: two pages never share a name and a path
    const taken = (plan.creates ?? []).filter((path) => before.find((h) => h.path === path)?.data != null);
    if (taken.length) throw new Error(`${taken.map((p) => p.replace(/\.md$/, '')).join(', ')} ${taken.length === 1 ? 'is' : 'are'} taken by a page already: nothing was written.`);
    const writing = new Map(write.map((f) => [f.path, f.data]));
    if (before.every((h) => (writing.has(h.path) ? same(h.data, writing.get(h.path)!) : h.data === null))) return null;
    if (write.length) await session.write(write);
    if (remove.length) {
      await removeFiles(store, remove);
      await session.reload();
    }
    const left: Left[] = [];
    for (const h of before) left.push({ path: h.path, digest: writing.has(h.path) ? await digest(writing.get(h.path)!) : null });
    const c: Change = { id: this.#next++, what: plan.say, at: new Date(), by, before, left, ...(plan.also ? { also: plan.also } : {}), undone: false };
    this.#keep(c);
    return c;
  }

  /** A device's change kept beside the library's: undone by its own sending. */
  device(what: string, undo: () => Promise<void> | void, by: By = 'person'): Change {
    const c: Change = { id: this.#next++, what, at: new Date(), by, before: [], left: [], device: undo, undone: false };
    this.#keep(c);
    return c;
  }

  /**
   * A change undone: the latest not yet undone, or the one named. Its files are written back where they are still as it
   * left them; where something changed them since, the person is asked and the agent refused. Returns what was done.
   */
  undo(id: number | undefined, by: By): Promise<string> {
    return this.one(() => this.#undo(id, by));
  }

  async #undo(id: number | undefined, by: By): Promise<string> {
    const c = id === undefined ? this.latest : this.get(id);
    if (!c) throw new Error(id === undefined ? 'Nothing to undo.' : `No change ${id} is kept: the history holds the last ${this.list.length}.`);
    if (c.undone) throw new Error(`${c.what} is undone already.`);
    if (c.device) {
      await c.device();
      this.#mark(c.id, true);
      return `Undone: ${c.what}`;
    }
    const store = session.store;
    if (!store) throw new Error('No library is open.');
    const now: Left[] = [];
    for (const l of c.left) {
      const d = await holding(store, l.path);
      now.push({ path: l.path, digest: d === null ? null : await digest(d) });
    }
    const moved = changedSince(c.left, now);
    if (moved.length) {
      if (by === 'agent') throw new Error(`Not undone: ${moved.join(', ')} changed since ${c.what}; the person can undo it from the bell.`);
      const yes = await dialogs.ask({
        title: 'Undo anyway?',
        body: `${moved.length === 1 ? 'This file was' : 'These files were'} changed after “${c.what}”: undoing it puts back what was there before, and the later change is lost.`,
        list: moved,
        confirm: 'Undo anyway',
        danger: true,
      });
      if (!yes) throw new Error('Not undone.');
    }
    const r = undoing(c.before);
    if (r.write.length) await session.write(r.write);
    if (r.remove.length) {
      await removeFiles(store, r.remove);
      await session.reload();
    }
    await c.also?.();
    this.#mark(c.id, true);
    return `Undone: ${c.what}`;
  }
}

export const changes = new Changes();

/** An Undo for a toast or the bell: the change named, undone by the person. */
export const undoAction = (id: () => number | undefined) => ({ label: 'Undo', run: () => void undoChange(id()) });

/** A change undone by the person, as a task told as a toast: the latest, or the one named. */
export const undoChange = (id?: number) =>
  session.task('Undoing…', async () => {
    session.said = await changes.undo(id, 'person');
  });

/**
 * A change made inside a running task and kept: the task's toast says what it says, and offers its Undo when files
 * changed (an import of what the library holds already says so, with nothing to undo). Null when nothing changed.
 */
export async function keep(plan: Plan, by: By = 'person'): Promise<Change | null> {
  const c = plan.write?.length || plan.remove?.length ? await changes.apply(plan, by) : null;
  session.said = plan.say;
  if (c) session.offer = undoAction(() => c.id);
  return c;
}

/**
 * Work that changes the library, as a task: `plan` reads what it needs and says what to write and remove, or null for
 * nothing; it is done through the session, kept in the history, and told with an Undo. `quiet` keeps it without a toast
 * (a take saved as it ends); `made` is told the change.
 */
export function change(
  doing: string,
  plan: () => Promise<Plan | null | undefined> | Plan | null | undefined,
  opts: { readonly by?: By; readonly quiet?: boolean; readonly made?: (c: Change) => void } = {},
): Promise<boolean> {
  let made: Change | null = null;
  return session.task(
    doing,
    async () => {
      const p = await changes.one(async () => {
        const p = await plan();
        made = p ? await changes.apply(p, opts.by ?? 'person') : null;
        return p;
      });
      if (made) opts.made?.(made);
      session.said = made && !opts.quiet ? p!.say : '';
    },
    undoAction(() => made?.id),
  );
}
