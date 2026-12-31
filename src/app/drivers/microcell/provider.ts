// What the microcell drivers bring to the app beyond their remote control (decision 157): an engine's program edited
// live, read, kept as a preset page and loaded back (cell-universe#301), the driver's program-editor tool (decision 146);
// and instruments of cells sent to a device that keeps them, from their page and from the device's (decision 192);
// a device's bare pins on one page, as they stand (decision 195); the files on a device's card backed up and put back (decision 218).
import { isItem, isPerformancePage, pinsOf, type DevicePage } from '../../../core';
import { action, block, type Provider } from '../../contrib/types';
import { isCellsInstrument } from '../../instrument.svelte';
import ForIt from './ForIt.svelte';
import Card from './Card.svelte';
import { givesOf } from './card.svelte';
import Pins from './Pins.svelte';
import ProgramEditor from './ProgramEditor.svelte';
import { manifestOf } from './program.svelte';
import Slots from './Slots.svelte';
import { playDevices, sendPlayToDevice } from './plays';
import { sendToDevice, takers, takesOf } from './slots.svelte';
import StageFace from './StageFace.svelte';
import { channelCells } from './channels-cells.svelte';
import StageGlance from './StageGlance.svelte';
import { knownOfChannels, watchChannels } from './stage-nodes';

const isMicrocell = (p: { kind: string; driver?: string }): p is DevicePage => p.kind === 'device' && !!p.driver && !!manifestOf({ driver: p.driver });

export const microcell: Provider = {
  id: 'microcell',
  stageNodes: {
    when: (page) => isMicrocell(page) && !!manifestOf(page)?.stage && !!takesOf(page),
    watch: watchChannels,
    knows: knownOfChannels,
    running: (page) => channelCells.runs(page),
    glance: StageGlance,
    face: StageFace,
  },
  blocks: [
    block({
      id: 'microcell-program',
      side: 'do',
      tool: 'program-editor',
      on: 'page',
      when: (s) => isMicrocell(s.page),
      order: 40,
      component: ProgramEditor,
      props: (s) => ({ page: s.page as DevicePage }),
    }),
    block({
      id: 'microcell-slots',
      side: 'on',
      on: 'page',
      when: (s) => isMicrocell(s.page) && !!takesOf(s.page),
      order: 1,
      component: Slots,
      props: (s) => ({ page: s.page as DevicePage }),
    }),
    block({
      id: 'microcell-for',
      replaces: 'for-it',
      side: 'for',
      on: 'page',
      when: (s) => isMicrocell(s.page) && !!takesOf(s.page),
      order: 1,
      component: ForIt,
      props: (s) => ({ page: s.page as DevicePage }),
    }),
    block({
      id: 'microcell-card',
      side: 'do',
      tool: 'card-files',
      on: 'page',
      when: (s) => isMicrocell(s.page) && !!givesOf(s.page),
      order: 45,
      component: Card,
      props: (s) => ({ page: s.page as DevicePage }),
    }),
    block({
      id: 'microcell-pins',
      side: 'do',
      tool: 'pins',
      on: 'page',
      when: (s) => isMicrocell(s.page) && pinsOf(manifestOf(s.page)!).length > 0,
      order: 36,
      component: Pins,
      props: (s) => ({ page: s.page as DevicePage }),
    }),
  ],
  actions: [
    action({
      id: 'cells-send',
      on: 'page',
      remote: true,
      label: 'Send to a device',
      icon: 'export',
      hint: 'kept in a slot of the device plugged in, played without this app; what the slot held is kept first',
      when: (s) => isItem(s.page) && isCellsInstrument(s.page) && takers().length > 0,
      run: (s) => isItem(s.page) && sendToDevice(s.page),
    }),
    action({
      id: 'play-send',
      on: 'page',
      remote: true,
      label: 'Send to a device',
      icon: 'export',
      hint: 'the play as saved, its instruments of cells with it: kept on the device plugged in, played there without this app',
      when: (s) => isPerformancePage(s.page) && playDevices().length > 0,
      run: (s) => sendPlayToDevice(s.page),
    }),
  ],
};
