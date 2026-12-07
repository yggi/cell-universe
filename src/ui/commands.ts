// What a surface does by name (cell-universe decisions 082, 092 and 093, staged for cell-ui's ui layer, decision 061):
// each command an id, a label and its keys, so the keyboard drives them now and a MIDI binding can later (a pad playing
// a slice, a knob on the gain), through the open surface's `run`. A command that takes a value takes it 0 to 1, as a
// knob or a fader sends it, the surface scaling it to its range; a slice's number is its value from a digit (0 for 1).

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

/** Where a surface's `run` is reached from outside while it is open: a MIDI binding's way in. */
export interface Reach {
  run?: ((id: string, value?: number) => void) | undefined;
}

/** A surface's keys on the window while it is open, and its `run` on `reach`: called in an effect, its cleanup its return. */
export function listen<Id extends string>(reach: Reach, commands: readonly Command<Id>[], run: (id: Id, value?: number) => void): () => void {
  const keys = (e: KeyboardEvent) => {
    if (e.defaultPrevented) return;
    const c = commandOfKey(commands, e);
    if (!c) return;
    e.preventDefault();
    run(c.id, c.value);
  };
  const runs = run as (id: string, value?: number) => void;
  window.addEventListener('keydown', keys);
  reach.run = runs;
  return () => {
    window.removeEventListener('keydown', keys);
    if (reach.run === runs) reach.run = undefined;
  };
}

/** The slice a pad's note plays: from `base` up (36, C1: General MIDI's kick, a pad controller's first pad). */
export const sliceOfNote = (note: number, base = 36): number | undefined => (note >= base ? note - base : undefined);
