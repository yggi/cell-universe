// How a setup's Overview is shown (decision 156): its Flow (the graph) or its Table (a device a row), as a folder is an
// Atlas or a Table; kept per setup across visits.
import { keepText, keptText } from '../kept';

export type OverviewAs = 'flow' | 'table';

const key = (setup: string) => `setup-overview:${setup}`;
let shown = $state<Record<string, OverviewAs>>({});

export const overview = {
  /** How a setup's Overview is shown: Flow unless Table was chosen. */
  as(setup: string): OverviewAs {
    return shown[setup] ?? (keptText(key(setup)) === 'table' ? 'table' : 'flow');
  },
  set(setup: string, as: OverviewAs): void {
    shown = { ...shown, [setup]: as };
    keepText(key(setup), as === 'flow' ? undefined : as);
  },
};
