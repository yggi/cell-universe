// A SilverBullet space over its HTTP API (decisions 058 and 060): its listing, its pages and their files, fetched with
// the person's own sign-in to SilverBullet in this browser, a cookie sent because the app is served on the space's own
// origin by the local stack (`tools/local/`); and the space as one side of a sync, when it is the library's backend.
// SilverBullet sends no CORS headers, so a space on another origin can't be reached from here.
import { isSpacePage, type Entry, type Side, type SpaceFile } from '../core';
import { readBytes, writeFiles, type Store } from './store';

/** How many files are fetched at once. */
const AT_ONCE = 8;
const HEADERS = { 'X-Sync-Mode': 'true' };

/** What stops a whole space being read: it can't be reached, or the person isn't signed in. */
class SpaceRefused extends Error {}

async function get(url: string, init: RequestInit = {}): Promise<Response> {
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
  if (!res.ok) throw new Error(`SilverBullet answered ${res.status} for ${url}.`);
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
 * A space as one side of a sync (decision 060): a file's token is the time the space last changed it, which a write
 * answers with and the listing repeats; SilverBullet's own `Library/` and dot folders are never listed.
 */
export function spaceSide(space: string): Side {
  return {
    label: space,
    async list() {
      return (await spaceListing(space)).filter((f) => isLibraryFile(f.name)).map((f): Entry => ({ path: f.name, token: String(f.lastModified) }));
    },
    get: (path) => spaceFile(space, path),
    async put(path, data) {
      const res = await get(fsUrl(space, path), { method: 'PUT', body: data as BodyInit, headers: { 'Content-Type': 'application/octet-stream' } });
      const at = res.headers.get('X-Last-Modified');
      if (at) return at;
      const listed = (await spaceListing(space)).find((f) => f.name === path);
      if (!listed) throw new Error(`${space} took ${path} but doesn't list it`);
      return String(listed.lastModified);
    },
    async remove(path) {
      await get(fsUrl(space, path), { method: 'DELETE' });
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
      return await readBytes(store, kept);
    } catch {
      // not kept yet
    }
  const bytes = await spaceFile(space, path);
  if (store) await writeFiles(store, [{ path: kept, data: bytes }]).catch(() => undefined);
  return bytes;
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
