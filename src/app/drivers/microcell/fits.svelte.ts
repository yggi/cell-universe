// How each instrument of cells in the library fits a device that takes them (decision 219): encoded as it would be sent,
// one at a time in the worker, once for each page as it stands, and held against what the device says it takes.
import { pieceProblem, type ItemPage, type ManifestCells } from '../../../core';
import { encodeOf } from '../../../web/cells/client';
import { cells } from '../../cells.svelte';

type Piece = Awaited<ReturnType<typeof encodeOf>>;
export type Fit = { readonly size: number } | { readonly problem: string };

class Fits {
  // (by the page itself: one changed is another object, weighed again)
  #all = new WeakMap<ItemPage, Piece | { readonly problem: string }>();
  #asked = new WeakSet<ItemPage>();
  #n = $state(0);
  #turn: Promise<unknown> = Promise.resolve();

  /** How it fits, once weighed. */
  of(item: ItemPage, takes: ManifestCells): Fit | undefined {
    void this.#n;
    const got = this.#all.get(item);
    if (!got) return undefined;
    if (!('code' in got)) return got;
    const problem = pieceProblem(got, takes);
    return problem ? { problem } : { size: got.code.length };
  }

  /** These weighed, in turn, those not weighed yet. */
  weigh(items: readonly ItemPage[]): void {
    for (const item of items) {
      if (this.#asked.has(item)) continue;
      this.#asked.add(item);
      this.#turn = this.#turn.then(async () => {
        try {
          await cells.refresh();
          this.#all.set(item, await encodeOf(item.name, await cells.textOf(item), item.title));
        } catch (e) {
          this.#all.set(item, { problem: e instanceof Error ? e.message : String(e) });
        }
        this.#n++;
      });
    }
  }
}

export const fits = new Fits();
