/**
 * microcell's releases as its CI publishes them on its Pages (decision 161; yggi/microcell `docs/releases.md`): an index
 * naming every release and the latest build of `main` (`next`), each release a `release.json` naming, for every device on
 * every board, its files with their sizes, SHA-256s and, for its app, the signature an update is checked by. Read on the
 * person's click; Pages, not the GitHub Release, because a release's assets are served with no CORS header and Pages
 * shares its origin with the hosted app. Pure: the fetching is the app's.
 *
 * Lifted from yggi/microcell web/flasher/src/release.ts @ ec1680f (the documents' shapes, a model's targets) and
 * web/flasher/src/keys.ts @ ec1680f (the keys), written there by tools/release/release.py from tools/release/keys/.
 */
import type { UpdateOffer } from '../sdk';

/** Where its Pages serve the releases. */
export const MICROCELL_RELEASES = 'https://yggi.github.io/microcell/firmware/';
/** Its own flasher, a full flash over USB serial: the way back when an update can't be sent. */
export const MICROCELL_FLASHER = 'https://yggi.github.io/microcell/flasher/';

/** The keys its releases are signed with: each an uncompressed P-256 point. `dev` signs `next` and builds of a branch; a release key joins at its first tag. */
export const MICROCELL_KEYS: Readonly<Record<string, string>> = {
  dev: '042b8ebb644e417bfaf4db7857e3e9dde733766a3e718b06e063883e2e1e6a9d64977ae7703922c9f605e534a9cf8db06069c492c30cc7797c46611da2e8b0330a',
};

export interface PagesFile {
  readonly role: 'bootloader' | 'partitions' | 'otadata' | 'app';
  readonly path: string;
  readonly offset: number;
  readonly size: number;
  readonly sha256: string;
  readonly signature?: { readonly key: string; readonly ecdsa_p256: string };
}

export interface PagesTarget {
  readonly device: string;
  readonly name: string;
  readonly model: number;
  readonly board: string;
  readonly chip: string;
  readonly files: readonly PagesFile[];
  /** The controls manifest the build carries (yggi/microcell tools/release/release.py `collect`): its path, size, SHA-256 and FNV-1a hash. */
  readonly manifest?: { readonly hash: string; readonly path: string; readonly size: number; readonly sha256: string };
}

export interface PagesRelease {
  readonly schema: 1;
  readonly family: string;
  readonly version: string;
  readonly channel: 'release' | 'next' | 'pr';
  readonly commit: string;
  readonly date: string;
  readonly notes?: string;
  readonly targets: readonly PagesTarget[];
}

export interface PagesIndex {
  readonly schema: 1;
  readonly family: string;
  readonly latest: string | null;
  readonly releases: readonly { readonly version: string; readonly date: string; readonly commit: string; readonly path: string; readonly targets: readonly string[] }[];
  readonly next?: { readonly version: string; readonly date: string; readonly commit: string; readonly path: string };
}

/** A path a document names, under the folder of the address it was read at; an address of its own as it is. */
export const joinUrl = (at: string, path: string): string => (/^[a-z]+:\/\//i.test(path) ? path : at.slice(0, at.lastIndexOf('/') + 1) + path.replace(/^\.\//, ''));

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The index, or why it can't be read. */
export function readIndex(v: unknown): PagesIndex | string {
  if (!isObject(v)) return 'its index is not JSON of an object';
  if (v.schema !== 1) return `its index is schema ${String(v.schema)}: this app reads 1`;
  if (!Array.isArray(v.releases)) return 'its index lists no releases';
  return v as unknown as PagesIndex;
}

/** A release.json, or why it can't be read. */
export function readRelease(v: unknown): PagesRelease | string {
  if (!isObject(v)) return 'a release.json is not JSON of an object';
  if (v.schema !== 1) return `a release.json is schema ${String(v.schema)}: this app reads 1`;
  if (typeof v.version !== 'string' || !Array.isArray(v.targets)) return 'a release.json names no version or targets';
  return v as unknown as PagesRelease;
}

/** A release's offers for a device (its id in its manifest and hello): one a board, its app's file. */
export function offersOf(r: PagesRelease, url: string, device: string): UpdateOffer[] {
  const dir = url.slice(0, url.lastIndexOf('/') + 1);
  return r.targets.flatMap((t) => {
    const app = t.device === device ? t.files.find((f) => f.role === 'app') : undefined;
    if (!app) return [];
    return [
      {
        line: `microcell-${device}`,
        version: r.version,
        channel: r.channel === 'release' ? ('release' as const) : ('next' as const),
        date: r.date.slice(0, 10),
        ...(r.notes ? { notes: r.notes } : {}),
        board: t.board,
        chip: t.chip,
        file: {
          url: joinUrl(dir, app.path),
          size: app.size,
          sha256: app.sha256,
          ...(app.signature ? { signature: { key: app.signature.key, value: app.signature.ecdsa_p256 } } : {}),
        },
        seen: `${url}, built from yggi/microcell @ ${r.commit.slice(0, 7)}`,
      },
    ];
  });
}

/** Every release the index names for a device, the newest first, then `next` where asked: each read in turn by `get`. */
export async function microcellOffers(
  get: (url: string) => Promise<unknown>,
  device: string,
  options: { readonly next?: boolean; readonly base?: string } = {},
): Promise<UpdateOffer[] | string> {
  const base = options.base ?? MICROCELL_RELEASES;
  let index: PagesIndex | string;
  try {
    index = readIndex(await get(joinUrl(base, 'index.json')));
  } catch (e) {
    return `its releases could not be read at ${base}: ${e instanceof Error ? e.message : String(e)}`;
  }
  if (typeof index === 'string') return index;
  const paths = [...index.releases.map((r) => r.path), ...(options.next && index.next ? [index.next.path] : [])];
  const out: UpdateOffer[] = [];
  for (const path of paths) {
    const url = joinUrl(base, path);
    try {
      const r = readRelease(await get(url));
      if (typeof r === 'string') return `${url}: ${r}`;
      out.push(...offersOf(r, url, device));
    } catch (e) {
      return `${url} could not be read: ${e instanceof Error ? e.message : String(e)}`;
    }
  }
  return out;
}

/** How many releases a lookup by hash reads past `next`, newest first: a build older than these is asked of the unit. */
export const MANIFEST_LOOKUP_RELEASES = 8;

/**
 * A manifest its Pages publish for a device whose FNV-1a hash is this one (decision 172): `next` first, then the newest
 * releases; its text and where it was read, or null where none is published or the Pages can't be read. The caller
 * checks the text against the hash.
 */
export async function manifestOnPages(
  getText: (url: string) => Promise<string>,
  device: string,
  hash: number,
  base: string = MICROCELL_RELEASES,
): Promise<{ readonly text: string; readonly url: string } | null> {
  const want = hash.toString(16).padStart(8, '0');
  try {
    const index = readIndex(JSON.parse(await getText(joinUrl(base, 'index.json'))));
    if (typeof index === 'string') return null;
    const paths = [...(index.next ? [index.next.path] : []), ...index.releases.slice(0, MANIFEST_LOOKUP_RELEASES).map((r) => r.path)];
    for (const path of paths) {
      const at = joinUrl(base, path);
      const r = readRelease(JSON.parse(await getText(at)));
      if (typeof r === 'string') continue;
      const t = r.targets.find((x) => x.device === device && x.manifest?.hash === want);
      if (t?.manifest) {
        const url = joinUrl(at, t.manifest.path);
        return { text: await getText(url), url };
      }
    }
  } catch {
    return null;
  }
  return null;
}
