// The live player's worker (#156, cells' decision 124): cells' host shell (`serve` from `@yggi/cells/web/worker`), its
// `from` lines resolved through the instruments and fragments this app hands it, kept current in messages of its own
// beside the shell's (which `serve` passes by), and the library's recordings its `s=sound(…)` voices play.
import { readWav } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { serve, type ServeOptions } from '@yggi/cells/web/worker';
import { withPages, type LearnedLayer } from '../../core/cells/cells';
import type { ToLiveWorker } from './live-messages';

let layer: LearnedLayer | undefined;
let resolve = resolverOf(withPages(undefined, []));
const sounds = new Map<string, { readonly rate: number; readonly channels: readonly Float32Array[] }>();

self.addEventListener('message', (e: MessageEvent) => {
  const m = e.data as ToLiveWorker | { readonly type?: unknown };
  if (m.type === 'universe:pages') {
    const pages = (m as Extract<ToLiveWorker, { type: 'universe:pages' }>).pages;
    layer = withPages(undefined, pages);
    resolve = resolverOf(layer);
  } else if (m.type === 'universe:sounds') {
    for (const [ref, bytes] of Object.entries((m as Extract<ToLiveWorker, { type: 'universe:sounds' }>).sounds))
      try {
        sounds.set(ref, readWav(bytes));
      } catch {
        // (a recording cells can't read stays silent, and the render says so)
      }
  }
});

// (`sounds` is read by a shell that takes it, yggi/cells#1097; one that doesn't passes it by, its voices silent)
const options: ServeOptions = Object.assign({ resolve: (id: string, hash?: string) => resolve(id, hash) }, { sounds });
serve(self, options);
