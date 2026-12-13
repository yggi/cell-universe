/**
 * A firmware line's releases as its maker announces them (cell-universe#81, decision 113): each version, the file its maker
 * serves if any, its notes, and where that was read. A unit's update is the latest of the line it runs against what it
 * runs (decision 077); a release's file is kept in the library as a `data` page with the file beside it, only on the
 * person's click, fetched where the maker's server allows it, else downloaded by hand and taken in. A line whose maker
 * documents an update route is updated from here (`FirmwareUpdates`, decision 161); the rest by their maker's tool. Pure.
 */
import { attachmentPath } from '../format/library';
import { pageHash, slug, type LibraryFile, type Sha256 } from '../format/names';
import { writePage } from '../format/page';
import type { Driver, Link } from './driver';
import { releaseOf, type FirmwareKnown } from './firmware';

/** The file a maker serves for a release. */
export interface ReleaseFile {
  readonly url: string;
  /** Its type, by which it is kept. */
  readonly format: 'zip' | 'syx' | 'bin' | 'uf2' | 'hex';
  /** Its size in bytes, as its maker's server said. */
  readonly size?: number;
  /** Whether the maker's server lets a page at another address fetch it (CORS), as seen; else it is downloaded by hand. */
  readonly fetchable?: boolean;
}

/** A release of a firmware line, as its maker announces it. */
export interface Release {
  readonly line: string;
  readonly version: string;
  /** When its maker dated it, as far as is known: `YYYY-MM-DD` or `YYYY-MM`. */
  readonly date?: string;
  /** Where its notes are. */
  readonly notes?: string;
  /** Its file; absent where the maker serves none and its own tool installs it (`by`). */
  readonly file?: ReleaseFile;
  /** What it changes, in words, as its notes say: for this driver, whether anything on the wire changes. */
  readonly changes?: string;
  /** What installs it where no file is served: the maker's tool. */
  readonly by?: string;
  /** Where this was read, and when. */
  readonly seen: string;
}

/** Two versions compared by their numbers in turn (`1.10` after `1.9`, `2.5.1` after `2.5`); words after them by their text. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => v.replace(/^v/i, '').split(/[.\-+ ]/);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const [p, q] = [x[i] ?? '0', y[i] ?? '0'];
    const [m, n] = [Number(p), Number(q)];
    const d = Number.isFinite(m) && Number.isFinite(n) ? m - n : p.localeCompare(q);
    if (d) return Math.sign(d);
  }
  return 0;
}

/** A line's releases its driver knows, the latest first. */
export const releasesOf = (driver: Pick<Driver, 'releases'>, line: string): Release[] =>
  (driver.releases ?? []).filter((r) => r.line === line).sort((a, b) => compareVersions(b.version, a.version));

/** What a unit runs set against the latest its line announces. */
export interface Update {
  readonly latest: Release;
  /** The version it runs, where known: read, said or assumed. */
  readonly runs?: string;
  readonly how: FirmwareKnown['how'];
  /** Whether the latest is newer: unknown where what it runs isn't. */
  readonly newer?: boolean;
  /** In words: "1.00 said; 1.10 announced, newer". */
  readonly words: string;
}

/** The update for a unit, by the release it runs, as far as is known; nothing where its line names no release. */
export function updateFor(driver: Pick<Driver, 'releases'>, known: FirmwareKnown): Update | null {
  const r = releaseOf(known.release);
  if (!r) return null;
  const [latest] = releasesOf(driver, r.line);
  if (!latest) return null;
  const runs = r.version === 'unread' ? undefined : r.version;
  const newer = runs === undefined ? undefined : compareVersions(latest.version, runs) > 0;
  const announced = `${latest.version} announced${latest.date ? ` ${latest.date}` : ''}`;
  const words = runs === undefined ? `${announced}; what it runs not known` : newer ? `${runs} ${known.how}; ${announced}, newer` : `${runs} ${known.how}: the latest announced`;
  return { latest, ...(runs === undefined ? {} : { runs }), how: known.how, ...(newer === undefined ? {} : { newer }), words };
}

/** Where a release's file is kept: `firmware/<driver>/<line>/<version>`. */
export const releasePage = (driver: string, r: Pick<Release, 'line' | 'version'>): string => `firmware/${driver}/${slug(r.line, 'line')}/${slug(r.version, 'version')}`;

