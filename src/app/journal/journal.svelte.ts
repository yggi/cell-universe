// The journal (decisions 089 and 174): what happened in the library, newest first, as one list by time: each change
// (decision 062) with its Undo, each page added with its play. Scoped to a page, it is that page's history and its
// subtree's: the changes that touched its file or a file under it, and the pages added under it. What happened to the
// devices and the app is in it too, as moments of attention (decision 175): a device came online, the clock stopped.
import type { LibraryPage } from '../../core';
import { changes, type Change } from '../changes.svelte';
import { session } from '../session.svelte';
import { attention } from '../attention/attention.svelte';
import type { Moment } from '../attention/moments';
import type { HistoryEntry } from '../../core';
import { history } from './history.svelte';

export type JournalRow = { readonly at: number; readonly key: string } & (
  { readonly change: Change } | { readonly page: LibraryPage } | { readonly moment: Moment } | { readonly kept: HistoryEntry }
);

/** Whether a library path is a page's own or under it: `name.md`, `name.wav`, `name/…`. */
const within = (path: string, name: string) => path.startsWith(`${name}.`) || path.startsWith(`${name}/`);

/** The journal's rows, the newest first: all, or those of a page and what is under it. */
export function journalRows(under?: string): JournalRow[] {
  const made: JournalRow[] = changes.list
    .filter((c) => under === undefined || c.before.some((b) => within(b.path, under)) || c.left.some((l) => within(l.path, under)))
    .map((c) => ({ at: c.at.getTime(), key: `c${c.id}`, change: c }));
  const added: JournalRow[] = session.pages.flatMap((p) =>
    p.added && p.kind !== 'device' && (under === undefined || p.name === under || p.name.startsWith(`${under}/`)) ? [{ at: Date.parse(p.added), key: `p${p.name}`, page: p }] : [],
  );
  const moments: JournalRow[] = attention.under(under).map((m, i) => ({ at: m.at, key: `m${m.at}-${i}-${m.key}`, moment: m }));
  // what was kept before this visit (decision 176): read, not undone; a page added then is its own row already
  const kept: JournalRow[] = history.under(under).map((e, i) => ({ at: Date.parse(e.at), key: `k${i}`, kept: e }));
  return [...made, ...added, ...moments, ...kept].sort((a, b) => b.at - a.at);
}

/** A row's time: the hour today, else the day. */
export const journalWhen = (t: number): string => {
  const d = new Date(t);
  return Date.now() - t < 86_400_000 ? d.toTimeString().slice(0, 5) : d.toISOString().slice(5, 10);
};

/** The journal in a line, for a folded section: how many, the latest when. */
export function journalSummary(rows: readonly JournalRow[]): string | undefined {
  if (!rows.length) return 'nothing yet';
  return `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}, the latest ${journalWhen(rows[0]!.at)}`;
}
