// The app's views as screens (decision 042): what each draws, and whether it reads its address's page itself or is
// drawn before the library opens. A kind's view is its kinds' table (decision 035); a provider adds a view of its own
// beside these (cells' in `cells.ts`).
import Composer from '../Composer.svelte';
import Devices from '../Devices.svelte';
import HomeScreen from '../HomeScreen.svelte';
import Import from '../Import.svelte';
import KindView from '../KindView.svelte';
import MidiLogView from '../MidiLogView.svelte';
import Record from '../Record.svelte';
import Setups from '../Setups.svelte';
import { kindsOf } from '../kinds';
import { VIEWS } from '../route.svelte';
import TagsView from '../TagsView.svelte';
import type { Provider, Screen } from './types';

export const screens: Provider = {
  id: 'screens',
  screens: [
    { view: 'overview', component: HomeScreen, full: true },
    { view: 'import', component: Import, early: true, owns: true },
    { view: 'record', component: Record, early: true, owns: true },
    { view: 'midi', component: MidiLogView, early: true, owns: true },
    { view: 'tags', component: TagsView, owns: true },
    { view: 'compose', component: Composer, owns: true },
    { view: 'devices', component: Devices },
    { view: 'setups', component: Setups },
    ...VIEWS.flatMap((v): Screen[] => (kindsOf(v.id).length ? [{ view: v.id, component: KindView, props: { kinds: kindsOf(v.id), view: v.id } }] : [])),
  ],
};
