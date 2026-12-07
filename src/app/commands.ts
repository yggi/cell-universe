// What a surface does by name (decisions 082 and 091): the sample editor's and the sample recorder's commands, each an
// id, a label and its keys, so the keyboard drives them now and a MIDI binding can later (a pad playing a slice, a knob
// on the gain), through the open surface's `run`. A command that takes a value takes it 0 to 1, as a knob or a fader
// sends it, the surface scaling it to its range; a slice's number is its value from a digit (0 for 1).

export interface Command<Id extends string = string> {
  readonly id: Id;
  readonly label: string;
  /** The keys, as shown: alternatives apart by ` / `. */
  readonly keys?: string;
  /** The keys matched: a key's name in lower case (`c`, `[`, `arrowleft`), `space`, `digit` (1 to 9) or `ctrl+enter`. */
  readonly bind?: readonly string[];
  /** It takes a value, 0 to 1: a knob's or a fader's. */
  readonly range?: boolean;
}

/** The command a key press asks for, and the digit's slice; none for a key typed into a field or Space on a button. */
export function commandOfKey<Id extends string>(commands: readonly Command<Id>[], e: KeyboardEvent): { id: Id; value?: number } | undefined {
  const t = e.target as HTMLElement | null;
  if (t?.closest && (t.closest('input, textarea, select, [contenteditable="true"]') || (e.key === ' ' && t.closest('button, [role="slider"], [role="tab"]')))) return;
  if (e.altKey || e.metaKey) return;
  const key = e.key === ' ' ? 'space' : e.key.toLowerCase();
  const name = e.ctrlKey ? `ctrl+${key}` : key;
  const digit = !e.ctrlKey && /^[1-9]$/.test(e.key);
  for (const c of commands) {
    if (c.bind?.includes(name)) return { id: c.id };
    if (digit && c.bind?.includes('digit')) return { id: c.id, value: Number(e.key) - 1 };
  }
  return undefined;
}

/** The keys a surface answers to, as `KeyList` lists them. */
export const keysOf = (commands: readonly Command[]) => commands.flatMap((c) => (c.keys ? [{ keys: c.keys, label: c.label }] : []));

/**
 * A surface's keys on the window while it is open, and its `run` the one a MIDI binding reaches (`surfaces`): called in
 * an effect, its cleanup its return.
 */
export function listen<Id extends string>(surface: Surface, commands: readonly Command<Id>[], run: (id: Id, value?: number) => void): () => void {
  const keys = (e: KeyboardEvent) => {
    if (e.defaultPrevented) return;
    const c = commandOfKey(commands, e);
    if (!c) return;
    e.preventDefault();
    run(c.id, c.value);
  };
  const reach = surfaces[surface];
  const runs = run as (id: string, value?: number) => void;
  window.addEventListener('keydown', keys);
  reach.run = runs;
  return () => {
    window.removeEventListener('keydown', keys);
    if (reach.run === runs) reach.run = undefined;
  };
}

export type Surface = 'editor' | 'recorder';
/** The surfaces open now: a MIDI binding runs their commands through here; nothing while one is closed. */
export const surfaces: Record<Surface, { run?: ((id: string, value?: number) => void) | undefined }> = { editor: {}, recorder: {} };

/** A command sent to an open surface; false when it is not open. */
export function runCommand(surface: Surface, id: string, value?: number): boolean {
  const run = surfaces[surface].run;
  if (!run) return false;
  run(id, value);
  return true;
}

/** The slice a pad's note plays: from `base` up (36, C1: General MIDI's kick, a pad controller's first pad). */
export const sliceOfNote = (note: number, base = 36): number | undefined => (note >= base ? note - base : undefined);

// --- the sample editor (decision 082) ---

export type EditorCommandId =
  'play' | 'original' | 'stop' | 'cut' | 'place' | 'shape' | 'slice' | 'slice-next' | 'slice-prev' | 'fit' | 'zoom' | 'normalise' | 'reverse' | 'new' | 'gain' | 'start' | 'end';

export const EDITOR_COMMANDS: readonly Command<EditorCommandId>[] = [
  { id: 'play', label: 'Play the edit, or stop', keys: 'Space', bind: ['space'] },
  { id: 'original', label: 'Play the original', keys: 'O', bind: ['o'] },
  { id: 'stop', label: 'Stop' },
  { id: 'slice', label: 'Play slice 1 to 9', keys: '1–9', bind: ['digit'] },
  { id: 'slice-prev', label: 'The slice before, played', keys: '[', bind: ['['] },
  { id: 'slice-next', label: 'The slice after, played', keys: ']', bind: [']'] },
  { id: 'cut', label: 'Cut at the playhead, or mid-view', keys: 'C', bind: ['c'] },
  { id: 'place', label: 'Place cuts by tapping', keys: 'P', bind: ['p'] },
  { id: 'shape', label: 'Place gain points by tapping', keys: 'G', bind: ['g'] },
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

export type RecorderCommandId = 'hear' | 'stop' | 'arm' | 'record' | 'keep' | 'monitor' | 'slice' | 'slice-prev' | 'slice-next' | 'edit';

export const RECORDER_COMMANDS: readonly Command<RecorderCommandId>[] = [
  { id: 'hear', label: 'Hear the slice chosen, or stop', keys: 'Space / H', bind: ['space', 'h'] },
  { id: 'stop', label: 'Stop' },
  { id: 'slice', label: 'Choose and hear slice 1 to 9', keys: '1–9', bind: ['digit'] },
  { id: 'slice-prev', label: 'The slice before', keys: '[ / ←', bind: ['[', 'arrowleft'] },
  { id: 'slice-next', label: 'The slice after', keys: '] / →', bind: [']', 'arrowright'] },
  { id: 'arm', label: 'Arm: each slice kept with its margin', keys: 'A', bind: ['a'] },
  { id: 'record', label: 'Record directly, or stop', keys: 'R', bind: ['r'] },
  { id: 'keep', label: 'Keep the slice chosen', keys: 'K / Ctrl Enter', bind: ['k', 'ctrl+enter'] },
  { id: 'edit', label: 'Open the last take in the editor', keys: 'E', bind: ['e'] },
  { id: 'monitor', label: 'Monitor the input', keys: 'M', bind: ['m'] },
];
