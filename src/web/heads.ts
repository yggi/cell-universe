// Heads kept in the library's hidden `.heads/` (decision 121): the first second of a recording as a recipe that needs
// the whole one plays it, so the next tap starts at once; 16-bit, held to `HEADS_BUDGET` with the least recently played
// let go, indexed in `.heads/kept.json`. Read from this home alone, never from a backend's space: it is a cache.
import { HEADS_BUDGET, decodeWav, encodeWav16Channels, headsOverBudget, type Head, type HeadIndex } from '../core';
import { readBytes, removeFiles, writeFiles, type Store } from './store';

const INDEX = '.heads/kept.json';
/** One change to the index at a time. */
let queue: Promise<unknown> = Promise.resolve();
const serial = <T>(f: () => Promise<T>): Promise<T> => {
  const next = queue.then(f, f);
  queue = next.catch(() => undefined);
  return next;
};

async function bytesAt(store: Store, path: string): Promise<Uint8Array | undefined> {
  try {
    return await readBytes(store, path);
  } catch {
    return undefined;
  }
}
async function indexOf(store: Store): Promise<Record<string, { size: number; at: number }>> {
  const b = await bytesAt(store, INDEX);
  try {
    return b ? (JSON.parse(new TextDecoder().decode(b)) as Record<string, { size: number; at: number }>) : {};
  } catch {
    return {};
  }
}
const writeIndex = (store: Store, index: HeadIndex) => writeFiles(store, [{ path: INDEX, data: JSON.stringify(index) }]);

/** The head kept at `path`, its use noted; none when none is kept. */
export async function keptHead(store: Store, path: string): Promise<Head | undefined> {
  const b = await bytesAt(store, path);
  if (!b) return undefined;
  const d = decodeWav(b);
  if ('problem' in d) return undefined;
  void serial(async () => {
    const index = await indexOf(store);
    if (index[path]) await writeIndex(store, { ...index, [path]: { ...index[path], at: Date.now() } });
  });
  return { channels: d.channels, rate: d.rate, whole: false };
}

/** A head kept at `path`, and the least recently played let go past the budget. */
export function keepHead(store: Store, path: string, head: Head, budget = HEADS_BUDGET): Promise<void> {
  return serial(async () => {
    const { bytes } = encodeWav16Channels(head.channels, head.rate);
    await writeFiles(store, [{ path, data: bytes }]);
    const index: Record<string, { size: number; at: number }> = { ...(await indexOf(store)), [path]: { size: bytes.length, at: Date.now() } };
    const gone = headsOverBudget(index, budget);
    if (gone.length) await removeFiles(store, gone);
    for (const p of gone) delete index[p];
    await writeIndex(store, index);
  });
}
