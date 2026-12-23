/**
 * Keys written into a sequence's steps (decision 204): while the pattern is heard, a key goes to the step nearest to where
 * it was struck, held over as many as it is held through; while it stands, to the step chosen, and once every key is up
 * the one after is chosen. A step's velocity is its notes' together, so of several struck the hardest counts. Notes are
 * kept counted from C4, as the pattern is written. Pure: told the steps as they are, it says how they become.
 */
import { heldTo, noteAdded, noteOff, NOTES_MOST, type Step } from './steps';

const C4 = 60;
/** The velocity a pattern is over where no key says (the family's play rules): a step at 1 is heard as hard as that. */
const FULL = 100;
/** The furthest note from C4 a step is given. */
const FAR = 48;
/** How far through the steps a key is held before it lasts more than its own, in steps. */
const HOLDS = 1.5;

export interface Writing {
  readonly steps: readonly Step[];
  /** How many ticks a step takes. */
  readonly every: number;
  /** Semitones the whole pattern is moved by at its own control: taken off, so a key is heard again as it was struck. */
  readonly transpose: number;
  /** How many ticks into the pattern it is heard now, over every lap; undefined while it stands. */
  readonly place: number | undefined;
}

export class StepWriter {
  /** The step written on while the pattern stands. */
  chosen = 0;
  /** Whether a note already on the step chosen is taken off by its key, as on a Circuit Tracks. */
  toggles = false;
  /** The keys down: where each was written while it played. */
  readonly #down = new Map<number, { readonly step: number; readonly place: number } | null>();
  /** Whether a note was added since the last time every key was up. */
  #added = false;

  /** A key struck: the steps with its note, or undefined where nothing changes. */
  strike(key: number, velocity: number, w: Writing): Step[] | undefined {
    const n = w.steps.length;
    const note = key - C4 - w.transpose;
    if (!n || Math.abs(note) > FAR) return undefined;
    const playing = w.place !== undefined;
    const i = playing ? Math.max(0, Math.round(w.place / w.every)) % n : Math.min(this.chosen, n - 1);
    this.#down.set(key, playing ? { step: i, place: w.place } : null);
    const s = w.steps[i]!;
    if (s.notes.includes(note)) {
      if (!playing && this.toggles) return noteOff(w.steps, i, note);
      this.#added ||= !playing;
      return undefined;
    }
    if (s.notes.length >= NOTES_MOST) return undefined;
    this.#added ||= !playing;
    const hard = Math.max(0.05, Math.min(1, Math.round(velocity) / FULL));
    const level = s.notes.length ? Math.max(s.velocity, hard) : hard;
    return noteAdded(w.steps, i, note).map((x, k) => (k === i ? { ...x, velocity: level } : x));
  }

  /** A key let go: the steps with its note held as far as it was, or undefined where nothing changes. */
  letGo(key: number, w: Writing): Step[] | undefined {
    const was = this.#down.get(key);
    if (was === undefined) return undefined;
    this.#down.delete(key);
    if (!was) {
      if (!this.#down.size && this.#added) {
        this.chosen = (Math.min(this.chosen, w.steps.length - 1) + 1) % Math.max(1, w.steps.length);
        this.#added = false;
      }
      return undefined;
    }
    const long = w.place === undefined ? 0 : (w.place - was.place) / w.every;
    const s = w.steps[was.step];
    if (long < HOLDS || !s?.notes.includes(key - C4 - w.transpose) || s.gate >= Math.round(long)) return undefined;
    return heldTo(w.steps, was.step, was.step + Math.round(long) - 1);
  }

  /** Every key taken as let go, writing nothing: recording switched off or on. */
  rest(): void {
    this.#down.clear();
    this.#added = false;
  }
}

/** For how many ticks from a key's strike its note on the step nearest is still to come: struck by hand, it isn't struck again. */
export const stillToCome = (w: Pick<Writing, 'every' | 'place'>): number =>
  w.place === undefined ? 0 : Math.max(0, Math.round(w.place / w.every) * w.every - w.place + w.every / 2);
