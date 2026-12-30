// How a graph is drawn (decision 207), a net or a grid: one choice for every graph, a device's inside and what this
// computer plays alike, kept by this browser.
import { keepText, keptText } from '../kept';

const KEPT = 'device.flow';
export type Drawn = 'net' | 'grid';
let as = $state<Drawn>(keptText(KEPT) === 'grid' ? 'grid' : 'net');

export const drawn = {
  get as(): Drawn {
    return as;
  },
  set as(v: Drawn) {
    as = v;
    keepText(KEPT, v);
  },
};
