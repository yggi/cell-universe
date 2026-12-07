// The library's backend (decision 060): where the app is served beside a SilverBullet space (the local stack declares
// it in `backend.json`), the library is kept there, and this browser's home (OPFS) is its working copy, synced both ways
// by core's plan (src/core/sync/mirror.ts) with the space as the other side: pages come home whole, attachments are
// left in the space until wanted, then fetched and kept in `.remote/`. The sync's record is kept at home under `.sync/`.
import { LIBRARY_PAGE, NEVER_SYNCED, lazyFiles, syncSides, type Laziness, type Step, type SyncReport, type SyncState } from '../core';
import { sha256 } from './codec';
import { directorySide } from './mirror';
import { keptFolderOf, keptSpaceFile, spaceSide } from './silverbullet';
import { FRESH_LIBRARY_PAGE, type Store } from './store';

export interface BackendRecord {
  readonly space: string;
  readonly synced: string;
  readonly state: SyncState;
}

const SYNC_DIR = '.sync';
const RECORD_FILE = 'backend.json';
const ROOT_PAGE = `${LIBRARY_PAGE}.md`;

/** The backend's record, or null when this home never synced with it. */
export async function readBackendRecord(home: Store): Promise<BackendRecord | null> {
  try {
    const dir = await home.root.getDirectoryHandle(SYNC_DIR);
    const r = JSON.parse(await (await (await dir.getFileHandle(RECORD_FILE)).getFile()).text()) as Partial<BackendRecord> | null;
    if (!r || typeof r.space !== 'string' || typeof r.synced !== 'string' || !r.state || typeof r.state.entries !== 'object' || r.state.entries === null) return null;
    return r as BackendRecord;
  } catch {
    return null;
  }
}

async function writeBackendRecord(home: Store, record: BackendRecord): Promise<void> {
  const dir = await home.root.getDirectoryHandle(SYNC_DIR, { create: true });
  const w = await (await dir.getFileHandle(RECORD_FILE, { create: true })).createWritable();
  await w.write(JSON.stringify(record, null, 1));
  await w.close();
}

/** An attachment is left in the space until it is wanted; a page always comes home. */
const lazy = (path: string) => !path.endsWith('.md');

/**
 * The home and the space brought level. A home never synced with this space and holding only the library page this app
 * wrote for it gives way to the space's, so a space that is already a library becomes the home's library. `held` says
 * which attachments the home's pages still name.
 */
export async function syncBackend(
  home: Store,
  space: string,
  confirm: (steps: readonly Step[]) => boolean | Promise<boolean>,
  now: string,
  held: Laziness['held'],
): Promise<{ readonly report: SyncReport; readonly state: SyncState } | { readonly problem: string }> {
  const record = await readBackendRecord(home);
  const state = record && record.space === space ? record.state : NEVER_SYNCED;
  const homeSide = directorySide(home.root, home.label);
  const other = spaceSide(space);
  if (state === NEVER_SYNCED) {
    const listed = await homeSide.list();
    if (listed.length === 1 && listed[0]!.path === ROOT_PAGE && new TextDecoder().decode(await homeSide.get(ROOT_PAGE)) === FRESH_LIBRARY_PAGE) {
      if ((await other.list()).some((e) => e.path === ROOT_PAGE)) await homeSide.remove(ROOT_PAGE);
    }
  }
  const r = await syncSides(homeSide, other, state, confirm, { lazy, held }, sha256);
  if ('problem' in r) return r;
  await writeBackendRecord(home, { space, synced: now, state: r.state });
  return r;
}

/** The attachments the home leaves in the space, by path, with the space's version of each. */
export async function backendLazyFiles(home: Store, space: string): Promise<ReadonlyMap<string, string>> {
  const record = await readBackendRecord(home);
  return record && record.space === space ? lazyFiles(record.state) : new Map();
}

/** An attachment left in the space, fetched when it is wanted and kept in `.remote/`. */
export const backendFile = (home: Store, space: string, path: string, version: string): Promise<Uint8Array> => keptSpaceFile(home, keptFolderOf(space), space, path, version);
