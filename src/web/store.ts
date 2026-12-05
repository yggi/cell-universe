// The library on disk: a directory handle, the browser's own (OPFS, every Chromium, the tablet's home) or a folder the
// person picks on the desktop (the File System Access API); both are written the same way (decisions 002 and 005).
import { FORMAT, LIBRARY_PAGE, readLibrary, type Library, type LibraryFile } from '../core';

export interface Store {
  readonly label: string;
  readonly root: FileSystemDirectoryHandle;
}

type Picker = { showDirectoryPicker?: (o?: { mode?: 'read' | 'readwrite'; id?: string }) => Promise<FileSystemDirectoryHandle> };

/** Whether this browser lets a person pick a folder (desktop Chromium does; Android Chrome is to be checked, cell-universe#1). */
export const canPickFolder = (): boolean => typeof (globalThis as Picker).showDirectoryPicker === 'function';

export async function browserStore(): Promise<Store> {
  const root = await (await navigator.storage.getDirectory()).getDirectoryHandle('library', { create: true });
  await ensureLibraryPage(root);
  return { label: 'this browser', root };
}

export async function folderStore(): Promise<Store> {
  const root = await (globalThis as Picker).showDirectoryPicker!({ mode: 'readwrite', id: 'cell-universe' });
  await ensureLibraryPage(root);
  return { label: root.name, root };
}

async function ensureLibraryPage(root: FileSystemDirectoryHandle): Promise<void> {
  try {
    await root.getFileHandle(`${LIBRARY_PAGE}.md`);
  } catch {
    await write(root, `${LIBRARY_PAGE}.md`, `---\nformat: ${FORMAT}\n---\n\nA cell-universe library.\n`);
  }
}

async function dirOf(root: FileSystemDirectoryHandle, path: string, create: boolean): Promise<[FileSystemDirectoryHandle, string]> {
  const parts = path.split('/');
  let dir = root;
  for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create });
  return [dir, parts[parts.length - 1]!];
}

async function write(root: FileSystemDirectoryHandle, path: string, data: Uint8Array | string): Promise<void> {
  const [dir, name] = await dirOf(root, path, true);
  const file = await (await dir.getFileHandle(name, { create: true })).createWritable();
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

export async function readBytes(store: Store, path: string): Promise<Uint8Array> {
  const [dir, name] = await dirOf(store.root, path, false);
  return new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer());
}

/** Every page's text and every other file's path, walking the library. */
export async function load(store: Store): Promise<Library> {
  const texts: Record<string, string> = {};
  const files: string[] = [];
  const walk = async (dir: FileSystemDirectoryHandle, prefix: string): Promise<void> => {
    for await (const [name, handle] of dir as unknown as AsyncIterable<[string, FileSystemHandle]>) {
      if (name.startsWith('.')) continue;
      if (handle.kind === 'directory') await walk(handle as FileSystemDirectoryHandle, `${prefix}${name}/`);
      else if (name.endsWith('.md')) texts[`${prefix}${name}`] = await (await (handle as FileSystemFileHandle).getFile()).text();
      else files.push(`${prefix}${name}`);
    }
  };
  await walk(store.root, '');
  return readLibrary(texts, files);
}
