/**
 * An audition as a mini performance (decision 160): two scores played as one, a lead (the instrument auditioned plays it)
 * and an accompaniment (a beat under a bassline, a bassline over a beat), each looped whole to the longer one's length in
 * bars, the accompaniment's ticks read at the lead's resolution and played at the lead's tempo. Its tracks follow the
 * lead's, so a part says which score it came from by its track. Pure.
 */
import type { MidiFile, MidiNote } from '../midi/smf';
import { scorePartsOf } from '../midi/parts';
import { plainPerformance, type Performance } from './performance';
import { withStrip } from './mix';

/** Two scores as one file, and which of its parts (`track:channel`, as `scorePartsOf` names them) are the lead's. */
export interface Duet {
  readonly file: MidiFile;
  /** The lead's tracks are 0 to this, less one; the accompaniment's from here. */
  readonly split: number;
}

/** A score's length in ticks, its last note's end rounded up to its first meter's bar (4/4 where it names none). */
export function barsLength(file: Pick<MidiFile, 'ppq' | 'meters' | 'notes' | 'end'>): number {
  const meter = file.meters[0];
  const bar = Math.max(1, Math.round((file.ppq * 4 * (meter?.numerator ?? 4)) / (meter?.denominator ?? 4)));
  const last = file.notes.reduce((m, n) => Math.max(m, n.tick + n.ticks), 0);
  return Math.max(bar, Math.ceil(Math.max(last, 1) / bar) * bar);
}

/** A score's notes repeated whole from 0 to `length` ticks (a note that starts at or past it left out), its tracks moved by `track`. */
function repeated(notes: readonly MidiNote[], each: number, length: number, scale: number, track: number): MidiNote[] {
  const out: MidiNote[] = [];
  for (let at = 0; at < length; at += each)
    for (const n of notes) {
      const tick = at + Math.round(n.tick * scale);
      if (tick < length) out.push({ ...n, track: n.track + track, tick, ticks: Math.max(1, Math.round(n.ticks * scale)) });
    }
  return out;
}

/** The lead and its accompaniment as one score: each repeated to the longer's bars, the lead's tempo and meter kept. */
export function duet(lead: MidiFile, other: MidiFile): Duet {
  const scale = lead.ppq / other.ppq;
  const leadBars = barsLength(lead);
  const otherBars = Math.max(1, Math.round(barsLength(other) * scale));
  const length = Math.max(leadBars, otherBars);
  const split = lead.tracks.length;
  const notes = [...repeated(lead.notes, leadBars, length, 1, 0), ...repeated(other.notes, otherBars, length, scale, split)].sort((a, b) => a.tick - b.tick || a.track - b.track);
  return {
    file: {
      format: 1,
      ppq: lead.ppq,
      tracks: [...lead.tracks, ...other.tracks],
      notes,
      ...(lead.controls ? { controls: lead.controls } : {}),
      tempos: lead.tempos,
      meters: lead.meters,
      end: length,
    },
    split,
  };
}

/** Whether a part of a duet (`track:channel`) is its accompaniment's. */
export const isAccompaniment = (d: Pick<Duet, 'split'>, part: string): boolean => Number(part.split(':')[0]) >= d.split;

/** An instrument's audition as a stage (decision 185 step 6): the score it plays, how it starts, and the parts the page pins. */
export interface AuditionStage {
  readonly file: MidiFile;
  readonly performance: Performance;
  /** Each part's voice, by part id, chosen on the instrument's page: the lead's its instrument, the accompaniment's its own. */
  readonly pinned: Readonly<Record<string, string>>;
  /** The lead's parts, those its instrument plays (its keys lit by them). */
  readonly lead: readonly string[];
}

/**
 * An instrument's audition (decision 160) as the stage starts it: every part of the lead on the instrument with its knobs,
 * where an accompaniment is on every part of it on its own voice, laid beside as one score; the lead left to a hand where
 * it is played along. Looped unless it plays once.
 */
export function auditionStage(
  lead: MidiFile,
  voice: string,
  o: {
    readonly knobs?: Readonly<Record<string, number>>;
    readonly other?: { readonly file: MidiFile; readonly voice: string };
    readonly along?: boolean;
    readonly loop?: boolean;
    /** The lead's level on its strip, 0 to 1 (its front panel's, decision 190). */
    readonly level?: number;
  } = {},
): AuditionStage {
  const both = o.other ? duet(lead, o.other.file) : undefined;
  const file = both?.file ?? lead;
  const pinned: Record<string, string> = {};
  const voicings = scorePartsOf(file).flatMap((p) => {
    const backing = !!both && isAccompaniment(both, p.id);
    const to = backing ? o.other!.voice : voice;
    pinned[p.id] = to;
    if (!backing && o.along && both) return [];
    return [{ part: p.id, to, ...(!backing && o.knobs && Object.keys(o.knobs).length ? { knobs: { ...o.knobs } } : {}) }];
  });
  const leads = scorePartsOf(file)
    .filter((p) => !both || !isAccompaniment(both, p.id))
    .map((p) => p.id);
  const plain: Performance = { ...plainPerformance(voicings), loop: o.loop ?? true };
  const performance = o.level !== undefined && o.level !== 1 ? leads.reduce((p, id) => withStrip(p, id, { level: o.level }), plain) : plain;
  return { file, performance, pinned, lead: leads };
}
