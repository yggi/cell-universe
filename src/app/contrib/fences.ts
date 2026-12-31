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
import AboutBlock from '../fences/device/AboutBlock.svelte';
import ControlsBlock from '../fences/device/ControlsBlock.svelte';
import FaceBlock from '../fences/device/FaceBlock.svelte';
import GraphBlock from '../fences/device/GraphBlock.svelte';
import KeysBlock from '../fences/device/KeysBlock.svelte';
import KnobsBlock from '../fences/device/KnobsBlock.svelte';
import LibraryBlock from '../fences/device/LibraryBlock.svelte';
import NamesBlock from '../fences/device/NamesBlock.svelte';
import PartBlock from '../fences/device/PartBlock.svelte';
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
    // a device's (decision 221): what its Play, Edit and Manage pages are made of, and any other page may hold
    { name: 'graph', device: GraphBlock },
    { name: 'face', device: FaceBlock },
    { name: 'keys', device: KeysBlock },
    { name: 'knobs', device: KnobsBlock },
    { name: 'names', device: NamesBlock },
    { name: 'library', device: LibraryBlock },
    { name: 'controls', device: ControlsBlock },
    { name: 'about', device: AboutBlock },
    { name: 'block', device: PartBlock },
  ],
  flows: [
    { name: 'columns', least: '22rem', label: 'Beside each other' },
    { name: 'cards', least: '24rem', cards: true, label: 'Cards' },
  ],
  layouts: [
    // the home (decision 174): its two domains side by side, the setup (what is plugged in, how it stands) large and the
    // status grid beside it; the journal is the context's History
    {
      name: 'home',
      areas: ['setup status'],
      columns: 'minmax(0, 1fr) clamp(16rem, 46%, 36rem)',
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
