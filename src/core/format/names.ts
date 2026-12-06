/**
 * The library's names and the files written under them, one place for each: a word for a path, a name free of those
 * taken, the folder a page is in, and an item's hash as a page writes it. Pure.
 */

/** A file to write, by its path from the library's root. */
export interface LibraryFile {
  readonly path: string;
  readonly data: Uint8Array | string;
}

/** The hex SHA-256 of bytes, as the host computes it. */
export type Sha256 = (data: Uint8Array) => Promise<string>;

/** A word for a path: lower case, letters and digits, dashes between. */
export function slug(text: string, fallback: string): string {
  const s = text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return s || fallback;
}

/** A name not taken yet: the one given, else it with `-2`, `-3`… (`sep` between, `-` unless given). */
export function freeName(base: string, taken: (name: string) => boolean, sep = '-'): string {
  let name = base;
  for (let i = 2; taken(name); i++) name = `${base}${sep}${i}`;
  return name;
}

/** The folder a page or a file is in, with its closing `/`; '' at the library's root. */
export const folderOf = (name: string): string => (name.includes('/') ? name.slice(0, name.lastIndexOf('/') + 1) : '');

/** Bytes' hash as a page records it: `sha256:` and the hex digest. */
export const pageHash = async (sha256: Sha256, bytes: Uint8Array): Promise<string> => `sha256:${await sha256(bytes)}`;
