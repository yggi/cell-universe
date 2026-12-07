// What a page shows in the centre by what it is (decision 037): a recording's editor, a score, a trace, a crate's members,
// a bundle's slots, a snapshot; a device's state, its slots unless its driver shows them, its remote control while it is
// online, its named controls. A driver adds its own (`src/app/drivers/`).
import { driverOf, isItem, isSnapshot, isWav, speaksMidi, type ItemPage } from '../../core';
import Placements from '../blocks/Placements.svelte';
import RecordingBlock from '../blocks/RecordingBlock.svelte';
import SetupBlock from '../blocks/SetupBlock.svelte';
import SnapshotBlock from '../blocks/SnapshotBlock.svelte';
import BundleView from '../BundleView.svelte';
import CrateView from '../CrateView.svelte';
import DeviceControls from '../DeviceControls.svelte';
import DevicePanel from '../DevicePanel.svelte';
import { devices } from '../devices.svelte';
import RemoteControl from '../drivers/RemoteControl.svelte';
import { opened } from '../opened.svelte';
import ScoreView from '../ScoreView.svelte';
import TraceView from '../TraceView.svelte';
import { block, type Provider } from './types';

const page = (s: { page: unknown }) => ({ page: s.page });

export const bodies: Provider = {
  id: 'bodies',
  blocks: [
    block({ id: 'recording', on: 'page', order: 10, when: (s) => isItem(s.page) && s.page.kind === 'recording' && isWav(s.page), component: RecordingBlock, props: page }),
    block({
      id: 'score',
      on: 'page',
      order: 10,
      when: (s) => isItem(s.page) && s.page.format === 'midi' && !!opened.file,
      component: ScoreView,
      props: (s) => ({ bytes: opened.file, title: s.page.title, page: s.page as ItemPage }),
    }),
    block({
      id: 'trace',
      on: 'page',
      order: 10,
      when: (s) => isItem(s.page) && s.page.format === 'midi-trace' && !!opened.file,
      component: TraceView,
      props: () => ({ bytes: opened.file }),
    }),
    block({
      id: 'cells',
      on: 'page',
      order: 10,
      when: (s) => isItem(s.page) && !!s.page.cells,
      text: (s) => `A cells ${isItem(s.page) ? s.page.cells?.role : ''}: kept here, written and played in Cell studio (decision 003).`,
    }),
    block({ id: 'crate', on: 'page', order: 10, when: (s) => s.page.kind === 'crate', component: CrateView, props: page }),
    block({ id: 'bundle', on: 'page', order: 10, when: (s) => s.page.kind === 'bundle' && !isSnapshot(s.page), component: BundleView, props: page }),
    block({ id: 'snapshot', on: 'page', order: 10, when: (s) => isSnapshot(s.page), component: SnapshotBlock, props: page }),
    block({ id: 'device', on: 'page', order: 0, compact: true, when: (s) => s.page.kind === 'device', component: DevicePanel, props: (s, compact) => ({ page: s.page, compact }) }),
    block({
      id: 'slots',
      on: 'page',
      order: 20,
      compact: true,
      when: (s) => s.page.kind === 'device' && !!devices.holdingOf(s.page)?.placements.length,
      component: Placements,
      props: (s, compact) => ({ placements: (s.page.kind === 'device' && devices.holdingOf(s.page)?.placements) || [], compact }),
    }),
    block({
      id: 'remote',
      on: 'page',
      order: 30,
      when: (s) => s.page.kind === 'device' && !!devices.foundFor(s.page) && !!driverOf(s.page.driver)?.remoteControl,
      component: RemoteControl,
      props: (s) => ({ page: s.page, control: s.page.kind === 'device' ? driverOf(s.page.driver)?.remoteControl : undefined }),
    }),
    block({
      id: 'setup',
      on: 'page',
      order: 10,
      when: (s) => s.page.kind === 'setup',
      component: SetupBlock,
      props: (s) => (s.page.kind === 'setup' ? { setup: s.page, page: s.page } : { setup: { devices: [], routes: [] } }),
    }),
    block({ id: 'controls', on: 'page', order: 80, when: (s) => s.page.kind === 'device' && speaksMidi(driverOf(s.page.driver)), component: DeviceControls, props: page }),
  ],
};
