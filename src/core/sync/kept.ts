/**
 * What is kept of other places' files at home, bounded (cell-universe#104): attachments fetched from a SilverBullet space
 * and kept in `.remote/` so they play again with no network. Over the bound, the least recently used go first, never the
 * one just kept; a file let go is fetched again when wanted. Pure: the index comes in, what to let go goes out.
 */

/** The bound on what `.remote/` keeps: 500 MB, about 45 minutes of stereo 48 kHz 24-bit takes. */
export const KEPT_BOUND = 500 * 1024 * 1024;

/** A kept file: its path at home, its size, and when it was last kept or read (an ISO time). */
export interface KeptFile {
  readonly path: string;
  readonly bytes: number;
  readonly used: string;
}

/** The kept files to let go, least recently used first, until the rest fit the bound; `keep` is never one of them. */
export function toLetGo(files: readonly KeptFile[], bound: number = KEPT_BOUND, keep?: string): string[] {
  let total = files.reduce((n, f) => n + f.bytes, 0);
  const out: string[] = [];
  for (const f of [...files].sort((a, b) => (a.used < b.used ? -1 : a.used > b.used ? 1 : 0))) {
    if (total <= bound) break;
    if (f.path === keep) continue;
    out.push(f.path);
    total -= f.bytes;
  }
  return out;
}
