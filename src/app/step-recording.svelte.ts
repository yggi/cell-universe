// The one sequencer whose steps keys are written into now (decision 204), wherever it is played: a stage's part or a
// device's channel, whose face records. Its keys come from whatever plays that part, asked for by the part's own id.
import { StepWriter, stillToCome, type Writing } from '../core/perform/step-writer';
import type { Step } from '../core/perform/steps';

/** Who writes a key down, and for how many ticks yet the pattern is not to strike it again. */
export interface Writes {
  strike(key: number, velocity: number): number;
  letGo(key: number): void;
}

/** What a face says of its sequence as it is now, and does with the steps written. */
export interface Recorded {
  /** The sequence now; none while it isn't known. */
  readonly now: () => Writing | undefined;
  readonly write: (steps: readonly Step[]) => void;
}

class StepRecording {
  /** Whose steps are written now. */
  id = $state<string>();
  /** The step keys are written on while the pattern stands. */
  chosen = $state(0);
  /** Whether a key takes a note already there off; kept from one sequencer to the next. */
  toggles = $state(false);
  #writer = new StepWriter();
  #to: Recorded | undefined;

  start(id: string, to: Recorded): void {
    this.id = id;
    this.#to = to;
    this.choose(0);
  }
  /** Recording switched off, where it is this one's. */
  stop(id: string): void {
    if (this.id !== id) return;
    this.id = undefined;
    this.#to = undefined;
    this.#writer.rest();
  }
  choose(step: number): void {
    this.#writer.rest();
    this.chosen = this.#writer.chosen = step;
  }

  /** What takes the keys of a part, while its steps are the ones written. */
  at(id: string): Writes | undefined {
    return id === this.id ? this.#writes : undefined;
  }
  readonly #writes: Writes = {
    strike: (key, velocity) => {
      const now = this.#to?.now();
      if (!now) return 0;
      this.#writer.toggles = this.toggles;
      const steps = this.#writer.strike(key, velocity, now);
      if (steps) this.#to!.write(steps);
      return stillToCome(now);
    },
    letGo: (key) => {
      const now = this.#to?.now();
      const steps = now && this.#writer.letGo(key, now);
      if (steps) this.#to!.write(steps);
      this.chosen = this.#writer.chosen;
    },
  };
}

export const stepRecording = new StepRecording();
/** The id a part's keys are written by: a part of a play's score, by the play and the part; a live part, by its name. */
export const partSteps = (key: string, part: string): string => `${key}#${part}`;
export const liveSteps = (part: string): string => `live#${part}`;
