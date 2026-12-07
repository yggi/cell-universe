/**
 * A library as one archive (cell-universe#104): its files written into a zip as they are, and taken in by a library
 * at another address, whose browser storage is its own (decision 060), such as the local stack's from GitHub Pages'.
 * Taking one in adds the files the library lacks and leaves the ones it has, naming those that differ, so nothing at home
 * is overwritten; the library page this app writes for a fresh library gives way to the archive's. Pure: the files
 * come in, a zip or a plan goes out.
 */
import { LIBRARY_PAGE } from '../format/library';
import type { LibraryFile } from '../format/names';
import { readZip, writeZip, type Deflate, type Inflate } from '../zip';

/** The most an archive holds: 1 GiB, which a browser reads whole into memory; a larger library moves by its mirror's folder. */
export const ARCHIVE_BOUND = 1024 * 1024 * 1024;

const ROOT = `${LIBRARY_PAGE}.md`;
const bytesOf = (d: Uint8Array | string) => (typeof d === 'string' ? new TextEncoder().encode(d) : d);

/** Whether a path in an archive is one a library holds: relative, no `..`, no part under a dot folder, not a folder. */
export const isArchivePath = (path: string): boolean =>
  !!path && !path.startsWith('/') && !path.endsWith('/') && !path.split('/').some((p) => !p || p === '..' || p.startsWith('.'));

/** A library's files as one zip, in path order, or why not: no library page, or over the bound. */
export async function writeArchive(files: readonly LibraryFile[], deflate: Deflate, bound = ARCHIVE_BOUND): Promise<{ readonly bytes: Uint8Array } | { readonly problem: string }> {
  const entries = files.filter((f) => isArchivePath(f.path)).map((f) => ({ name: f.path, data: bytesOf(f.data) }));
  if (!entries.some((e) => e.name === ROOT)) return { problem: `this library has no ${ROOT}, so it isn't one to archive` };
  const size = entries.reduce((n, e) => n + e.data.length, 0);
  if (size > bound)
    return {
      problem: `the library is ${Math.round(size / 1024 / 1024)} MB, over an archive’s ${Math.round(bound / 1024 / 1024)}: mirror it to a folder and serve that folder instead`,
    };
  return {
    bytes: await writeZip(
      [...entries].sort((a, b) => (a.name < b.name ? -1 : 1)),
      deflate,
    ),
  };
}

/** What taking an archive in does: the files to write, and those left as the library has them, the same or not. */
export interface ArchiveTaken {
  readonly write: readonly LibraryFile[];
  readonly same: readonly string[];
  /** Paths the library holds otherwise: left as they are here. */
  readonly differ: readonly string[];
  /** Entries that are no library's file (a dot folder, `..`, a folder), passed over. */
  readonly skipped: readonly string[];
}

/**
 * An archive read against the library: each file it lacks to be written, each it has left; `held` gives a path's bytes
 * here, or null where there is none; `fresh` says whether a library page is the one this app writes for a fresh library:
 * the archive's replaces such a page here, and such a page in the archive is left as the same.
 */
export async function takeArchive(
  bytes: Uint8Array,
  inflate: Inflate,
  held: (path: string) => Promise<Uint8Array | null>,
  fresh: (page: Uint8Array) => boolean,
): Promise<ArchiveTaken | { readonly problem: string }> {
  if (bytes.length > ARCHIVE_BOUND) return { problem: 'the archive is over 1 GiB, more than is read here at once' };
  const read = await readZip(bytes, inflate);
  if ('problem' in read) return { problem: `it doesn’t read as a zip: ${read.problem}` };
  const files = read.entries.filter((e) => isArchivePath(e.name));
  if (!files.some((e) => e.name === ROOT)) return { problem: `it holds no ${ROOT}, so it isn't a library's archive` };
  const write: LibraryFile[] = [];
  const same: string[] = [];
  const differ: string[] = [];
  for (const e of files) {
    const here = await held(e.name);
    if (!here || (e.name === ROOT && fresh(here))) write.push({ path: e.name, data: e.data });
    // a fresh library's page in the archive says nothing this library's doesn't
    else if ((e.name === ROOT && fresh(e.data)) || (here.length === e.data.length && here.every((b, i) => b === e.data[i]))) same.push(e.name);
    else differ.push(e.name);
  }
  return { write, same, differ, skipped: read.entries.filter((e) => !e.name.endsWith('/') && !isArchivePath(e.name)).map((e) => e.name) };
}
