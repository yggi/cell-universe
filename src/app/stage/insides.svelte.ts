// What a play's processors of events hold as its parts pass through them (cell-universe#442): each part's notes run
// through its chain feature by feature, as it plays them, so a feature's node may say the notes given to it or the chord it
// gives. Read apart from what plays, a moment after the play is changed; a sequencer's steps are read by its own.
import type { MidiFile, ScorePart, FeatureValues } from '../../core';
import { ARRANGE_FEATURE, MERGE_FEATURE, TRANSPOSE_FEATURE, notesOfPart } from '../../core';
import { insideOf, keysAt, type Inside, type KeyNote } from '../../core/perform/inside';
import { movedBy, throughFeatures } from '../auditions.svelte';
import { timed } from '../player';

/** A feature a part passes, by where its chain is and its place there. */
export interface Passed {
  readonly where: string;
  readonly n: number;
  readonly feature: string;
  readonly values: FeatureValues | undefined;
}
/** A part and all it passes, the play's own features first. */
export interface Passing {
  readonly part: ScorePart;
  readonly features: readonly Passed[];
}
export interface Held {
  readonly kind: Inside;
  /** The keys sounding at a second of the play. */
  readonly keys: (t: number) => readonly number[];
}

/** A feature by where its chain is and its place there, for one part where it is said part by part. */
export const insideKey = (where: string, n: number, part?: string): string => JSON.stringify([where, n, part ?? null]);

/** The features that split, join or move notes: what they do is on their own nodes. */
const PLAIN: readonly string[] = [ARRANGE_FEATURE, MERGE_FEATURE, TRANSPOSE_FEATURE];

export class Insides {
  /** What each feature shows, by `insideKey`. */
  of = $state.raw<Readonly<Record<string, Held>>>({});
  #turn = 0;

  /** Read anew: what was read before stands till it is done; asked again meanwhile, the first is dropped. */
  async read(file: MidiFile, passing: readonly Passing[], play: { readonly tempo: number; readonly swing: number; readonly transpose: number }): Promise<void> {
    const turn = ++this.#turn;
    const heard = (f: MidiFile): KeyNote[] => timed(f, play.tempo, play.swing).map((n) => ({ key: n.key, start: n.at, end: n.at + n.length }));
    const out: Record<string, Held> = {};
    for (const { part, features } of passing) {
      let own = movedBy({ ...file, notes: notesOfPart(file.notes, part) }, play.transpose);
      for (const s of features) {
        const given = own;
        try {
          own = await throughFeatures(own, [s.feature], [s.values], part.drums);
        } catch {
          // (a processor that doesn't run is said where it is played: nothing past it is known here)
          break;
        }
        if (turn !== this.#turn) return;
        if (PLAIN.includes(s.feature)) continue;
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
