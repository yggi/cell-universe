// What the microcell drivers bring to the app beyond their remote control (decision 157): an engine's program edited
// live, read, kept as a preset page and loaded back (cell-universe#301), the driver's program-editor tool (decision 146).
import type { DevicePage } from '../../../core';
import { block, type Provider } from '../../contrib/types';
import ProgramEditor from './ProgramEditor.svelte';
import { manifestOf } from './program.svelte';

const isMicrocell = (p: { kind: string; driver?: string }): p is DevicePage => p.kind === 'device' && !!p.driver && !!manifestOf({ driver: p.driver });

export const microcell: Provider = {
  id: 'microcell',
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
  ],
};
