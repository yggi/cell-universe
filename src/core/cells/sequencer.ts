/**
 * A sequencer of cells played by the family's rules (`../perform/play-rules.ts`): its pattern planned once by cells over
 * C4, its notes then moved to the key the rules say it is over, as microcell's devices play the same piece. So a key
 * struck or a switch turned compiles nothing, and what a score's notes play is what the keys would. Pure.
 */
import type { Plan } from '@yggi/cells';
import type { MidiFile, MidiNote } from '../midi/smf';
import { BEAT, PlayRules, playedByOf, type Heard } from '../perform/play-rules';
import { instrumentText } from './through';
import { keysPieceOf, keysPlan, notesOut } from './keys-out';
import { sequenceOf } from './sequence';

const C4 = 60;
/** Its bar's own tempo: a piece planned at 120 beats a minute, whatever it is played at. */
const TICKS_A_SECOND = 2 * BEAT;

/** A note of a pattern over a key: when and how long in ticks from the tick it was asked at, as MIDI plays it. */
export interface StepNote {
  readonly at: number;
  readonly dur: number;
  readonly key: number;
  readonly velocity: number;
}

export interface Pattern {
  /** How many ticks it takes to come round. */
  readonly loop: number;
  /** The notes started within the tick at a place in it, over a key. */
  notes(h: Heard): StepNote[];
}

/** A processor's page or piece as a sequencer's pattern; null where it is no sequencer (nothing of it a line of steps). */
export function patternOf(page: string): Pattern | null {
  const text = instrumentText(page) ?? page;
  const piece = keysPieceOf(text.replace(/^(&bar\b.*?step=)[\d.]+bpm/m, '$1120bpm'));
  if (!piece) return null;
  const sequence = sequenceOf(text);
  if ('problem' in sequence) return null;
  const planned: Plan | { readonly problem: string } = keysPlan(piece, [C4], [127], 0);
  if ('problem' in planned) return null;
  return {
    loop: Math.round((sequence.steps.length / sequence.rate) * BEAT),
    // (a hair either way: a time in seconds may fall just before its tick)
    notes: ({ place, over }) =>
      notesOut(planned, Math.max(0, (place - 1e-6) / TICKS_A_SECOND), (place + 1 - 1e-6) / TICKS_A_SECOND).flatMap((n) => {
        const key = n.key - C4 + over.key;
        if (key < 0 || key > 127) return [];
        return [{ at: Math.max(0, n.at * TICKS_A_SECOND - place), dur: n.dur * TICKS_A_SECOND, key, velocity: Math.max(1, Math.round((n.velocity * over.velocity) / 127)) }];
      }),
  };
}

/** Whether a compiled page is a sequencer's: what the stage gives its two switches and its steps. */
export const isSequencer = (page: string): boolean => patternOf(page) !== null;

/**
 * Where a pattern is at each tick of a score whose notes are its keys, its switches read off `values`. Of notes struck
 * together the lowest is the last, so a chord moves the pattern by its bass. A score's keys are known ahead, so a
 * pattern they start is started with them, not a sixteenth later.
 */
export function heardOver(loop: number, file: MidiFile, values: Readonly<Record<string, unknown>> | undefined): (Heard | null)[] {
  const k = BEAT / file.ppq;
  const rules = new PlayRules(playedByOf(values), loop);
  // (two ticks for a pattern's first notes to be ready, as the rules count them)
  const early = (tick: number) => Math.max(-1, Math.round(tick * k) - 2);
  const events = file.notes
    .flatMap((n) => [
      { after: early(n.tick), on: true, n },
      { after: Math.max(early(n.tick) + 1, early(n.tick + n.ticks)), on: false, n },
    ])
    .sort((a, b) => a.after - b.after || Number(a.on) - Number(b.on) || b.n.key - a.n.key);
  let e = 0;
  const upTo = (after: number) => {
    for (; e < events.length && events[e]!.after <= after; e++) {
      const { on, n } = events[e]!;
      if (on) rules.strike(n.key, n.velocity);
      else rules.letGo(n.key);
    }
  };
  upTo(-1);
  return Array.from({ length: Math.ceil(file.end * k) }, (_, tick) => {
    const heard = rules.tick();
    upTo(tick);
    return heard;
  });
}

/** A score's notes played through a sequencer, for the score's length: what the keys they are would play. */
export function sequencedScore(pattern: Pattern, file: MidiFile, values: Readonly<Record<string, unknown>> | undefined): MidiFile {
  const k = BEAT / file.ppq;
  const { track, channel } = file.notes[0] ?? { track: 0, channel: 0 };
  const notes = heardOver(pattern.loop, file, values).flatMap((heard, tick): MidiNote[] =>
    (heard ? pattern.notes(heard) : []).map((s) => ({
      track,
      channel,
      key: s.key,
      velocity: s.velocity,
      tick: Math.round((tick + s.at) / k),
      ticks: Math.max(1, Math.round(s.dur / k)),
    })),
  );
  return { ...file, notes: notes.filter((n) => n.tick < file.end) };
}
