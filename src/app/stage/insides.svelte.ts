// What a play's processors of events hold as its parts pass through them (cell-universe#442): each part's notes run
// through its chain stage by stage, as it plays them, so a stage's node may say the notes given to it or the chord it
// gives. Read apart from what plays, a moment after the play is changed; a sequencer's steps are read by its own.
import type { MidiFile, ScorePart, StageValues } from '../../core';
import { ARRANGE_STAGE, MERGE_STAGE, TRANSPOSE_STAGE, notesOfPart } from '../../core';
import { insideOf, keysAt, type Inside, type KeyNote } from '../../core/perform/inside';
import { movedBy, throughStages } from '../auditions.svelte';
import { timed } from '../player';

/** A stage a part passes, by where its chain is and its place there. */
export interface Passed {
  readonly where: string;
  readonly n: number;
  readonly stage: string;
  readonly values: StageValues | undefined;
}
/** A part and all it passes, the play's own stages first. */
export interface Passing {
  readonly part: ScorePart;
  readonly stages: readonly Passed[];
}
export interface Held {
  readonly kind: Inside;
  /** The keys sounding at a second of the play. */
  readonly keys: (t: number) => readonly number[];
}

/** A stage by where its chain is and its place there, for one part where it is said part by part. */
export const insideKey = (where: string, n: number, part?: string): string => JSON.stringify([where, n, part ?? null]);

/** The stages that split, join or move notes: what they do is on their own nodes. */
const PLAIN: readonly string[] = [ARRANGE_STAGE, MERGE_STAGE, TRANSPOSE_STAGE];

export class Insides {
  /** What each stage shows, by `insideKey`. */
  of = $state.raw<Readonly<Record<string, Held>>>({});
  #turn = 0;

  /** Read anew: what was read before stands till it is done; asked again meanwhile, the first is dropped. */
  async read(file: MidiFile, passing: readonly Passing[], play: { readonly tempo: number; readonly swing: number; readonly transpose: number }): Promise<void> {
    const turn = ++this.#turn;
    const heard = (f: MidiFile): KeyNote[] => timed(f, play.tempo, play.swing).map((n) => ({ key: n.key, start: n.at, end: n.at + n.length }));
    const out: Record<string, Held> = {};
    for (const { part, stages } of passing) {
      let own = movedBy({ ...file, notes: notesOfPart(file.notes, part) }, play.transpose);
      for (const s of stages) {
        const given = own;
        try {
          own = await throughStages(own, [s.stage], [s.values], part.drums);
        } catch {
          // (a processor that doesn't run is said where it is played: nothing past it is known here)
          break;
        }
        if (turn !== this.#turn) return;
        if (PLAIN.includes(s.stage)) continue;
        const a = heard(given);
        const b = heard(own);
        const kind = insideOf(a, b);
        if (kind) out[insideKey(s.where, s.n, part.id)] = { kind, keys: keysAt(kind === 'held' ? a : b) };
      }
    }
    this.of = out;
  }

  /** Nothing shown: what is being read is dropped. */
  clear(): void {
    this.#turn++;
    if (Object.keys(this.of).length) this.of = {};
  }
}
