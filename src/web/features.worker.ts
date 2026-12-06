// Measures a recording's features off the page (decision 033): a file's bytes in, its features out, so a minute of
// audio measured never stalls a frame.
import { featuresOfWav } from '../core/audio/features';

export interface ToFeatures {
  readonly id: number;
  readonly wav: Uint8Array;
}
export type FromFeatures = { readonly id: number } & ({ readonly features: import('../core/audio/features').Features } | { readonly problem: string });

self.onmessage = (e: MessageEvent<ToFeatures>) => {
  const { id, wav } = e.data;
  try {
    const r = featuresOfWav(wav);
    self.postMessage('problem' in r ? { id, problem: r.problem } : { id, features: r });
  } catch (err) {
    self.postMessage({ id, problem: err instanceof Error ? err.message : String(err) });
  }
};
