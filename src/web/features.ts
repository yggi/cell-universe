// The page's way to a recording's features (decision 033): one worker, made when first asked, a request at a time.
import type { Features } from '../core';
import type { FromFeatures, ToFeatures } from './features.worker';

let worker: Worker | undefined;
let next = 0;
const waiting = new Map<number, (r: FromFeatures) => void>();

/** A WAV file's features, measured in a worker; its bytes are handed over, so the caller's copy is emptied. */
export function measure(wav: Uint8Array): Promise<Features | { readonly problem: string }> {
  if (!worker) {
    worker = new Worker(new URL('./features.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<FromFeatures>) => {
      waiting.get(e.data.id)?.(e.data);
      waiting.delete(e.data.id);
    };
  }
  const id = next++;
  return new Promise((resolve) => {
    waiting.set(id, (r) => resolve('features' in r ? r.features : { problem: r.problem }));
    const m: ToFeatures = { id, wav };
    worker!.postMessage(m, [wav.buffer]);
  });
}
