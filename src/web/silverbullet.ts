// A SilverBullet space over its HTTP API (decisions 058 and 060): its listing, its pages and their files, fetched with
// the person's own sign-in to SilverBullet in this browser, a cookie sent because the app is served on the space's own
// origin by the local stack (`tools/local/`); and the space as one side of a sync, when it is the library's backend.
// SilverBullet sends no CORS headers, so a space on another origin can't be reached from here.
import { ChangedSince, KEPT_BOUND, isSpacePage, toLetGo, type KeptFile, type Entry, type Expect, type Side, type SpaceFile } from '../core';
import { readBytes, removeFiles, writeFiles, type Store } from './store';

/** How many files are fetched at once. */
const AT_ONCE = 8;
const HEADERS = { 'X-Sync-Mode': 'true' };

/** What stops a whole space being read: it can't be reached, or the person isn't signed in. */
class SpaceRefused extends Error {}

async function get(url: string, init: RequestInit = {}, allow: readonly number[] = []): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(url, { ...init, headers: { ...HEADERS, ...(init.headers as Record<string, string> | undefined) }, credentials: 'include', cache: 'no-cache' });
  } catch {
    throw new SpaceRefused(
      `SilverBullet at ${new URL(url).origin} can't be reached from here: it isn't running, or it is on another origin than this app, which it doesn't allow. Serve the app beside it (tools/local) and add the space as /sb.`,
    );
  }
  if (res.status === 401 || res.status === 403 || res.redirected)
    throw new SpaceRefused(`SilverBullet asks you to sign in: open ${url.replace(/\/\.fs.*$/, '/')} in this browser, sign in, and come back.`);
  if (!res.ok && !allow.includes(res.status)) throw new Error(`SilverBullet answered ${res.status} for ${url}.`);
  return res;
}

/** A file's path in a space as a URL's path: each segment encoded. */
const fsUrl = (space: string, path: string) => `${space}/.fs/${path.split('/').map(encodeURIComponent).join('/')}`;

/** A space's listing: every file in it, the pages of the library and their attachments. */
export async function spaceListing(space: string): Promise<SpaceFile[]> {
  const res = await get(`${space}/.fs`);
  const list: unknown = await res.json().catch(() => null);
  if (!Array.isArray(list)) throw new Error(`${space} answered with no listing: is it a SilverBullet space?`);
  return (list as SpaceFile[]).filter((f) => f && typeof f.name === 'string');
}

/** The listed files that are pages of the library. */
export const spacePageFiles = (files: readonly SpaceFile[]): SpaceFile[] => files.filter(isSpacePage);

/** One file of a space, as bytes: an attachment fetched when it is wanted (a recording heard, a score played). */
export async function spaceFile(space: string, path: string): Promise<Uint8Array> {
  return new Uint8Array(await (await get(fsUrl(space, path))).arrayBuffer());
}

/**
 * Each listed page's text, fetched a few at a time, with progress. A file that fails on its own is named in `skipped`
 * and the rest still read; a space that can't be reached or wants a sign-in fails the whole read.
 */
export async function spaceTexts(
  space: string,
  files: readonly SpaceFile[],
  progress?: (done: number, of: number) => void,
): Promise<{ readonly texts: { readonly path: string; readonly text: string }[]; readonly skipped: string[] }> {
  const out: ({ path: string; text: string } | undefined)[] = new Array(files.length);
  const skipped: string[] = [];
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < files.length) {
      const i = next++;
      const f = files[i]!;
      try {
        const res = await get(fsUrl(space, f.name));
        out[i] = { path: f.name, text: await res.text() };
      } catch (e) {
        if (e instanceof SpaceRefused) throw e;
        skipped.push(`${f.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
      progress?.(++done, files.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, files.length) }, worker));
  return { texts: out.filter((t) => t !== undefined), skipped };
}

/** Whether a file of a space is the library's: no dot folder, not SilverBullet's own `Library/`. */
const isLibraryFile = (name: string) => !name.startsWith('Library/') && !name.split('/').some((part) => part.startsWith('.'));

/**
 * The condition a write or a deletion carries (cell-universe#104), as SilverBullet 3.0.1 takes it (run here against it):
 * `If-None-Match: *` for a file the space must not hold, `If-Match` on `"sha256:<hex>"` of the bytes it must hold, which it
 * hashes itself, so a change made in its editor or on its disk since is refused with 412. Where the bytes' hash isn't
 * known (an attachment left in the space, a sync kept before), the file's time is checked by HEAD just before, and its
 * revision sent where the space gives one: the gap left is the request's own.
 */
async function condition(space: string, path: string, expect: Expect | undefined): Promise<Record<string, string>> {
  if (!expect) return {};
  if ('absent' in expect) return { 'If-None-Match': '*' };
  if (expect.hash) return { 'If-Match': `"sha256:${expect.hash}"` };
  const head = await get(fsUrl(space, path), { method: 'HEAD' }, [404]);
  if (head.status === 404 || head.headers.get('X-Last-Modified') !== expect.token) throw new ChangedSince(path, space);
  const revision = head.headers.get('X-SilverBullet-Revision');
  return revision ? { 'If-Match': revision } : {};
}

/**
 * A space as one side of a sync (decision 060): a file's token is the time the space last changed it, which a write
 * answers with and the listing repeats; SilverBullet's own `Library/` and dot folders are never listed. A write or a
 * deletion that finds the file changed since the sync listed it is refused, never made (cell-universe#104).
 */
export function spaceSide(space: string): Side {
  return {
    label: space,
    async list() {
      return (await spaceListing(space)).filter((f) => isLibraryFile(f.name)).map((f): Entry => ({ path: f.name, token: String(f.lastModified) }));
    },
    get: (path) => spaceFile(space, path),
    async put(path, data, expect) {
      const headers = { 'Content-Type': 'application/octet-stream', ...(await condition(space, path, expect)) };
      const res = await get(fsUrl(space, path), { method: 'PUT', body: data as BodyInit, headers }, [412]);
      if (res.status === 412) throw new ChangedSince(path, space);
      const at = res.headers.get('X-Last-Modified');
      if (at) return at;
      const listed = (await spaceListing(space)).find((f) => f.name === path);
      if (!listed) throw new Error(`${space} took ${path} but doesn't list it`);
      return String(listed.lastModified);
    },
    async remove(path, expect) {
      const res = await get(fsUrl(space, path), { method: 'DELETE', headers: await condition(space, path, expect) }, [412]);
      if (res.status === 412) throw new ChangedSince(path, space);
    },
  };
}

