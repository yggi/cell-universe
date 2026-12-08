// The page's way to a recording's features (decision 033): one worker, made when first asked, a request at a time.
import type { Features } from '../core';
import type { FromFeatures, ToFeatures } from './features.worker';
import { workerRpc } from './rpc';

const ask = workerRpc<ToFeatures, FromFeatures>(() => new Worker(new URL('./features.worker.ts', import.meta.url), { type: 'module' }), 'The features worker');

/**
 * A WAV file's features and its shade (decision 101), measured in a worker, or what is wrong with the file; thrown when the worker failed. Its bytes
 * are handed over, so the caller's copy is emptied.
 */
export async function measure(wav: Uint8Array): Promise<{ readonly features: Features; readonly shade: Uint8Array } | { readonly problem: string }> {
  const r = await ask({ wav }, [wav.buffer]);
  return 'features' in r ? { features: r.features, shade: r.shade } : { problem: r.problem };
}
