// What a page shows in the centre by what it is (decision 037): a recording's editor, a score, a trace, a crate's members,
// a bundle's slots, a snapshot, a kept PDF read; a device's state, what is on it unless its driver shows it, what is for it, its remote control while it is
// online, its named controls. A driver adds its own (`src/app/drivers/`).
import { driverOf, isItem, isMultitrack, isSnapshot, isWav, speaksMidi, type ItemPage } from '../../core';
import Documents from '../blocks/Documents.svelte';
import ForIt from '../blocks/ForIt.svelte';
import Firmware from '../blocks/Firmware.svelte';
import History from '../blocks/History.svelte';
import Placements from '../blocks/Placements.svelte';
import RecordingBlock from '../blocks/RecordingBlock.svelte';
import SetupBlock from '../blocks/SetupBlock.svelte';
import SnapshotBlock from '../blocks/SnapshotBlock.svelte';
import BundleView from '../BundleView.svelte';
import CrateView from '../CrateView.svelte';
import PdfView from '../PdfView.svelte';
import MixerView from '../MixerView.svelte';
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
    block({ id: 'mixer', on: 'page', order: 9, when: (s) => s.page.kind === 'bundle' && !isSnapshot(s.page) && isMultitrack(s.page), component: MixerView, props: page }),
    block({ id: 'bundle', on: 'page', order: 10, when: (s) => s.page.kind === 'bundle' && !isSnapshot(s.page), component: BundleView, props: page }),
    block({
      id: 'pdf',
      on: 'page',
      order: 10,
      when: (s) => s.page.kind === 'data' && 'attachment' in s.page && /\.pdf$/i.test(String(s.page.attachment ?? '')),
      component: PdfView,
      props: page,
    }),
    block({ id: 'snapshot', on: 'page', order: 10, when: (s) => isSnapshot(s.page), component: SnapshotBlock, props: page }),
    block({ id: 'device', on: 'page', order: 0, compact: true, when: (s) => s.page.kind === 'device', component: DevicePanel, props: (s, compact) => ({ page: s.page, compact }) }),
    block({
      id: 'slots',
      side: 'on',
      on: 'page',
      order: 20,
      compact: true,
      when: (s) => s.page.kind === 'device' && !!devices.holdingOf(s.page)?.placements.length,
      component: Placements,
      props: (s, compact) => {
        const held = s.page.kind === 'device' ? devices.holdingOf(s.page) : null;
        return {
          placements: held?.placements ?? [],
          compact,
          title: compact ? undefined : `On it${held ? `, as ${held.saved ? 'read' : 'held'} ${held.at.slice(0, 16).replace('T', ' ')}` : ''}`,
        };
      },
    }),
    block({ id: 'history', side: 'on', on: 'page', order: 26, when: (s) => s.page.kind === 'device', component: History, props: page }),
    block({
      id: 'documents',
      side: 'for',
      on: 'page',
      order: 22,
      when: (s) => s.page.kind === 'device' && !!driverOf(s.page.driver)?.documents?.length,
      component: Documents,
      props: page,
    }),
    block({
      id: 'firmware',
      side: 'do',
      do: { group: 'manage', label: 'Firmware', icon: 'sync', brief: (s) => (s.page.kind === 'device' ? (s.page.firmware ?? driverOf(s.page.driver)?.firmware?.id) : undefined) },
      on: 'page',
      order: 70,
      when: (s) => s.page.kind === 'device' && !!driverOf(s.page.driver)?.firmware,
      component: Firmware,
      props: page,
    }),
    block({ id: 'for-it', side: 'for', on: 'page', order: 21, when: (s) => s.page.kind === 'device', component: ForIt, props: page }),
    block({
      id: 'remote',
      side: 'do',
      do: { group: 'control', label: 'Remote control', icon: 'play', roles: ['synthesizer', 'sampler', 'effect', 'control'] },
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
    block({
      id: 'controls',
      side: 'do',
      do: { group: 'edit', label: 'Controls', icon: 'settings', roles: ['control'] },
      on: 'page',
      order: 80,
      when: (s) => s.page.kind === 'device' && speaksMidi(driverOf(s.page.driver)),
      component: DeviceControls,
      props: page,
    }),
  ],
};
