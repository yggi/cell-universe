/**
 * The library's changes, one history (decision 061): every change to the library is files written and files removed, and
 * what each of those paths held before it is kept, so the change is undone by writing that back. A change is undone only
 * where its files are still as it left them, or after the person is told which are not. Pure: the app reads and hashes.
 */
import type { LibraryFile } from '../format/names';

/** What a path held before a change (its `Before`): its bytes or text, or nothing (the change made it). */
export interface Before {
  readonly path: string;
  readonly data: Uint8Array | string | null;
}

/** What a path holds after a change, by its digest, or nothing (the change removed it). */
export interface Left {
  readonly path: string;
  readonly digest: string | null;
}

/** The paths a change touches, each once, in the order given: what it writes, then what it removes. */
export function touched(write: readonly LibraryFile[], remove: readonly string[]): string[] {
  return [...new Set([...write.map((f) => f.path), ...remove])];
}

/** What undoes a change: each path written back as it was, and each it made removed. */
export function undoing(before: readonly Before[]): { readonly write: LibraryFile[]; readonly remove: string[] } {
  return {
    write: before.flatMap((h) => (h.data === null ? [] : [{ path: h.path, data: h.data }])),
    remove: before.filter((h) => h.data === null).map((h) => h.path),
  };
}

/** The paths that are no longer as a change left them: changed since by a person, another tab or a sync. */
export function changedSince(left: readonly Left[], now: readonly Left[]): string[] {
  const at = new Map(now.map((l) => [l.path, l.digest]));
  return left.filter((l) => (at.get(l.path) ?? null) !== l.digest).map((l) => l.path);
}

/** How many bytes a change keeps to be undone. */
export const sizeOf = (before: readonly Before[]): number =>
  before.reduce((n, h) => n + (h.data === null ? 0 : typeof h.data === 'string' ? h.data.length * 2 : h.data.byteLength), 0);

/** The history kept: at most this many changes, and at most this many bytes of what they replaced (decision 061). */
export const KEPT_CHANGES = 50;
export const KEPT_BYTES = 64 * 1024 * 1024;

/** How many of the newest changes (sizes newest first) the history keeps within its bounds; the newest is always kept. */
export function keptOf(sizes: readonly number[], count = KEPT_CHANGES, bytes = KEPT_BYTES): number {
  let total = 0;
  for (let i = 0; i < sizes.length; i++) {
    total += sizes[i]!;
    if (i >= count || (i > 0 && total > bytes)) return i;
  }
  return sizes.length;
}
