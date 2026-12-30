// Every page's open changes (decision 201), beside changes.svelte.ts (what was kept, its Undo): each editable page says
// what it saved and what it holds now, and how to set the one and write the other; the changes are read from the two,
// never kept by the page. The tree's mark, a page's changes bar and the open changes read them here. Folds in what
// unsaved.svelte.ts was (decision 185 step 8).

import { untrack } from 'svelte';
import { apply, changeId, diff, pathText, unapply, valueWords, type Change } from '../core/changes';
import { mixPlace } from '../core/perform/play-place';
import type { SetupChange } from '../core';

/** What of a page a layer keeps (decision 201): a play's stage, a mix. */
export const LAYERED: ReadonlySet<string> = new Set(['its stage', 'its mix']);

/** A page's draft: what it saved, what it holds now, and how to change either. */
export interface Draft {
  /** The page it is a draft of, by name: a page may have several (its stage, its notes). */
  readonly page: string;
  /** The page's title, as the list says it. */
  readonly title: string;
  /** What of it changed: "its stage", "its notes", "its steps", "its mix", "its text". */
  readonly kind: string;
  readonly saved: unknown;
  readonly now: unknown;
  /** A change said in a line; absent, its path. */
  readonly label?: (c: Change) => string;
  /** How far it moved, in a few words; absent, its value as saved and now. */
  readonly detail?: (c: Change) => string;
  /** Whether a change waits for its transport to start again. */
  readonly waits?: (c: Change) => boolean;
  /** What it holds now set to this (some changes reverted); absent where it is listed alone, kept and reverted on its page (what a device holds, edited live). */
  readonly set?: (now: unknown) => void;
  /** Plays it again, from its next bar, where a change waits for its transport. */
  readonly restart?: () => void;
  /** This written as what it saved (some changes kept on its page); absent where it keeps only as a page of its own. */
  readonly write?: (saved: unknown) => void | Promise<void>;
}

/** An open change as the lists show it. */
export interface OpenChange extends Change {
  readonly id: string;
  readonly label: string;
  readonly detail: string;
  readonly waits: boolean;
}

/** A draft whose page is not open now: its changes as they were last said, kept in this browser (decision 201). */
export interface ClosedDraft {
  readonly page: string;
  readonly title: string;
  readonly kind: string;
  readonly changes: readonly OpenChange[];
}

const KEPT = 'cell-universe.drafts';
const HELD = 'cell-universe.held.';

function readKept(): Record<string, ClosedDraft> {
  try {
    const v = JSON.parse(globalThis.localStorage?.getItem(KEPT) ?? '{}');
    return v && typeof v === 'object' ? (v as Record<string, ClosedDraft>) : {};
  } catch {
    return {};
  }
}

class Drafts {
  /** The drafts of the pages open now. */
  of = $state.raw<Readonly<Record<string, Draft>>>({});
  /** The drafts of pages closed, as last said: listed until their page opens and says them again, or they are kept or reverted. */
  closed = $state.raw<Readonly<Record<string, ClosedDraft>>>(readKept());

