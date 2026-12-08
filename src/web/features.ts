// The page's way to a recording's features (decision 033): up to `MEASURERS` workers, each made when first needed, a
// request going to the one with the fewest waiting, so an atlas of a library measures several files at once.
import type { Features } from '../core';
import type { FromFeatures, ToFeatures } from './features.worker';
import { workerRpc } from './rpc';

/** How many files are measured at once: a core kept for the page, at most four. */
export const MEASURERS = Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1));
const make = () => workerRpc<ToFeatures, FromFeatures>(() => new Worker(new URL('./features.worker.ts', import.meta.url), { type: 'module' }), 'The features worker');
const pool: { ask: ReturnType<typeof make>; waiting: number }[] = [];
async function ask(message: Omit<ToFeatures, 'id'>, transfer: Transferable[]): Promise<FromFeatures> {
  let w = pool.reduce<(typeof pool)[number] | undefined>((a, b) => (!a || b.waiting < a.waiting ? b : a), undefined);
  if (!w || (w.waiting && pool.length < MEASURERS)) pool.push((w = { ask: make(), waiting: 0 }));
  w.waiting++;
  try {
    return await w.ask(message, transfer);
  } finally {
    w.waiting--;
  }
}

/**
 * A WAV file's features and its shade (decision 103), measured in a worker, or what is wrong with the file; thrown when the worker failed. Its bytes
 * are handed over, so the caller's copy is emptied.
 */
export async function measure(wav: Uint8Array): Promise<{ readonly features: Features; readonly shade: Uint8Array } | { readonly problem: string }> {
  const r = await ask({ wav }, [wav.buffer]);
  return 'features' in r ? { features: r.features, shade: r.shade } : { problem: r.problem };
}
