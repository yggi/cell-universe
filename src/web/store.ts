// The library on disk: its home is a directory in the browser's own storage (OPFS), which every Chromium has, the
// tablet's too; a folder on the desktop is a mirror of it (decisions 002, 005 and 015; ./mirror.ts).
import { FORMAT, LIBRARY_PAGE, readLibrary, type Library, type LibraryFile } from '../core';

export interface Store {
  readonly label: string;
  readonly root: FileSystemDirectoryHandle;
  /**
   * Where a file not at home is read from when it is wanted (decision 060): an attachment a library kept in SilverBullet
   * leaves in its space until then. It rejects a path it doesn't hold, as a missing file.
   */
  fallback?: (path: string) => Promise<Uint8Array>;
}

/** The library page a new home starts with; a mirror's own takes its place at the first sync (./mirror.ts). */
export const FRESH_LIBRARY_PAGE = `---\nformat: ${FORMAT}\n---\n\nA cell-universe library.\n`;

/** The library's home, made on first use. */
export async function browserStore(): Promise<Store> {
  const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('library', { create: true });
  await ensureLibraryPage(root);
  return { label: 'this browser', root };
}

async function ensureLibraryPage(root: FileSystemDirectoryHandle): Promise<void> {
  try {
    await root.getFileHandle(`${LIBRARY_PAGE}.md`);
  } catch {
    await write(root, `${LIBRARY_PAGE}.md`, FRESH_LIBRARY_PAGE);
  }
}

/** The folder a path's file is in, made when `create` is given, and the file's name. */
export async function dirOf(root: FileSystemDirectoryHandle, path: string, create: boolean): Promise<[FileSystemDirectoryHandle, string]> {
  const parts = path.split('/');
  let dir = root;
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create });
  return [dir, parts[parts.length - 1]!];
}

/**
 * Every file under a folder, by its path, those under a name starting with `.` left out (`.sync/`, `.peaks/`) but the
 * top-level folders named in `kept` (the library's `.history/`, decision 176, where a mirror syncs it). Folders
 * and files are visited at once, not one after another (a library of 600 pages read in a quarter of the time), so a
 * visit may not count on any order.
 */
export async function walkFiles(root: FileSystemDirectoryHandle, visit: (path: string, file: FileSystemFileHandle) => Promise<void>, kept: readonly string[] = []): Promise<void> {
  const walk = async (dir: FileSystemDirectoryHandle, prefix: string): Promise<void> => {
    const pending: Promise<void>[] = [];
    for await (const [name, handle] of dir as unknown as AsyncIterable<[string, FileSystemHandle]>) {
      if (name.startsWith('.') && !(prefix === '' && kept.includes(name))) continue;
      pending.push(handle.kind === 'directory' ? walk(handle as FileSystemDirectoryHandle, `${prefix}${name}/`) : visit(`${prefix}${name}`, handle as FileSystemFileHandle));
    }
    await Promise.all(pending);
  };
  await walk(root, '');
}

/** Whether a file holds these bytes already. */
async function holds(handle: FileSystemFileHandle, data: Uint8Array): Promise<boolean> {
  const file = await handle.getFile();
  if (file.size !== data.length) return false;
  const have = new Uint8Array(await file.arrayBuffer());
  for (let i = 0; i < have.length; i++) if (have[i] !== data[i]) return false;
  return true;
}

async function write(root: FileSystemDirectoryHandle, path: string, data: Uint8Array | string): Promise<void> {
  const [dir, name] = await dirOf(root, path, true);
  const handle = await dir.getFileHandle(name, { create: true });
  // an attachment with the same bytes is left as it is, so its time, the mirror's token, stays
  if (typeof data !== 'string' && (await holds(handle, data))) return;
  const file = await handle.createWritable();
  await file.write(data as FileSystemWriteChunkType);
  await file.close();
}

/** Files written into the library; an attachment already there with the same bytes is left as it is. */
export async function writeFiles(store: Store, files: readonly LibraryFile[], progress?: (done: number, of: number) => void): Promise<void> {
  for (const [i, f] of files.entries()) {
    await write(store.root, f.path, f.data);
    progress?.(i + 1, files.length);
  }
}

/** Files taken out of the library; one already gone is passed over. Returns the paths it removed. */
export async function removeFiles(store: Store, paths: readonly string[]): Promise<string[]> {
  const removed: string[] = [];
  for (const path of paths) {
    try {
      const [dir, name] = await dirOf(store.root, path, false);
      await dir.removeEntry(name);
      removed.push(path);
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'NotFoundError')) throw e;
    }
  }
  return removed;
}

/** A folder and everything in it taken out of the library's home; one already gone is passed over. */
export async function removeFolder(store: Store, path: string): Promise<void> {
  try {
    const [dir, name] = await dirOf(store.root, path, false);
    await dir.removeEntry(name, { recursive: true });
  } catch (e) {
    if (!(e instanceof DOMException && e.name === 'NotFoundError')) throw e;
  }
}

/** A file's bytes: from home, else from the store's fallback where it has one (an attachment left in the backend's space). */
export async function readBytes(store: Store, path: string): Promise<Uint8Array> {
  try {
    const [dir, name] = await dirOf(store.root, path, false);
    return new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer());
  } catch (e) {
    if (store.fallback && e instanceof DOMException && (e.name === 'NotFoundError' || e.name === 'TypeMismatchError')) return store.fallback(path);
    throw e;
  }
}

/** Every page's text and every other file's path, walking the library. */
export async function load(store: Store, elsewhere: readonly string[] = []): Promise<Library> {
  const texts: Record<string, string> = {};
  const files: string[] = [];
  await walkFiles(store.root, async (path, handle) => {
    if (path.endsWith('.md')) texts[path] = await (await handle.getFile()).text();
    else files.push(path);
  });
  // in the order of their paths, whatever order the walk read them in; attachments kept elsewhere (the backend's
  // space, decision 060) stand beside their pages too
  const sorted = Object.fromEntries(Object.entries(texts).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  return readLibrary(sorted, [...new Set([...files, ...elsewhere])].sort());
}