/** The file kept beside it: its name as its maker serves it, as a word (`l6max-v1-10-e.zip`), else `<line>-<version>.<format>`. */
export function releaseFile(r: Pick<Release, 'line' | 'version'> & { readonly file: ReleaseFile }): string {
  const served = decodeURIComponent(r.file.url.split(/[?#]/)[0]!.split('/').pop() ?? '').replace(new RegExp(`\\.${r.file.format}$`, 'i'), '');
  return `${slug(served, `${slug(r.line, 'line')}-${slug(r.version, 'version')}`)}.${r.file.format}`;
}

/** A release's file kept: the file as its maker serves it, and a `data` page saying what it is, whence and for what driver. */
export async function releaseFiles(
  driver: string,
  r: Release & { readonly file: ReleaseFile },
  bytes: Uint8Array,
  options: {
    readonly sha256: Sha256;
    readonly added: string;
    readonly title: string;
    readonly from?: string;
    /** Its last sentence, where it is more than kept: "Kept, not flashed: its maker's tool installs it." else. */
    readonly why?: string;
  },
): Promise<{ readonly files: readonly LibraryFile[]; readonly name: string }> {
  const name = releasePage(driver, r);
  const file = releaseFile(r);
  const hash = await pageHash(options.sha256, bytes);
  const body = `${options.title}, as ${options.from ?? `served at ${r.file.url}`} on ${options.added.slice(0, 10)}.${r.notes ? ` Its notes: ${r.notes}.` : ''} ${options.why ?? "Kept, not flashed: its maker's tool installs it."}\n`;
  return {
    name,
    files: [
      { path: attachmentPath(name, file), data: bytes },
      {
        path: `${name}.md`,
        data: writePage({
          frontmatter: {
            kind: 'data',
            title: options.title,
            tags: ['firmware'],
            added: options.added,
            source: r.file.url,
            format: r.file.format,
            attachment: file,
            hash,
            driver,
            release: `${r.line}@${r.version}`,
            ...(r.date ? { date: r.date } : {}),
            ...(r.notes ? { notes: r.notes } : {}),
          },
          body,
        }),
      },
    ],
  };
}

/** Whether a page is a release's file kept, and whose. */
export const keptReleaseOf = (page: { readonly kind: string; readonly meta?: Readonly<Record<string, unknown>> }): { driver: string; release: string } | undefined =>
  page.kind === 'data' && typeof page.meta?.driver === 'string' && typeof page.meta?.release === 'string' ? { driver: page.meta.driver, release: page.meta.release } : undefined;

/**
 * A line updated from here (decision 161): its maker's releases looked up on the person's click, a release's image for a
 * unit's board checked, written over the unit's link, and kept once it runs. A driver's hardware says it where its maker
 * documents such a route; the rest are updated by their maker's tool. The link is the unit's own, as Read speaks to it.
 */
export interface FirmwareUpdates {
  /** Where its maker publishes its releases: fetched on a click, never on its own. */
  readonly index: string;
  /** The route, in words, with its document. */
  readonly via: string;
  /** Its maker's page that flashes a unit whole (the way back when an update can't be sent): opened, never run here. */
  readonly flasher?: string;
  /** The keys its releases are signed with, by name: a public point (P-256, uncompressed, hex). */
  readonly keys: Readonly<Record<string, string>>;
  /** Its releases a model takes, the newest first, `next` too where asked: what the index and the releases it names say. */
  offers(get: (url: string) => Promise<unknown>, model: string, options?: { readonly next?: boolean }): Promise<UpdateOffer[] | string>;
  /** What the unit says of its updates: why not, where it takes none. */
  status(link: Link): Promise<UnitUpdates | string>;
  /** An image written to its spare slot, checked by it, and booted: null once it said so, else why not. */
  write(link: Link, image: UpdateImage, progress?: (sent: number, total: number) => void): Promise<string | null>;
  /** The running release kept (its rollback cancelled): null once it said so, else why not. */
  keep(link: Link): Promise<string | null>;
}

/** A release a model takes, on one board: its image, where it is served, its hash and signature. */
export interface UpdateOffer {
  readonly line: string;
  readonly version: string;
  readonly channel: 'release' | 'next';
  readonly date?: string;
  readonly notes?: string;
  /** The board it is built for, and its chip. */
  readonly board: string;
  readonly chip: string;
  readonly file: { readonly url: string; readonly size: number; readonly sha256: string; readonly signature?: { readonly key: string; readonly value: string } };
  /** Where this was read. */
  readonly seen: string;
}

/** An image to write: its bytes, its SHA-256 and signature as its release says them (hex). */
export interface UpdateImage {
  readonly bytes: Uint8Array;
  readonly sha256: string;
  readonly signature: string;
}

/** What a unit says of its updates. */
export interface UnitUpdates {
  /** Its id and version, as it says them. */
  readonly device: string;
  readonly version: string;
  /** The running release still waits to be kept: it goes back to the last unless it is. */
  readonly pending: boolean;
  /** An update is being received. */
  readonly receiving: boolean;
  /** The spare slot's size in bytes. */
  readonly slot: number;
}
