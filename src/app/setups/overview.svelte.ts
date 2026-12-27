// How a setup's Overview is shown (decision 156): its Net (the graph) or its Grid (a device a row), named as a
// device's stage is (decision 207); kept per setup across visits.
import { keepText, keptText } from '../kept';

export type OverviewAs = 'net' | 'grid';

const key = (setup: string) => `setup-overview:${setup}`;
let shown = $state<Record<string, OverviewAs>>({});

export const overview = {
  /** How a setup's Overview is shown: the Net unless the Grid was chosen. */
  as(setup: string): OverviewAs {
    return shown[setup] ?? (['grid', 'table'].includes(keptText(key(setup)) ?? '') ? 'grid' : 'net');
  },
  set(setup: string, as: OverviewAs): void {
    shown = { ...shown, [setup]: as };
    keepText(key(setup), as === 'net' ? undefined : as);
  },
};
