// A surface played by hand (cell-universe decisions 178 and 179): the one core under the keyboard and the pads. Its
// regions are its elements that carry a note (`data-note`), wherever and however they are drawn, so a geometry is a
// layout of them: keys over white keys, pads in a grid. Every finger is a pointer of its own; a finger sliding off a
// region onto another lets the one go and strikes the other; two fingers on one region sound it until the last lifts;
// struck lower on a region is louder; Space or Enter on a focused region strikes it. It says what is struck and let go
// and plays nothing itself.

/** A region struck (`on`) or let go, and how hard. */
export interface NoteEvent {
  readonly note: number;
  readonly velocity: number;
  readonly on: boolean;
}

/** The softest velocity a region gives struck at its very top; its bottom gives 127 (lower is louder, as a piano's key). */
export const SOFTEST = 32;

/** The velocity (1 … 127) of a region struck `y` px down a region `height` px tall: lower is louder; outside it, its edge. */
export function velocityAt(y: number, height: number): number {
  const t = height > 0 && Number.isFinite(y) ? Math.max(0, Math.min(1, y / height)) : 1;
  return Math.round(SOFTEST + (127 - SOFTEST) * t);
}

/** The most fingers held at once; past it a pointer is ignored until one lifts. */
export const FINGERS = 16;

/** The region under a point inside `within`, and how hard it is struck there; null off every region. */
function regionAt(within: HTMLElement, x: number, y: number): { note: number; velocity: number } | null {
  const el = within.ownerDocument.elementFromPoint(x, y)?.closest<HTMLElement>('[data-note]');
  if (!el || !within.contains(el)) return null;
  const note = Number(el.dataset.note);
  if (!Number.isFinite(note)) return null;
  const rect = el.getBoundingClientRect();
  return { note, velocity: velocityAt(y - rect.top, rect.height) };
}

/** The fingers on a surface: what each holds, and the notes held, one entry a finger. */
export class Touches {
  /** The notes held now, a note once for each finger on it. */
  down = $state<readonly number[]>([]);
  readonly #fingers = new Map<number, number>();
  readonly #say: () => ((e: NoteEvent) => void) | undefined;

  /** `say` is read at each event, so a surface's handler may change. */
  constructor(say: () => ((e: NoteEvent) => void) | undefined) {
    this.#say = say;
  }

  /** Whether a note is held here. */
  holds = (note: number): boolean => this.down.includes(note);

  #hit(note: number, velocity: number): void {
    this.down = [...this.down, note];
    this.#say()?.({ note, velocity, on: true });
  }
  #lift(note: number): void {
    const at = this.down.indexOf(note);
    if (at < 0) return;
    this.down = this.down.filter((_, i) => i !== at);
    if (!this.down.includes(note)) this.#say()?.({ note, velocity: 0, on: false });
  }

  /** A pointer's event on the surface (down, move, up, cancel, capture lost), the surface its current target. */
  pointer = (e: PointerEvent): void => {
    if (!this.#say()) return;
    const el = e.currentTarget as HTMLElement;
    if (e.type === 'pointerdown') {
      if (e.button > 0 || this.#fingers.size >= FINGERS) return;
      e.preventDefault();
      try {
        el.setPointerCapture?.(e.pointerId);
      } catch {
        // (a pointer already gone)
      }
    } else if (!this.#fingers.has(e.pointerId)) return;
    const held = this.#fingers.get(e.pointerId);
    const now = e.type === 'pointerdown' || e.type === 'pointermove' ? regionAt(el, e.clientX, e.clientY) : null;
    if (now?.note === held) return;
    if (held !== undefined) this.#lift(held);
    if (now) {
      this.#fingers.set(e.pointerId, now.note);
      this.#hit(now.note, now.velocity);
    } else if (e.type === 'pointermove')
      this.#fingers.set(e.pointerId, -1); // (off every region, still down: back on one, it plays again)
    else this.#fingers.delete(e.pointerId);
  };

  /** Space or Enter on a focused region: struck at 100 as it goes down, let go as it comes up. */
  key = (e: KeyboardEvent, note: number): void => {
    if ((e.key !== ' ' && e.key !== 'Enter') || !this.#say()) return;
    e.preventDefault();
    if (e.type === 'keydown') {
      if (!e.repeat) this.#hit(note, 100);
    } else this.#lift(note);
  };

  /** Every note held let go: as the regions change, or the surface goes. */
  letGo = (): void => {
    this.#fingers.clear();
    const notes = [...new Set(this.down)];
    this.down = [];
    for (const n of notes) this.#say()?.({ note: n, velocity: 0, on: false });
  };
}
