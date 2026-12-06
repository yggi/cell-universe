// The library's mirror (decision 015): its home is this browser's storage (OPFS) and a folder the person picks on the
// desktop is a mirror, synced both ways by core's plan (src/core/sync/mirror.ts). A directory handle, either side's, is a `Side`; the folder's
// handle is kept in IndexedDB, so it is offered again after a reload, its permission asked for with a click.
import { NEVER_SYNCED, syncSides, type Entry, type Side, type Step, type SyncReport, type SyncState } from '../core';
import { FRESH_LIBRARY_PAGE, type Store } from './store';

/** A directory as one side of a mirror: a file's token is its size and its modification time. */
export function directorySide(root: FileSystemDirectoryHandle, label: string): Side {
  const at = async (path: string, create: boolean): Promise<[FileSystemDirectoryHandle, string]> => {
    const parts = path.split('/');
    let dir = root;
    for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p, { create });
    return [dir, parts[parts.length - 1]!];
  };
  const token = (f: File) => `${f.size}:${f.lastModified}`;
  return {
    label,
    async list() {
      const out: Entry[] = [];
      const walk = async (dir: FileSystemDirectoryHandle, prefix: string): Promise<void> => {
        for await (const [name, handle] of dir as unknown as AsyncIterable<[string, FileSystemHandle]>) {
          if (name.startsWith('.')) continue;
          if (handle.kind === 'directory') await walk(handle as FileSystemDirectoryHandle, `${prefix}${name}/`);
          else out.push({ path: `${prefix}${name}`, token: token(await (handle as FileSystemFileHandle).getFile()) });
        }
      };
      await walk(root, '');
      return out;
    },
    async get(path) {
      const [dir, name] = await at(path, false);
      return new Uint8Array(await (await (await dir.getFileHandle(name)).getFile()).arrayBuffer());
    },
    async put(path, data) {
      const [dir, name] = await at(path, true);
      const handle = await dir.getFileHandle(name, { create: true });
      const w = await handle.createWritable();
      await w.write(data as FileSystemWriteChunkType);
      await w.close();
      return token(await handle.getFile());
    },
    async remove(path) {
      const [dir, name] = await at(path, false);
      await dir.removeEntry(name);
    },
  };
}

// --- the folder's handle, kept between visits ---

const DB = 'cell-universe';
const HANDLES = 'handles';

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(HANDLES);
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error);
  });
}

