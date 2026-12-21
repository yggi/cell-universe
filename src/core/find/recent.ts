// What was picked into which kind of place, newest first (decision 191): kept per browser by the app, as the open rows
// are (decision 190), never in the library. It hints; it never hides.
import { placeKind } from './scope';

export interface Use {
  /** The candidate's key (`voice:cells/bass`). */
  readonly key: string;
  /** The kind of place it went to (`voice`, `events`, `audio`, `go`). */
  readonly place: string;
  /** When, in ms. */
  readonly at: number;
}

/** Uses kept at most. */
export const USES_MOST = 200;

/** The uses with one more first, an older use of the same key in the same kind of place dropped. */
export const used = (uses: readonly Use[], key: string, slot: string, at: number): Use[] => {
  const place = placeKind(slot);
  return [{ key, place, at }, ...uses.filter((u) => !(u.key === key && u.place === place))].slice(0, USES_MOST);
};

/** Uses read back from what a browser kept, whatever it holds. */
export const usesOf = (kept: unknown): Use[] =>
  Array.isArray(kept)
    ? kept.filter((u): u is Use => !!u && typeof u === 'object' && typeof u.key === 'string' && typeof u.place === 'string' && typeof u.at === 'number').slice(0, USES_MOST)
    : [];
