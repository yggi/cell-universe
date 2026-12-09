// A controller's knobs bound to a performance's (decision 115, #155): the person asks a knob to learn, the next control
// change heard on any input binds it, and from then on that control turns the knob on the voices of its part, as the
// slider does. Bindings are kept in this browser by the score they perform. It only listens: nothing here sends.
import type { Tapped } from '../web/local/midi';
import { bindingsOf, controlOf, sameControl, sameTarget, withBinding, withoutBinding, type KnobBinding, type KnobTarget } from '../core/perform/learn';
import { devices } from './devices.svelte';
import { keepJson, keptRecord } from './kept';

const KEPT = 'performance.knob-bindings';

type Turn = (b: KnobBinding, share: number) => void;

class KnobLearn {
  /** Every score's bindings, by the score's page (or its key where it has none). */
  bindings = $state<Readonly<Record<string, readonly KnobBinding[]>>>(Object.fromEntries(Object.entries(keptRecord(KEPT)).map(([score, v]) => [score, bindingsOf(v)])));
  /** The knob waiting for a control, and the score it is of. */
  learning = $state<(KnobTarget & { readonly score: string }) | null>(null);
  #turns = new Map<string, Turn>();
  #stop: (() => void) | null = null;

  bindingOf(score: string, t: KnobTarget): KnobBinding | undefined {
    return this.bindings[score]?.find((b) => sameTarget(b, t));
  }
  isLearning(score: string, t: KnobTarget): boolean {
    return !!this.learning && this.learning.score === score && sameTarget(this.learning, t);
  }

  /** Waits for the next control change to bind to a knob; MIDI is asked for when it isn't yet. */
  async learn(score: string, t: KnobTarget): Promise<void> {
    this.learning = { score, part: t.part, to: t.to, knob: t.knob };
    await devices.connect();
    this.#listen();
  }
  cancel(): void {
    this.learning = null;
    this.#listen();
  }
  unbind(score: string, t: KnobTarget): void {
    this.#keep(score, withoutBinding(this.bindings[score] ?? [], t));
  }

  /** A performer of a score turning its knobs as its bound controls move, until the returned function lets go. */
  attach(score: string, turn: Turn): () => void {
    this.#turns.set(score, turn);
    this.#listen();
    return () => {
      if (this.#turns.get(score) === turn) this.#turns.delete(score);
      this.#listen();
    };
  }

  #keep(score: string, list: readonly KnobBinding[]): void {
    const { [score]: _, ...rest } = this.bindings;
    this.bindings = list.length ? { ...rest, [score]: list } : rest;
    keepJson(KEPT, this.bindings);
    this.#listen();
  }

  /** Listening only while a knob learns or a performer on screen has a binding. */
  #listen(): void {
    const wanted = !!this.learning || [...this.#turns.keys()].some((s) => this.bindings[s]?.length);
    if (wanted && !this.#stop && devices.midi) this.#stop = devices.midi.tap((m) => this.#take(m));
    else if (!wanted && this.#stop) {
      this.#stop();
      this.#stop = null;
    }
  }

  #take(m: Tapped): void {
    if (m.dir !== 'rx') return;
    const heard = controlOf(m.data, m.port);
    if (!heard) return;
    const l = this.learning;
    if (l) {
      this.learning = null;
      const { score, ...t } = l;
      this.#keep(score, withBinding(this.bindings[score] ?? [], { ...t, control: heard.control }));
      return;
    }
    for (const [score, turn] of this.#turns) for (const b of this.bindings[score] ?? []) if (sameControl(b.control, heard.control)) turn(b, heard.share);
  }
}

export const knobLearn = new KnobLearn();
