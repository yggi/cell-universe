// What a page shows in the centre by what it is (decision 037): a recording's editor, a score, a trace, a crate's members,
// a bundle's slots, a snapshot, a kept PDF read; a device's state, what is on it unless its driver shows it, what is for it, its remote control while it is
// online, its named controls. A driver adds its own (`src/app/drivers/`).
import { driverFor, isItem, isMultitrack, isSnapshot, isWav, type ItemPage, type SetupPage } from '../../core';
import { pageHref } from '../route.svelte';
import { now, session } from '../session.svelte';
import { setups } from '../setups.svelte';
import Documents from '../blocks/Documents.svelte';
import ForIt from '../blocks/ForIt.svelte';
import Placements from '../blocks/Placements.svelte';
import RecordingBlock from '../blocks/RecordingBlock.svelte';
import SetupBlock from '../blocks/SetupBlock.svelte';
import SnapshotBlock from '../blocks/SnapshotBlock.svelte';
import TemplatePage from '../blocks/TemplatePage.svelte';
import BundleView from '../BundleView.svelte';
import CrateView from '../CrateView.svelte';
import PdfView from '../PdfView.svelte';
import MixerView from '../MixerView.svelte';
import { devices } from '../devices.svelte';
import RemoteControl from '../drivers/RemoteControl.svelte';
import LightScreen from '../drivers/microcell/LightScreen.svelte';
import { opened } from '../opened.svelte';
import PieceScore from '../PieceScore.svelte';
import { isPiece } from '../pieces.svelte';
import ScoreView from '../ScoreView.svelte';
import TraceView from '../TraceView.svelte';
import { block, glance, type GlanceCell, type Provider } from './types';

const page = (s: { page: unknown }) => ({ page: s.page });

/** A time as the person reads it: today's by its hour, another day's by its date. */
const when = (iso: string): string => (iso.slice(0, 10) === now().slice(0, 10) ? iso.slice(11, 16) : iso.slice(0, 10));

export const bodies: Provider = {
  id: 'bodies',
  // what any device says at a glance (decision 158): what it holds, slot by slot, and the setups it is in
  glances: [
    glance({
      id: 'slots',
      on: 'page',
      order: 20,
      when: (s) => s.page.kind === 'device' && !!devices.holdingOf(s.page)?.placements.length,
      cells: (s) => {
        const held = s.page.kind === 'device' ? devices.holdingOf(s.page) : null;
        return held ? [{ label: 'On it', value: `${held.placements.length} slots`, says: `as ${held.saved ? 'read' : 'held'} ${when(held.at)}` }] : [];
      },
    }),
    glance({
      id: 'setups',
      on: 'page',
      order: 80,
      when: (s) => s.page.kind === 'device',
      cells: (s): GlanceCell[] => {
        const mine = session.pages.filter((p): p is SetupPage => p.kind === 'setup' && (p as SetupPage).devices.includes(s.page.name));
        const first = mine[0];
        if (!first) return [{ label: 'Used in', value: 'no setup', says: 'not in a saved setup' }];
        return [
          {
            label: 'Used in',
            value: first.title,
            href: pageHref(first),
            says: mine.length > 1 ? `and ${mine.length - 1} more` : setups.cablesSay(first.routes.filter((r) => r.from === s.page.name || r.to === s.page.name)),
          },
        ];
      },
    }),
  ],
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
    // a piece of cells with no MIDI beside it (#520): performed as a score is, its notes as cells writes them
    block({ id: 'piece', on: 'page', order: 10, when: (s) => isPiece(s.page), component: PieceScore, props: page }),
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
    // a kept template of a device's configurable controls: what each sends
    block({ id: 'midi-template', on: 'page', order: 10, when: (s) => isItem(s.page) && s.page.format === 'midi-template', component: TemplatePage, props: page }),
    block({
      id: 'pdf',
      on: 'page',
      order: 10,
      when: (s) => s.page.kind === 'data' && 'attachment' in s.page && /\.pdf$/i.test(String(s.page.attachment ?? '')),
      component: PdfView,
      props: page,
    }),
    block({ id: 'snapshot', on: 'page', order: 10, when: (s) => isSnapshot(s.page), component: SnapshotBlock, props: page }),
    block({
      id: 'slots',
      side: 'on',
      on: 'page',
      order: 20,
      when: (s) => s.page.kind === 'device' && !!devices.holdingOf(s.page)?.placements.length,
      component: Placements,
      props: (s) => {
        const held = s.page.kind === 'device' ? devices.holdingOf(s.page) : null;
        return {
          placements: held?.placements ?? [],
          title: `On it${held ? `, as ${held.saved ? 'read' : 'held'} ${held.at.slice(0, 16).replace('T', ' ')}` : ''}`,
        };
      },
    }),
    block({
      id: 'documents',
      side: 'for',
      on: 'page',
      order: 22,
      when: (s) => s.page.kind === 'device' && !!driverFor(s.page)?.documents?.length,
      component: Documents,
      props: page,
    }),
    block({ id: 'for-it', side: 'for', on: 'page', order: 21, when: (s) => s.page.kind === 'device', component: ForIt, props: page }),
    block({
      id: 'remote',
      side: 'do',
      // the remote tool every driver with a remote control has (decision 146), while the device is there
      tool: 'remote',
      on: 'page',
      order: 30,
      // its face as it stands, beside its Play page (decision 214)
      component: RemoteControl,
      props: (s) => {
        const d = s.page.kind === 'device' ? driverFor(s.page) : undefined;
        // a microcell device's light mirrored on its face's screen (decision 164)
        return { page: s.page, control: d?.remoteControl, ...(d?.light && d.family === 'microcell' ? { Screen: LightScreen } : {}) };
      },
    }),
    block({
      id: 'setup',
      on: 'page',
      order: 10,
      when: (s) => s.page.kind === 'setup',
      component: SetupBlock,
      props: (s) => (s.page.kind === 'setup' ? { setup: s.page, page: s.page, part: 'overview' } : { setup: { devices: [], routes: [] } }),
    }),
  ],
};
