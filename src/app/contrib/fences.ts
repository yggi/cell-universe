// The fenced blocks a page's notes draw (decision 089), and the layouts a page names: a query's table (decision 035),
// a setup as a control room draws its plant, the annunciator's lamps, the journal of what happened last and a row of
// gauges; the control room places them as a plant's is, the setup large, the annunciator and the journal beside it, the
// gauges along the foot.
import GaugesFence from '../fences/GaugesFence.svelte';
import JournalFence from '../fences/JournalFence.svelte';
import LampsFence from '../fences/LampsFence.svelte';
import QueryFence from '../fences/QueryFence.svelte';
import SetupFence from '../fences/SetupFence.svelte';
import type { Provider } from './types';

export const fences: Provider = {
  id: 'fences',
  fences: [
    { name: 'query', component: QueryFence },
    { name: 'setup', component: SetupFence },
    { name: 'lamps', component: LampsFence },
    { name: 'journal', component: JournalFence },
    { name: 'gauges', component: GaugesFence },
  ],
  layouts: [
    {
      name: 'control-room',
      areas: ['setup annunciator', 'setup journal', 'gauges gauges'],
      columns: 'minmax(0, 1fr) minmax(15rem, 21rem)',
      rows: 'auto minmax(0, 1fr) auto',
      stack: ['annunciator', 'setup', 'gauges', 'journal'],
      // a home written before decision 138 names the setup's area `mimic`
      aliases: { mimic: 'setup' },
    },
  ],
};