/**
 * A space's file kept in the home's hidden `.remote/` by the space and its version: read from there when it was fetched
 * before, else fetched and kept, so it is heard again with no network. `folder` is the space's place there.
 */
export function keptSpaceFile(store: Store | null, folder: string, space: string, path: string, version: string): Promise<Uint8Array> {
  const kept = `${folder}/${version}/${path}`;
  // asked again while it comes (a page's editor and its suggested tags at once), it comes once, each asker given its own
  // copy: one may hand its buffer to a worker, which leaves it empty for the rest
  let got = coming.get(kept);
  if (!got) {
    got = keep(store, kept, space, path).finally(() => coming.delete(kept));
    coming.set(kept, got);
  }
  return got.then((bytes) => bytes.slice());
}

const coming = new Map<string, Promise<Uint8Array>>();

async function keep(store: Store | null, kept: string, space: string, path: string): Promise<Uint8Array> {
  if (store)
    try {
      const bytes = await readBytes(store, kept);
      void used(store, kept, bytes.length);
      return bytes;
    } catch {
      // not kept yet
    }
  const bytes = await spaceFile(space, path);
  if (store)
    await writeFiles(store, [{ path: kept, data: bytes }])
      .then(() => used(store, kept, bytes.length))
      .catch(() => undefined);
  return bytes;
}

/** The index of what `.remote/` keeps: each file's size and when it was last kept or read. */
const INDEX = '.remote/kept.json';

async function readIndex(store: Store): Promise<Map<string, KeptFile>> {
  try {
    const list = JSON.parse(new TextDecoder().decode(await readBytes(store, INDEX))) as unknown;
    return new Map(
      (Array.isArray(list) ? list : [])
        .filter((f): f is KeptFile => !!f && typeof f.path === 'string' && typeof f.bytes === 'number' && typeof f.used === 'string')
        .map((f) => [f.path, f]),
    );
  } catch {
    return new Map();
  }
}

let indexing: Promise<unknown> = Promise.resolve();

/**
 * A kept file marked as used now, and `.remote/` held to its bound (cell-universe#104): the least recently used let go
 * until the rest fit, never this one; one at a time, since several may be fetched at once. A file kept before the index
 * was is not in it, and goes when its space is read again (decision 060).
 */
function used(store: Store, path: string, bytes: number): Promise<unknown> {
  indexing = indexing
    .then(async () => {
      const index = await readIndex(store);
      index.set(path, { path, bytes, used: new Date().toISOString() });
      const go = toLetGo([...index.values()], KEPT_BOUND, path);
      if (go.length) await removeFiles(store, go);
      for (const p of go) index.delete(p);
      await writeFiles(store, [{ path: INDEX, data: new TextEncoder().encode(JSON.stringify([...index.values()])) }]);
    })
    .catch(() => undefined);
  return indexing;
}

/** Where a space's fetched files are kept in the home: a hidden folder named by its address's hash (FNV-1a). */
export function keptFolderOf(space: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < space.length; i++) h = Math.imul(h ^ space.charCodeAt(i), 0x01000193);
  return `.remote/${(h >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * The library's backend, as the server the app is served from declares it in `backend.json` beside the app (the local
 * stack writes it): a SilverBullet space on this origin, or null where there is none (GitHub Pages, a file server).
 */
export async function declaredBackend(base: string): Promise<{ readonly space: string } | null> {
  try {
    const res = await fetch(new URL('backend.json', base), { cache: 'no-cache' });
    if (!res.ok) return null;
    const b = (await res.json()) as { silverbullet?: unknown };
    return typeof b?.silverbullet === 'string' && b.silverbullet ? { space: b.silverbullet } : null;
  } catch {
    return null;
  }
}
