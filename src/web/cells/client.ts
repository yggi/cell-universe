// The page's way to the cells worker (decision 039): one worker, made when first asked, each request answered by id.
import type { EntryView, FromCells, ToCells } from './messages';

let worker: Worker | undefined;
let next = 0;
const waiting = new Map<number, (m: FromCells) => void>();

type Ask = ToCells extends infer T ? (T extends { id: number } ? Omit<T, 'id'> : never) : never;
function ask(m: Ask): Promise<FromCells> {
  if (!worker) {
    worker = new Worker(new URL('./cells.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<FromCells>) => {
      waiting.get(e.data.id)?.(e.data);
      waiting.delete(e.data.id);
    };
  }
  const id = next++;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    worker!.postMessage({ ...m, id } as ToCells);
  });
}
const fail = (m: FromCells): never => {
  throw new Error(m.type === 'problem' ? m.problem : `cells answered ${m.type}`);
};

/** The person's cells pages filed as cells' layer, and the catalogue it makes with the seed. */
export async function fileLayer(
  pages: readonly { readonly name: string; readonly text: string }[],
): Promise<{ entries: readonly EntryView[]; left: readonly string[]; folders: readonly (readonly [string, string])[] }> {
  const m = await ask({ type: 'layer', pages });
  return m.type === 'layer' ? { entries: m.entries, left: m.left, folders: m.folders } : fail(m);
}

/** A file brought in as a cells page, as cells reads it, or why it isn't one (thrown). */
export async function cellsFile(name: string, text: string) {
  const m = await ask({ type: 'file', name, text });
  return m.type === 'file' ? { text: m.text, role: m.role } : fail(m);
}

/** A fragment's nearest, by cells' repository. */
export async function nearOf(entry: string, k = 8) {
  const m = await ask({ type: 'near', entry, k });
  return m.type === 'near' ? m.near : fail(m);
}

/** A fragment heard alone, or a piece, rendered by cells to a 32-bit float WAV. */
export async function renderOf(role: 'fragment' | 'piece', text: string, seconds?: number) {
  const m = await ask({ type: 'render', role, text, ...(seconds ? { seconds } : {}) });
  return m.type === 'render' ? m : fail(m);
}

export type { EntryView };
