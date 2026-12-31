// Every page's open changes (decision 201), beside changes.svelte.ts (what was kept, its Undo): each editable page says
// what it saved and what it holds now, and how to set the one and write the other; the changes are read from the two,
// never kept by the page. The tree's mark, a page's changes bar and the open changes read them here. Folds in what
// unsaved.svelte.ts was (decision 185 step 8). What changes a page's own values is kept in the library, on the page's
// draft below it (decision 211), by this browser till it is written there; what changes its text or its file stays here.

import { untrack } from 'svelte';
import { apply, changeId, diff, pathText, unapply, valueWords, type Change } from '../core/changes';
import { mixPlace, playPath, playPlace } from '../core/perform/play-place';
import { isPerformancePage, performanceOf, type Performance } from '../core/perform/performance';
import {
  draftChanges,
  draftFile,
  draftName,
  draftSet,
  draftOf,
  draftPath,
  draftText,
  draftedBy,
  isDraftKind,
  overDraft,
  type DraftKind,
  type LibraryPage,
  type SetupChange,
} from '../core';
import { changes as history } from './changes.svelte';
import { keepJson, keptRecord } from './kept';
import { session } from './session.svelte';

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
  /** Whether it is kept in the library, on its page's draft (decision 211); the page takes it up with `taken` as it opens. */
  readonly kept?: boolean;
  /** The file it is an edit of, by its hash, where it is one: over another file it is let go of. */
  readonly file?: string | undefined;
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
  /** Kept on its page's draft: listed while that holds it, this only how its changes were said. */
  readonly kept?: boolean;
}

/** What a page has open, by what of it changed; none where that was let go of. */
type Kinds = Readonly<Partial<Record<DraftKind, readonly SetupChange[]>>>;

/** How what a draft keeps is read from its page and written to it, where that page isn't open. */
export interface PageWay {
  readonly saved: (page: LibraryPage) => unknown;
  readonly write: (page: LibraryPage, value: unknown) => unknown;
  /** What this visit still has of it let go of, so the page opens as it is kept. */
  readonly anew?: (page: LibraryPage) => void;
}

/** What of the drafts isn't written to the library yet, by page, kept in this browser. */
const UNWRITTEN = 'drafts.unwritten';
/** How long after the last change a draft is written, in ms: a knob's drag settles first. */
const WRITE_AFTER = 800;

/** What is left of a draft's changes: nothing, where only the file they were made on is. */
const leftOf = (changes: readonly SetupChange[]): readonly SetupChange[] => (draftSet(changes).length ? changes : []);

