// The app's surfaces and what each does by name (decisions 082, 092 and 093): the sample editor's, the sample recorder's
// and the background recorder's commands, run through cell-ui's ui layer (its `commands`), a MIDI binding
// reaching the one open through `surfaces`.
import { listen as listenOn, type Command } from '@yggi/cell-ui/ui';

export { commandOfKey, keysOf, type Command } from '@yggi/cell-ui/ui';

/** The slice a pad's note plays: from `base` up (36, C1: General MIDI's kick, a pad controller's first pad). */
export const sliceOfNote = (note: number, base = 36): number | undefined => (note >= base ? note - base : undefined);

export type Surface = 'editor' | 'recorder' | 'background';
/** The surfaces open now: a MIDI binding runs their commands through here; nothing while one is closed. */
export const surfaces: Record<Surface, { run?: ((id: string, value?: number) => void) | undefined }> = { editor: {}, recorder: {}, background: {} };

/** A surface's keys on the window while it is open, and its `run` the one a MIDI binding reaches. */
export const listen = <Id extends string>(surface: Surface, commands: readonly Command<Id>[], run: (id: Id, value?: number) => void) => listenOn(surfaces[surface], commands, run);

/** A command sent to an open surface; false when it is not open. */
export function runCommand(surface: Surface, id: string, value?: number): boolean {
  const run = surfaces[surface].run;
  if (!run) return false;
  run(id, value);
  return true;
}

// --- the sample editor (decision 082) ---

export type EditorCommandId =
  'play' | 'original' | 'stop' | 'chop' | 'toggle' | 'slice' | 'slice-next' | 'slice-prev' | 'fit' | 'zoom' | 'normalise' | 'reverse' | 'new' | 'gain' | 'start' | 'end';

export const EDITOR_COMMANDS: readonly Command<EditorCommandId>[] = [
  { id: 'play', label: 'Play the edit, or stop', keys: 'Space', bind: ['space'] },
  { id: 'original', label: 'Play the original', keys: 'O', bind: ['o'] },
  { id: 'stop', label: 'Stop' },
  { id: 'slice', label: 'Play slice 1 to 9', keys: '1–9', bind: ['digit'] },
  { id: 'slice-prev', label: 'The slice before, played', keys: '[', bind: ['['] },
  { id: 'slice-next', label: 'The slice after, played', keys: ']', bind: [']'] },
  { id: 'chop', label: 'A mark at the playhead, or mid-view', keys: 'C', bind: ['c'] },
  { id: 'toggle', label: 'The section at the playhead, else the slice chosen, turned on or off', keys: 'X', bind: ['x'] },
  { id: 'fit', label: 'The whole recording', keys: 'F', bind: ['f'] },
  { id: 'zoom', label: 'Zoom to the selection or slice', keys: 'Z', bind: ['z'] },
  { id: 'normalise', label: 'Normalise', keys: 'N', bind: ['n'] },
  { id: 'reverse', label: 'Reverse', keys: 'R', bind: ['r'] },
  { id: 'new', label: 'New', keys: 'Ctrl Enter', bind: ['ctrl+enter'] },
  { id: 'gain', label: 'Gain', range: true },
  { id: 'start', label: 'Start', range: true },
  { id: 'end', label: 'End', range: true },
];

// --- the sample recorder (decision 090) ---

export type RecorderCommandId = 'hear' | 'stop' | 'arm' | 'record' | 'keep' | 'monitor' | 'slice' | 'slice-prev' | 'slice-next' | 'edit' | 'input' | 'trigger' | 'pause' | 'drop';

export const RECORDER_COMMANDS: readonly Command<RecorderCommandId>[] = [
  { id: 'hear', label: 'Hear the slice chosen, or stop', keys: 'Space / H', bind: ['space', 'h'] },
  { id: 'stop', label: 'Stop' },
  { id: 'slice', label: 'Choose and hear slice 1 to 9', keys: '1–9', bind: ['digit'] },
  { id: 'slice-prev', label: 'The slice before', keys: '[ / ←', bind: ['[', 'arrowleft'] },
  { id: 'slice-next', label: 'The slice after', keys: '] / →', bind: [']', 'arrowright'] },
  { id: 'arm', label: 'Arm: each slice kept with its margin', keys: 'A', bind: ['a'] },
  { id: 'record', label: 'Record directly, or stop', keys: 'R', bind: ['r'] },
  { id: 'keep', label: 'Keep the slice chosen', keys: 'K / Ctrl Enter', bind: ['k', 'ctrl+enter'] },
  { id: 'drop', label: 'Keep or drop the slice chosen', keys: 'D', bind: ['d'] },
  { id: 'pause', label: 'Hold the buffer, or let it run on', keys: 'P', bind: ['p'] },
  { id: 'edit', label: 'Keep the slice chosen and edit it, or edit the last take', keys: 'E', bind: ['e'] },
  { id: 'input', label: 'Open or close the input', keys: 'I', bind: ['i'] },
  { id: 'monitor', label: 'Monitor the input', keys: 'M', bind: ['m'] },
  { id: 'trigger', label: 'Trigger', range: true },
];

// --- the background recorder (decisions 088 and 093) ---

export type BackgroundCommandId = 'record' | 'keep';

export const BACKGROUND_COMMANDS: readonly Command<BackgroundCommandId>[] = [
  { id: 'record', label: 'Record the inputs ticked, or stop and keep', keys: 'R', bind: ['r'] },
  { id: 'keep', label: 'Keep what a closed tab left', keys: 'K', bind: ['k'] },
];
