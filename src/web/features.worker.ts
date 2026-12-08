// Measures a recording's features off the page (decision 033): a file's bytes in, its features out, so a minute of
// audio measured never stalls a frame; with it the shade its waveform is tinted by (decision 101).
import { decodeWav, monoOf } from '../core/wav';
import { featuresOf, FEATURES_SPAN } from '../core/audio/features';
import { shadeOf } from '../core/audio/hue';

export interface ToFeatures {
  readonly id: number;
  readonly wav: Uint8Array;
}
export type FromFeatures = { readonly id: number } & ({ readonly features: import('../core/audio/features').Features; readonly shade: Uint8Array } | { readonly problem: string });

self.onmessage = (e: MessageEvent<ToFeatures>) => {
  const { id, wav } = e.data;
  try {
    const d = decodeWav(wav);
    if ('problem' in d) return self.postMessage({ id, problem: d.problem });
    if (!d.channels.length) return self.postMessage({ id, problem: 'no channels' });
    // the features over its first minute, its shade (decision 101) over the whole of it
    const mono = monoOf(d.channels, 0, d.channels[0]!.length);
    const features = featuresOf(mono.subarray(0, Math.min(mono.length, FEATURES_SPAN * d.rate)), d.rate);
    self.postMessage({ id, features, shade: shadeOf(mono, d.rate) });
  } catch (err) {
    self.postMessage({ id, problem: err instanceof Error ? err.message : String(err) });
  }
};