async function handles<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db();
  return new Promise((resolve, reject) => {
    const req = run(d.transaction(HANDLES, mode).objectStore(HANDLES));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

type Permissioned = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (o: { mode: 'readwrite' }) => Promise<PermissionState>;
};
type Picker = { showDirectoryPicker?: (o?: { mode?: 'read' | 'readwrite'; id?: string }) => Promise<FileSystemDirectoryHandle> };

/** Whether this browser lets a person pick a folder (desktop Chromium does; Chrome on Android is unchecked, docs/questions.md). */
export const canMirror = (): boolean => typeof (globalThis as Picker).showDirectoryPicker === 'function';

/** The mirror's folder, as remembered: its handle, and whether it may be written without asking again. */
export async function rememberedMirror(): Promise<{ readonly folder: FileSystemDirectoryHandle; readonly granted: boolean } | null> {
  const folder = (await handles('readonly', (s) => s.get('mirror'))) as Permissioned | undefined;
  if (!folder) return null;
  const state = (await folder.queryPermission?.({ mode: 'readwrite' })) ?? 'granted';
  return { folder, granted: state === 'granted' };
}

/** Asks for the folder's permission again; it needs a click. */
export async function regrant(folder: FileSystemDirectoryHandle): Promise<boolean> {
  return ((await (folder as Permissioned).requestPermission?.({ mode: 'readwrite' })) ?? 'granted') === 'granted';
}

/**
 * A folder picked as the mirror, and remembered. A folder other than the one remembered starts from no sync state, even
 * under the same name: the record is by name, and another folder's state would read its missing files as deleted.
 */
export async function pickMirror(home: Store): Promise<FileSystemDirectoryHandle> {
  const folder = await (globalThis as Picker).showDirectoryPicker!({ mode: 'readwrite', id: 'cell-universe-mirror' });
  const before = (await handles('readonly', (s) => s.get('mirror'))) as FileSystemDirectoryHandle | undefined;
  if (!before || !(await before.isSameEntry(folder))) await forgetRecord(home);
  await handles('readwrite', (s) => s.put(folder, 'mirror'));
  return folder;
}

/** A folder remembered as the mirror again, as when an Undo brings a removed mirror back. */
export async function rememberMirror(folder: FileSystemDirectoryHandle): Promise<void> {
  await handles('readwrite', (s) => s.put(folder, 'mirror'));
}

/** The mirror forgotten: the folder and its files stay as they are; the next mirror starts from no state. */
export async function forgetMirror(home: Store): Promise<void> {
  await handles('readwrite', (s) => s.delete('mirror'));
  await forgetRecord(home);
}

async function forgetRecord(home: Store): Promise<void> {
  try {
    const dir = await home.root.getDirectoryHandle(SYNC_DIR);
    await dir.removeEntry(RECORD_FILE);
  } catch {
    // never synced
  }
}

// --- the sync's own record, kept at home under .sync/ ---

export interface MirrorRecord {
  readonly folder: string;
  readonly synced: string;
  readonly state: SyncState;
  /** The mirror's repository page when it was synced (decision 040): gone since, the mirror was removed. */
  readonly page?: string;
}

const SYNC_DIR = '.sync';
const RECORD_FILE = 'mirror.json';

/** The sync's record, or null when there is none; one that can't be read is said, not taken for none. */
export async function readRecord(home: Store): Promise<MirrorRecord | null> {
  let text: string;
  try {
    const dir = await home.root.getDirectoryHandle(SYNC_DIR);
    text = await (await (await dir.getFileHandle(RECORD_FILE)).getFile()).text();
  } catch (e) {
    if (e instanceof DOMException && e.name === 'NotFoundError') return null;
    throw e;
  }
  let r: Partial<MirrorRecord> | null = null;
  try {
    r = JSON.parse(text) as Partial<MirrorRecord> | null;
  } catch {
    // said below
  }
  if (!r || typeof r.folder !== 'string' || typeof r.synced !== 'string' || !r.state || typeof r.state.entries !== 'object' || r.state.entries === null)
    throw new Error(`The mirror's record (${SYNC_DIR}/${RECORD_FILE}) can't be read; forget the mirror and connect it again.`);
  return r as MirrorRecord;
}

export async function writeRecord(home: Store, record: MirrorRecord): Promise<void> {
  const dir = await home.root.getDirectoryHandle(SYNC_DIR, { create: true });
  const w = await (await dir.getFileHandle(RECORD_FILE, { create: true })).createWritable();
  await w.write(JSON.stringify(record, null, 1));
  await w.close();
}

/**
 * The home and the folder brought level. A home never synced and holding only the library page this app wrote for it
 * gives way to the folder's, so a folder that is already a library becomes the home's library.
 */
export async function syncMirror(
  home: Store,
  folder: FileSystemDirectoryHandle,
  confirm: (steps: readonly Step[]) => boolean | Promise<boolean>,
  now: string,
  page?: string,
): Promise<{ readonly report: SyncReport } | { readonly problem: string }> {
  const record = await readRecord(home);
  const state = record && record.folder === folder.name ? record.state : NEVER_SYNCED;
  const homeSide = directorySide(home.root, home.label);
  if (state === NEVER_SYNCED) {
    const listed = await homeSide.list();
    if (listed.length === 1 && listed[0]!.path === 'universe.md' && new TextDecoder().decode(await homeSide.get('universe.md')) === FRESH_LIBRARY_PAGE) {
      const mirrorHas = (await directorySide(folder, folder.name).list()).some((e) => e.path === 'universe.md');
      if (mirrorHas) await homeSide.remove('universe.md');
    }
  }
  const r = await syncSides(homeSide, directorySide(folder, folder.name), state, confirm);
  if ('problem' in r) return r;
  await writeRecord(home, { folder: folder.name, synced: now, state: r.state, ...(page ? { page } : {}) });
  return { report: r.report };
}

/** Asks the browser to keep this site's storage (OPFS) from being cleared under pressure; what is used, of what. */
export async function storageStanding(ask: boolean): Promise<{ readonly persisted: boolean; readonly used?: number; readonly quota?: number }> {
  const s = navigator.storage;
  const persisted = ask ? await s.persist() : await s.persisted();
  const e = await s.estimate();
  return { persisted, ...(e.usage !== undefined ? { used: e.usage } : {}), ...(e.quota !== undefined ? { quota: e.quota } : {}) };
}
