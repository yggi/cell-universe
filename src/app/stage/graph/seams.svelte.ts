// Where the stage's graph meets the setup's (decision 189, setups and stages step 4): a device's node links to its
// place in the setup, an output's node and a device stage's to their jacks (its audio tier); the wire into a device is
// lit while the app sees MIDI pass to it, as a setup's wire is (LIT_MS, only what is seen passing, never inferred).
import { LIT_MS, type GraphNode } from '../../../core';
import { passedOf } from '../../setups/flow.svelte';
import { pageNamed } from '../../remotes.svelte';
import { hrefOf, tierHref } from '../../route.svelte';
import { setups } from '../../setups.svelte';
import { traffic } from '../../traffic.svelte';

/** A node's link into the setup, and its words; none where it has no seam. */
export function seamOf(n: Pick<GraphNode, 'kind' | 'page'>): { readonly href: string; readonly words: string } | undefined {
  const page = n.page ? pageNamed(n.page) : undefined;
  if (n.kind === 'device') return { href: hrefOf('setups', setups.loadedPage()?.name ?? 'now'), words: 'in the setup' };
  if ((n.kind === 'output' || n.kind === 'audio' || n.kind === 'main') && page?.kind === 'device') return { href: tierHref(page, 'edit/audio'), words: 'its jacks' };
  return undefined;
}

/** Of these devices, the ones the app sees MIDI pass to within LIT_MS now (while something watches `traffic`). */
export function busyOf(devices: readonly string[]): ReadonlySet<string> {
  const now = traffic.now;
  return new Set(
    devices.filter((d) => {
      const tx = passedOf(d)?.tx;
      return tx !== undefined && now - tx <= LIT_MS;
    }),
  );
}
