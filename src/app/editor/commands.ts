// What the sample editor does by name (decision 082): each command an id, a label and its keys, so the keyboard drives
// it now and a MIDI binding can later (a pad playing a slice, a knob on the gain), through the one open editor's `run`.
// A command that takes a value takes it 0 to 1, as a knob or a fader sends it, the editor scaling it to its range.

export type EditorCommandId =
  'play' | 'original' | 'stop' | 'cut' | 'place' | 'shape' | 'slice' | 'slice-next' | 'slice-prev' | 'fit' | 'zoom' | 'normalise' | 'reverse' | 'new' | 'gain' | 'start' | 'end';

export interface EditorCommand {
  readonly id: EditorCommandId;
  readonly label: string;
  /** The keys, as shown. */
  readonly keys?: string;
  /** It takes a value, 0 to 1: a knob's or a fader's. */
  readonly range?: boolean;
}

export const EDITOR_COMMANDS: readonly EditorCommand[] = [
  { id: 'play', label: 'Play the edit, or stop', keys: 'Space' },
  { id: 'original', label: 'Play the original', keys: 'O' },
  { id: 'stop', label: 'Stop' },
  { id: 'slice', label: 'Play slice 1 to 9', keys: '1–9' },
  { id: 'slice-prev', label: 'The slice before, played', keys: '[' },
  { id: 'slice-next', label: 'The slice after, played', keys: ']' },
  { id: 'cut', label: 'Cut at the playhead, or mid-view', keys: 'C' },
  { id: 'place', label: 'Place cuts by tapping', keys: 'P' },
  { id: 'shape', label: 'Place gain points by tapping', keys: 'G' },
  { id: 'fit', label: 'The whole recording', keys: 'F' },
  { id: 'zoom', label: 'Zoom to the selection or slice', keys: 'Z' },
  { id: 'normalise', label: 'Normalise', keys: 'N' },
  { id: 'reverse', label: 'Reverse', keys: 'R' },
  { id: 'new', label: 'New', keys: 'Ctrl Enter' },
  { id: 'gain', label: 'Gain', range: true },
  { id: 'start', label: 'Start', range: true },
  { id: 'end', label: 'End', range: true },
];

/** The command a key press asks for, and the slice it names (0 for slice 1); none for a key typed into a field. */
export function commandOfKey(e: KeyboardEvent): { id: EditorCommandId; value?: number } | undefined {
  const t = e.target as HTMLElement | null;
  if (t && (t.closest('input, textarea, select, [contenteditable="true"]') || (e.key === ' ' && t.closest('button, [role="slider"]')))) return;
  if (e.altKey || e.metaKey) return;
  if (e.ctrlKey) return e.key === 'Enter' ? { id: 'new' } : undefined;
  if (e.key === ' ') return { id: 'play' };
  if (/^[1-9]$/.test(e.key)) return { id: 'slice', value: Number(e.key) - 1 };
  const plain: Record<string, EditorCommandId> = {
    o: 'original',
    c: 'cut',
    p: 'place',
    g: 'shape',
    '[': 'slice-prev',
    ']': 'slice-next',
    f: 'fit',
    z: 'zoom',
    n: 'normalise',
    r: 'reverse',
  };
  const id = plain[e.key.toLowerCase()];
  return id ? { id } : undefined;
}

/** The editor open now: a MIDI binding runs its commands through here; nothing while none is open. */
export const editorControl: { run?: (id: EditorCommandId, value?: number) => void } = {};

/** A command sent to the open editor; false when none is open. */
export function runEditorCommand(id: EditorCommandId, value?: number): boolean {
  if (!editorControl.run) return false;
  editorControl.run(id, value);
  return true;
}

/** The slice a pad's note plays: from `base` up (36, C1: General MIDI's kick, a pad controller's first pad). */
export const sliceOfNote = (note: number, base = 36): number | undefined => (note >= base ? note - base : undefined);
