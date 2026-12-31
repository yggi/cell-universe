// What is pressed on a device where it is drawn (decisions 214 and 221): one for every block of it on a page, so its graph,
// the face under it and its keys say the same. How it is drawn is kept here for the visit where the page says how.
import type { NodeAt } from '../../core';
import type { Drawn } from '../graph/drawn.svelte';

export class Place {
  at = $state.raw<NodeAt | undefined>();
  /** The nodes gone into, outermost first. */
  within = $state.raw<readonly string[]>([]);
  as = $state<Drawn | undefined>();
  /** Whether a graph of its inside stands on the page too. */
  graphed = $state(false);
  /** A face of one place for good: `of: synth1`. */
  readonly fixed: boolean;
  constructor(fixed?: NodeAt) {
    this.at = fixed;
    this.fixed = !!fixed;
  }
}