const placeIn = (kind: DraftKind, saved: unknown) => (path: string) => (kind === 'its stage' ? playPlace(saved as Performance, path) : path);
const pathIn = (kind: DraftKind, saved: unknown) => (place: string) => (kind === 'its stage' ? playPath(saved as Performance, place) : draftPath(kind, place));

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
  /** How each kind is kept on a page that isn't open, given by `draft-pages.ts`: what writes a page reads the drafts itself. */
  ways: Readonly<Partial<Record<DraftKind, PageWay>>> = {};
  /** The drafts of the pages open now. */
  of = $state.raw<Readonly<Record<string, Draft>>>({});
  /** The drafts of pages closed, as last said: listed until their page opens and says them again, or they are kept or reverted. */
  closed = $state.raw<Readonly<Record<string, ClosedDraft>>>(readKept());

  /** What isn't written to the library yet: a page's changes as they are now, over what its draft there says. */
  unwritten = $state.raw<Readonly<Record<string, Kinds>>>(keptRecord(UNWRITTEN) as Record<string, Kinds>);
  /** The drafts this visit took up or said: a page that says nothing is open lets go of one of these alone, never of one another device wrote. */
  readonly #mine = new Set<string>();
  #timer: ReturnType<typeof setTimeout> | undefined;
  /** Counts the drafts written, which the library itself doesn't tell. */
  #wrote = $state(0);
  readonly #pages = $derived.by(() => {
    void this.#wrote;
    const out = new Map<string, Kinds>();
    for (const p of session.library?.pages.values() ?? []) {
      const of = draftedBy(p);
      if (of !== undefined) out.set(of, Object.fromEntries(draftOf(p, of)));
    }
    return out;
  });
  /** The drafts kept of pages, each page's by what of it changed, those that hold something. */
  readonly #kept = $derived.by(() => {
    const out = new Map<string, readonly (readonly [DraftKind, readonly SetupChange[]])[]>();
    for (const page of new Set([...this.#pages.keys(), ...Object.keys(this.unwritten)])) {
      const kinds = (Object.entries({ ...this.#pages.get(page), ...this.unwritten[page] }) as [DraftKind, readonly SetupChange[]][]).filter(([, c]) => c.length);
      if (kinds.length) out.set(page, kinds);
    }
    return out;
  });
  /** The drafts kept of pages that aren't open, as the lists show them: said as they last were here, else by their places. */
  readonly #shut = $derived.by(() => {
    const out: Record<string, ClosedDraft> = {};
    for (const [name, kinds] of this.#kept)
      for (const [kind, held] of kinds) {
        const key = `${name}#${kind}`;
        if (key in this.of) continue;
        const page = session.library?.pages.get(name);
        const said = new Map(this.closed[key]?.changes.map((c) => [c.id, c]));
        const changes = draftSet(held).flatMap((c) => {
          const path = this.#pathOf(kind, page)(c.path);
          if (!path) return [];
          const change = { page: name, path, was: c.was, now: c.value };
          const id = changeId(change);
          const words = kind === 'its stage' ? c.path.split('.').join(' ') : `${kind[0]!.toUpperCase()}${kind.slice(1)}: ${path.join(' ')}`;
          return [{ ...change, id, label: said.get(id)?.label ?? words, detail: `${valueWords(c.was)} → ${valueWords(c.value)}`, waits: false }];
        });
        if (changes.length) out[key] = { page: name, title: page?.title ?? name, kind, changes, kept: true };
      }
    return out;
  });
  /** Every draft whose page isn't open. */
  readonly #allClosed = $derived({ ...Object.fromEntries(Object.entries(this.closed).filter(([key, d]) => !d.kept && !(key in this.#shut))), ...this.#shut });

  #pathOf(kind: DraftKind, page: LibraryPage | undefined): (place: string) => ReturnType<typeof draftPath> | undefined {
    return kind === 'its stage' && page && isPerformancePage(page) ? pathIn(kind, performanceOf(page.meta)) : (place) => draftPath(kind, place);
  }

  /** Whether a page's draft is the library's to keep: a page of its own, in a library that writes layers; else it stays in this browser. */
  #writes = (page: string): boolean => session.layered && !!session.store && !!session.library?.pages.has(page);

  #set(page: string, kind: DraftKind, changes: readonly SetupChange[]): void {
    const { [kind]: before, ...others } = this.unwritten[page] ?? {};
    if (JSON.stringify(before ?? this.#pages.get(page)?.[kind] ?? []) === JSON.stringify(changes)) return;
    // (let go of: said to the library where that may hold it, else simply gone)
    const next: Kinds = changes.length || this.#writes(page) ? { ...others, [kind]: changes } : others;
    this.#unwritten({ ...this.unwritten, [page]: next });
    this.settle();
  }

  #unwritten(next: Readonly<Record<string, Kinds>>): void {
    this.unwritten = Object.fromEntries(Object.entries(next).filter(([, k]) => Object.keys(k).length));
    keepJson(UNWRITTEN, Object.keys(this.unwritten).length ? this.unwritten : undefined);
  }

  /** What isn't written yet written once the changes settle: asked as one is made, and as the library opens with some left from the last visit. */
  settle(): void {
    untrack(() => {
      clearTimeout(this.#timer);
      if (Object.keys(this.unwritten).some(this.#writes)) this.#timer = setTimeout(() => void this.#write(), WRITE_AFTER);
    });
  }

  async #write(): Promise<void> {
    // (after whatever changes the library now: a page kept writes its own first, decision 062's history)
    await history.one(async () => {
      for (const [page, kinds] of Object.entries(this.unwritten)) {
        const of = session.library?.pages.get(page);
        if (!of || !this.#writes(page)) continue;
        const name = draftName(page);
        const there = session.library?.pages.get(name);
        try {
          // (a page of the person's own that stands at that name stays theirs: the draft stays in this browser)
          if (
            there
              ? there.kind !== 'layer'
              : await session.textOf(name).then(
                  () => true,
                  () => false,
                )
          )
            continue;
          const was = there && (await session.textOf(name));
          const text = draftText(of, new Map(Object.entries(kinds) as [DraftKind, readonly SetupChange[]][]), was);
          if (text !== was) await session.writeAside(name, text);
        } catch (e) {
          // (kept in this browser, written with the next change)
          console.warn(`The draft of ${page} was not written:`, e);
          continue;
        }
        // (one changed again meanwhile is still to write)
        const now = this.unwritten[page] ?? {};
        this.#unwritten({ ...this.unwritten, [page]: Object.fromEntries(Object.entries(now).filter(([k, c]) => kinds[k as DraftKind] !== c)) });
        this.#wrote++;
      }
    });
  }

  /** What a page opens with: what it saved with its draft's changes laid over it, where one is kept (decision 211). */
  taken<T>(page: string, kind: DraftKind, saved: T, file?: string): T | undefined {
    return untrack(() => {
      const mine = this.#kept.get(page)?.find(([k]) => k === kind)?.[1];
      if (!mine) return undefined;
      if (draftFile(mine) !== undefined && draftFile(mine) !== file) return void this.#set(page, kind, []);
      this.#mine.add(`${page}#${kind}`);
      return overDraft(kind, saved, mine, pathIn(kind, saved));
    });
  }

  #keep(): void {
    const all: Record<string, ClosedDraft> = Object.fromEntries(Object.entries(this.closed).filter(([key, d]) => !d.kept || key in this.#shut));
    for (const [key, d] of Object.entries(this.of)) all[key] = { page: d.page, title: d.title, kind: d.kind, changes: this.changesOf(key), ...(d.kept ? { kept: true } : {}) };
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
      if (draft?.kept && isDraftKind(draft.kind)) {
        this.#mine.add(key);
        this.#set(draft.page, draft.kind, draftChanges(draft.kind, draft.saved, draft.now, diff(draft.page, draft.saved, draft.now), placeIn(draft.kind, draft.saved), draft.file));
        // (held here by the page's whole state before drafts were pages)
        this.hold(key, '', undefined);
      } else if (!draft && this.#mine.delete(key)) this.#letGo(key);
      this.#keep();
    });
  }

  /** A draft kept of a page let go of: nothing of it is open. */
  #letGo(key: string): void {
    const at = key.lastIndexOf('#');
    const kind = key.slice(at + 1);
    if (isDraftKind(kind)) this.#set(key.slice(0, at), kind, []);
    this.hold(key, '', undefined);
  }

  /** A page closed with its draft still open: listed as it was, till the page opens again. */
  close(key: string): void {
    untrack(() => {
      const d = this.of[key];
      if (!d) return;
      const changes = this.changesOf(key);
      const { [key]: _, ...rest } = this.of;
      this.of = rest;
      if (changes.length) this.closed = { ...this.closed, [key]: { page: d.page, title: d.title, kind: d.kind, changes, ...(d.kept ? { kept: true } : {}) } };
      this.#keep();
    });
  }

  /** Whether a page has a change open, in any of its drafts. */
  has(page: string): boolean {
    return Object.values(this.of).some((d) => d.page === page) || Object.values(this.#allClosed).some((d) => d.page === page);
  }

  /** A draft's open changes, each said. */
  changesOf(key: string): OpenChange[] {
    const d = this.of[key];
    if (!d) return [...(this.#allClosed[key]?.changes ?? [])];
    return diff(d.page, d.saved, d.now).map((c) => ({
      ...c,
      id: changeId(c),
      label: d.label?.(c) ?? (c.path.join(' ') || d.kind),
      detail: d.detail?.(c) ?? `${valueWords(c.was)} → ${valueWords(c.now)}`,
      waits: d.waits?.(c) ?? false,
    }));
  }

  /** Every draft's open changes, by its key, the open pages' first: `draft` absent for a page closed. */
  get all(): {
    readonly key: string;
    readonly page: string;
    readonly title: string;
    readonly kind: string;
    readonly draft?: Draft;
    readonly kept?: boolean;
    readonly changes: OpenChange[];
  }[] {
    return [
      ...Object.entries(this.of).map(([key, draft]) => ({ key, page: draft.page, title: draft.title, kind: draft.kind, draft, changes: this.changesOf(key) })),
      ...Object.entries(this.#allClosed)
        .filter(([key]) => !(key in this.of))
        .map(([key, d]) => ({ key, page: d.page, title: d.title, kind: d.kind, changes: [...d.changes], ...(d.kept ? { kept: true } : {}) })),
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
    for (const x of this.#closedOf(ids)) {
      const [page, way] = [session.library?.pages.get(x.page), this.ways[x.kind]];
      if (!page || !way) continue;
      const saved = way.saved(page);
      const wrote = await way.write(page, overDraft(x.kind, saved, x.picked, this.#pathOf(x.kind, page)));
      // (a write that failed said so: what it was to keep stays open)
      if (wrote === false) continue;
      this.forget(x.ids);
      way.anew?.(page);
      n += x.picked.length;
    }
    return n;
  }

  /** The picked changes of drafts whose page is closed, as each draft holds them. */
  #closedOf(ids: ReadonlySet<string>): { readonly page: string; readonly kind: DraftKind; readonly ids: ReadonlySet<string>; readonly picked: readonly SetupChange[] }[] {
    return Object.values(this.#shut).flatMap((d) => {
      const mine = d.changes.filter((c) => ids.has(c.id));
      if (!mine.length) return [];
      const kind = d.kind as DraftKind;
      const paths = new Set(mine.map((c) => pathText(c.path)));
      const pathOf = this.#pathOf(kind, session.library?.pages.get(d.page));
      const held = draftSet(this.#kept.get(d.page)?.find(([k]) => k === kind)?.[1] ?? []);
      return [{ page: d.page, kind, ids: new Set(mine.map((c) => c.id)), picked: held.filter((c) => paths.has(pathText(pathOf(c.path) ?? []))) }];
    });
  }

  /** The picked changes reverted, on their pages where those are open, else on their drafts. */
  revert(ids: ReadonlySet<string>): number {
    let n = 0;
    for (const [key, d] of Object.entries(this.of)) {
      if (!d.set) continue;
      const picked = this.changesOf(key).filter((c) => ids.has(c.id));
      if (!picked.length) continue;
      d.set(unapply(d.now, picked));
      n += picked.length;
    }
    for (const x of this.#closedOf(ids)) {
      this.forget(x.ids);
      const page = session.library?.pages.get(x.page);
      if (page) this.ways[x.kind]?.anew?.(page);
      n += x.picked.length;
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
    for (const d of Object.values(this.#shut)) {
      const gone = new Set(d.changes.filter((c) => ids.has(c.id)).map((c) => pathText(c.path)));
      const kind = d.kind as DraftKind;
      const held = this.#kept.get(d.page)?.find(([k]) => k === kind)?.[1] ?? [];
      const pathOf = this.#pathOf(kind, session.library?.pages.get(d.page));
      if (gone.size) this.#set(d.page, kind, leftOf(held.filter((c) => !gone.has(pathText(pathOf(c.path) ?? [])))));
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
