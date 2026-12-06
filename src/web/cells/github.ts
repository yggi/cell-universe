// Another tag of cells than the one this app pins (decision 040, cell-universe#37 rung 3), read from GitHub when the
// person asks: its files listed by GitHub's git trees API (`api.github.com/repos/yggi/cells/git/trees/<tag>?recursive=1`,
// one request, no key, every path at once) and each read from GitHub's raw files (`raw.githubusercontent.com`), eight
// at a time; kept in the home's `.repositories/` (a dot folder: never listed as pages, never mirrored, deletable), so
// a tag is fetched once.
import { treePaths, type CellsFile } from '../../core';
import type { Store } from '../store';

const CACHE = '.repositories';
const AT_ONCE = 8;

async function cached(home: Store, tag: string): Promise<CellsFile[] | undefined> {
  try {
    const dir = await home.root.getDirectoryHandle(CACHE);
    const file = await (await dir.getFileHandle(`cells-${tag}.json`)).getFile();
    return JSON.parse(await file.text()) as CellsFile[];
  } catch {
    return undefined;
  }
}

async function keep(home: Store, tag: string, files: readonly CellsFile[]): Promise<void> {
  const dir = await home.root.getDirectoryHandle(CACHE, { create: true });
  const w = await (await dir.getFileHandle(`cells-${tag}.json`, { create: true })).createWritable();
  await w.write(JSON.stringify(files));
  await w.close();
}

/** A tag's cells pages, from the cache or from GitHub; `progress` told how many of how many are read. */
export async function cellsAtTag(home: Store, tag: string, progress?: (done: number, of: number) => void): Promise<CellsFile[]> {
  const kept = await cached(home, tag);
  if (kept) return kept;
  const res = await fetch(`https://api.github.com/repos/yggi/cells/git/trees/${encodeURIComponent(tag)}?recursive=1`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(res.status === 404 ? `cells has no tag ${tag}` : `GitHub answered ${res.status} for the listing of ${tag}`);
  const paths = treePaths(await res.json());
  if (!paths.length) throw new Error(`cells at ${tag} has no examples or fragments`);
  const files: CellsFile[] = [];
  let next = 0;
  const one = async (): Promise<void> => {
    while (next < paths.length) {
      const path = paths[next++]!;
      const r = await fetch(`https://raw.githubusercontent.com/yggi/cells/${encodeURIComponent(tag)}/${path}`);
      if (!r.ok) throw new Error(`GitHub answered ${r.status} for ${path} at ${tag}`);
      files.push({ path, text: await r.text() });
      progress?.(files.length, paths.length);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, one));
  await keep(home, tag, files);
  return files;
}

/** Forget a tag's kept files. */
export async function forgetTag(home: Store, tag: string): Promise<void> {
  try {
    await (await home.root.getDirectoryHandle(CACHE)).removeEntry(`cells-${tag}.json`);
  } catch {
    // nothing kept
  }
}
