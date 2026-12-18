// The fenced blocks a page's notes draw (decision 089), and the layouts a page names: a query's table (decision 035),
// a setup as a control room draws its plant, the annunciator's lamps, the journal of what happened last and a row of
// gauges; the control room places them as a plant's is, the setup large, the annunciator and the journal beside it, the
// gauges along the foot; the home's own layout puts the setup beside one status grid (decision 174).
import GaugesFence from '../fences/GaugesFence.svelte';
import JournalFence from '../fences/JournalFence.svelte';
import LampsFence from '../fences/LampsFence.svelte';
import QueryFence from '../fences/QueryFence.svelte';
import SetupFence from '../fences/SetupFence.svelte';
import StatusFence from '../fences/StatusFence.svelte';
import type { Provider } from './types';

export const fences: Provider = {
  id: 'fences',
  fences: [
    { name: 'query', component: QueryFence },
    { name: 'setup', component: SetupFence },
    { name: 'lamps', component: LampsFence },
    { name: 'journal', component: JournalFence },
    { name: 'gauges', component: GaugesFence },
    { name: 'status', component: StatusFence },
  ],
  layouts: [
    // the home (decision 174): its two domains side by side, the setup (what is plugged in, how it stands) large and the
    // status grid beside it; the journal is the context's History
    {
      name: 'home',
      areas: ['setup status'],
      columns: 'minmax(0, 1fr) clamp(16rem, 38%, 22rem)',
      rows: 'minmax(0, 1fr)',
      stack: ['status', 'setup'],
      aliases: { mimic: 'setup', annunciator: 'status' },
    },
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
