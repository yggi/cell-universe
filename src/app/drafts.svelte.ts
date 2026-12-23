// Every page's open changes (decision 201), beside changes.svelte.ts (what was kept, its Undo): each editable page says
// what it saved and what it holds now, and how to set the one and write the other; the changes are read from the two,
// never kept by the page. The tree's mark, a page's changes bar and the open changes read them here. Folds in what
// unsaved.svelte.ts was (decision 185 step 8).

import { untrack } from 'svelte';
import { changeId, diff, valueWords, type Change } from '../core/changes';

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
  /** What it holds now set to this (some changes reverted). */
  readonly set: (now: unknown) => void;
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

class Drafts {
  of = $state.raw<Readonly<Record<string, Draft>>>({});

  /** A draft said under its key (a page's name and what of it, `melody#its stage`), or taken back (`undefined`). */
  say(key: string, draft: Draft | undefined): void {
    // (said from a page's effect, which must not come to read what it writes)
    untrack(() => {
      if (!draft) {
        if (!(key in this.of)) return;
        const { [key]: _, ...rest } = this.of;
        this.of = rest;
        return;
      }
      this.of = { ...this.of, [key]: draft };
    });
  }

  /** Whether a page has a change open, in any of its drafts. */
  has(page: string): boolean {
    return Object.values(this.of).some((d) => d.page === page);
  }

  /** A draft's open changes, each said. */
  changesOf(key: string): OpenChange[] {
    const d = this.of[key];
    if (!d) return [];
    return diff(d.page, d.saved, d.now).map((c) => ({
      ...c,
      id: changeId(c),
      label: d.label?.(c) ?? (c.path.join(' ') || d.kind),
      detail: d.detail?.(c) ?? `${valueWords(c.was)} → ${valueWords(c.now)}`,
      waits: d.waits?.(c) ?? false,
    }));
  }

  /** Every draft's open changes, by its key. */
  get all(): { readonly key: string; readonly draft: Draft; readonly changes: OpenChange[] }[] {
    return Object.entries(this.of).map(([key, draft]) => ({ key, draft, changes: this.changesOf(key) }));
  }
}

export const drafts = new Drafts();
