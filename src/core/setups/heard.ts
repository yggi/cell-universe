/**
 * What becomes of open changes once they are saved somewhere (decision 211): heard as now, hidden by a layer above that
 * sets the same value, or silent, saved where nothing that is on reads it. Pure.
 */
import type { SetupChange } from '../format/library';
import { SETUP_KEYS, type FoldedSetup } from './layers';

export interface HeardThen {
  /** Those a layer sets too and wins, each with that layer's page. */
  readonly hidden: readonly { readonly change: SetupChange; readonly by: string }[];
  /** Whether what is saved there isn't on: none of it is heard till it is. */
  readonly silent: boolean;
}

/**
 * Changes, each at its place, saved on their own pages (`at` none) or on the page `at`, a setup or a layer, heard with
 * the setup loaded now, `on`, where there is one.
 */
export function heardOnce(changes: readonly SetupChange[], at: string | undefined, on: Pick<FoldedSetup, 'from' | 'layers'> | undefined): HeardThen {
  const place = at === undefined ? -1 : (on?.layers.indexOf(at) ?? -1);
  if (at !== undefined && place < 0) return { hidden: [], silent: true };
  const hidden = changes.flatMap((change) => {
    const by = on?.from.changes?.get(SETUP_KEYS.changes(change));
    return by !== undefined && on!.layers.indexOf(by) > place ? [{ change, by }] : [];
  });
  return { hidden, silent: false };
}