  #keep(): void {
    const all: Record<string, ClosedDraft> = { ...this.closed };
    for (const [key, d] of Object.entries(this.of)) all[key] = { page: d.page, title: d.title, kind: d.kind, changes: this.changesOf(key) };
    try {
      globalThis.localStorage?.setItem(KEPT, JSON.stringify(all));
    } catch {
      // (a full or closed storage keeps them for the visit alone)
    }
  }

  /** A draft said under its key (a page's name and what of it, `melody#its stage`), or taken back (`undefined`: nothing open on it). */
  say(key: string, draft: Draft | undefined): void {
    // (said from a page's effect, which must not come to read what it writes)
    untrack(() => {
      if (key in this.closed) {
        const { [key]: _, ...rest } = this.closed;
        this.closed = rest;
      }
      if (!draft) {
        if (key in this.of) {
          const { [key]: _, ...rest } = this.of;
          this.of = rest;
        }
      } else this.of = { ...this.of, [key]: draft };
      this.#keep();
    });
  }

  /** A page closed with its draft still open: listed as it was, till the page opens again. */
  close(key: string): void {
    untrack(() => {
      const d = this.of[key];
      if (!d) return;
      const changes = this.changesOf(key);
      const { [key]: _, ...rest } = this.of;
      this.of = rest;
      if (changes.length) this.closed = { ...this.closed, [key]: { page: d.page, title: d.title, kind: d.kind, changes } };
      this.#keep();
    });
  }

  /** Whether a page has a change open, in any of its drafts. */
  has(page: string): boolean {
    return Object.values(this.of).some((d) => d.page === page) || Object.values(this.closed).some((d) => d.page === page);
  }

  /** A draft's open changes, each said. */
  changesOf(key: string): OpenChange[] {
    const d = this.of[key];
    if (!d) return [...(this.closed[key]?.changes ?? [])];
    return diff(d.page, d.saved, d.now).map((c) => ({
      ...c,
      id: changeId(c),
      label: d.label?.(c) ?? (c.path.join(' ') || d.kind),
      detail: d.detail?.(c) ?? `${valueWords(c.was)} → ${valueWords(c.now)}`,
      waits: d.waits?.(c) ?? false,
    }));
  }

  /** Every draft's open changes, by its key, the open pages' first: `draft` absent for a page closed. */
  get all(): { readonly key: string; readonly page: string; readonly title: string; readonly kind: string; readonly draft?: Draft; readonly changes: OpenChange[] }[] {
    return [
      ...Object.entries(this.of).map(([key, draft]) => ({ key, page: draft.page, title: draft.title, kind: draft.kind, draft, changes: this.changesOf(key) })),
      ...Object.entries(this.closed)
        .filter(([key]) => !(key in this.of))
        .map(([key, d]) => ({ key, page: d.page, title: d.title, kind: d.kind, changes: [...d.changes] })),
    ].filter((x) => x.changes.length);
  }

  /** How many changes are open, across every page. */
  get count(): number {
    return this.all.reduce((n, x) => n + x.changes.length, 0);
  }

  /** The picked changes kept on their pages, those whose page can keep them there; what was kept, by count. */
  async keep(ids: ReadonlySet<string>): Promise<number> {
    let n = 0;
    for (const [key, d] of Object.entries(this.of)) {
      if (!d.write) continue;
      const picked = this.changesOf(key).filter((c) => ids.has(c.id));
      if (!picked.length) continue;
      await d.write(apply(d.saved, picked));
      n += picked.length;
    }
    return n;
  }

  /** The picked changes reverted on their pages (a closed page's are kept or reverted once it opens). */
  revert(ids: ReadonlySet<string>): number {
    let n = 0;
    for (const [key, d] of Object.entries(this.of)) {
      if (!d.set) continue;
      const picked = this.changesOf(key).filter((c) => ids.has(c.id));
      if (!picked.length) continue;
      d.set(unapply(d.now, picked));
      n += picked.length;
    }
    return n;
  }

  /**
   * The picked changes as a layer would keep them (decision 201): a play's stage and a mix alone, each by its page and
   * its place there, with what it was under it; and the plays they stand on.
   */
  layerOf(ids: ReadonlySet<string>): { readonly changes: SetupChange[]; readonly stage: string[] } {
    const changes: SetupChange[] = [];
    const stage = new Set<string>();
    for (const x of this.all) {
      if (!LAYERED.has(x.kind)) continue;
      for (const c of x.changes.filter((c) => ids.has(c.id))) {
        const at = pathText(c.path);
        changes.push({
          page: x.page,
          path: x.kind === 'its mix' ? mixPlace(at) : at,
          ...(c.now !== undefined ? { value: c.now } : {}),
          ...(c.was !== undefined ? { was: c.was } : {}),
        });
        if (x.kind === 'its stage') stage.add(x.page);
      }
    }
    return { changes, stage: [...stage] };
  }

  /** The picked changes let go of where their page is closed (kept as a layer: an open page's are heard under it at once). */
  forget(ids: ReadonlySet<string>): void {
    const next: Record<string, ClosedDraft> = {};
    for (const [key, d] of Object.entries(this.closed)) {
      const left = d.changes.filter((c) => !ids.has(c.id));
      if (left.length) next[key] = { ...d, changes: left };
    }
    this.closed = next;
    this.#keep();
  }

  /** A page's own state for a draft, held in this browser beside what it was made of (`of`), to be taken up as it opens again. */
  hold(key: string, of: string, value: unknown): void {
    try {
      if (value === undefined) globalThis.localStorage?.removeItem(HELD + key);
      else globalThis.localStorage?.setItem(HELD + key, JSON.stringify({ of, value }));
    } catch {
      // (kept for the visit alone)
    }
  }

  /** Every state held under keys ending so (`#its steps`), each with what it was made of: taken up as the app opens. */
  heldAll<T>(suffix: string): { readonly key: string; readonly of: string; readonly value: T }[] {
    const out: { key: string; of: string; value: T }[] = [];
    try {
      const store = globalThis.localStorage;
      for (let i = 0; store && i < store.length; i++) {
        const k = store.key(i);
        if (!k?.startsWith(HELD) || !k.endsWith(suffix)) continue;
        const v = JSON.parse(store.getItem(k) ?? 'null') as { of: string; value: T } | null;
        if (v) out.push({ key: k.slice(HELD.length), of: v.of, value: v.value });
      }
    } catch {
      // (none held, or unreadable: none)
    }
    return out;
  }

  /** What a page held for a draft, where it was made of the same `of`; else nothing. */
  held<T>(key: string, of: string): T | undefined {
    try {
      const v = JSON.parse(globalThis.localStorage?.getItem(HELD + key) ?? 'null') as { of: string; value: T } | null;
      return v && v.of === of ? v.value : undefined;
    } catch {
      return undefined;
    }
  }
}

export const drafts = new Drafts();

/**
 * Closes a draft as its component goes, or as it turns to another page; called while a component starts. Its key is
 * derived, so a page read afresh (kept, synced) closes nothing: a page kept by its own editor says its draft closed and is
 * replaced in one flush, and a cleanup reads the state from before it, so the draft just closed would be listed again.
 */
export function closesDraft(key: () => string): void {
  const at = $derived(key());
  $effect(() => {
    const was = at;
    return () => drafts.close(was);
  });
}
