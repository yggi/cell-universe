// The page's way to the cells worker (decision 039): one worker, made when first asked, each request answered by id.
import type { CellsDiagnostic, EntryView, FromCells, RemotePage, ToCells } from './messages';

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

/** A MIDI file heard through the instrument a cells page takes (`&bassV from bass`), rendered by cells to a WAV (decision 052). */
export async function throughOf(midi: Uint8Array, page: string, seconds?: number) {
  const m = await ask({ type: 'through', midi, page, ...(seconds ? { seconds } : {}) });
  return m.type === 'render' ? m : fail(m);
}

/** A cells repository's pages under `root`, read in the worker: the pinned tag's, or the files of another handed in. */
export async function remotePages(root: string, files?: readonly { readonly path: string; readonly text: string }[]) {
  const m = await ask({ type: 'remote', root, ...(files ? { files } : {}) });
  return m.type === 'remote' ? { pages: m.pages, problems: m.problems } : fail(m);
}

/** What cells says of a page's text, with the person's fragments resolved: its diagnostics, placed on the page's lines. */
export async function checkOf(text: string): Promise<readonly CellsDiagnostic[]> {
  const m = await ask({ type: 'check', text });
  return m.type === 'check' ? m.diagnostics : fail(m);
}

export type { CellsDiagnostic, EntryView, RemotePage };
