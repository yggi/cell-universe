// How a graph is drawn (decision 207), a net, a grid or a rack, kept by this browser: one choice for every play, and one
// a device for its inside (decision 214), a net while it has few features and few rows and a
// grid past that (decision 219), until one is chosen.
import { keepText, keptText } from '../kept';

const KEPT = 'device.flow';
export type Drawn = 'net' | 'grid' | 'rack';
const asDrawn = (v: string | null | undefined) => (['net', 'grid', 'rack'] as const).find((x) => x === v);
let as = $state<Drawn>(asDrawn(keptText(KEPT)) ?? 'net');
/** The most features a device's inside is first drawn as a net with: past it the net's words are too small on a page. */
export const NET_FEATURES = 6;
/** And the most rows its features have between them. */
export const NET_ROWS = 30;
let own = $state<Record<string, Drawn>>({});

export const drawn = {
  get as(): Drawn {
    return as;
  },
  set as(v: Drawn) {
    as = v;
    keepText(KEPT, v);
  },
  /** How a device's inside is drawn, by its page's name, how many features it has and how many rows they have. */
  of(page: string, features: number, rows = 0): Drawn {
    return own[page] ?? asDrawn(keptText(`${KEPT}.${page}`)) ?? (features > NET_FEATURES || rows > NET_ROWS ? 'grid' : 'net');
  },
  keep(page: string, v: Drawn): void {
    own = { ...own, [page]: v };
    keepText(`${KEPT}.${page}`, v);
  },
};
