// The page's way to a recording's features (decision 033): one worker, made when first asked, a request at a time.
import type { Features } from '../core';
import type { FromFeatures, ToFeatures } from './features.worker';
import { workerRpc } from './rpc';

const ask = workerRpc<ToFeatures, FromFeatures>(() => new Worker(new URL('./features.worker.ts', import.meta.url), { type: 'module' }), 'The features worker');

/** A WAV file's features, measured in a worker; its bytes are handed over, so the caller's copy is emptied. */
export async function measure(wav: Uint8Array): Promise<Features | { readonly problem: string }> {
  try {
    const r = await ask({ wav }, [wav.buffer]);
    return 'features' in r ? r.features : { problem: r.problem };
  } catch (e) {
    return { problem: e instanceof Error ? e.message : String(e) };
  }
}
