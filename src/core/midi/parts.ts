/**
 * A score's parts (decision 069): what a performance assigns a target each, a track's notes on one channel, named by
 * the track where there are several, and said drums where they are on General MIDI's channel 10. A file of one track on several channels (format
 * 0) parts by channel; one of several tracks, by track and channel both. Pure.
 */
import type { MidiFile, MidiNote } from './smf';

export interface ScorePart {
  /** `track:channel`, both from 0: what an assignment is kept by. */
  readonly id: string;
  readonly label: string;
  readonly track: number;
  /** 0–15. */
  readonly channel: number;
  readonly drums: boolean;
  readonly notes: number;
  /** Its lowest and highest keys. */
  readonly range: readonly [number, number];
}

/** The parts with notes, in track order, then by channel. */
export function scorePartsOf(file: Pick<MidiFile, 'tracks' | 'notes'>): ScorePart[] {
  const by = new Map<string, MidiNote[]>();
  for (const n of file.notes) {
    const id = `${n.track}:${n.channel}`;
    const list = by.get(id);
    if (list) list.push(n);
    else by.set(id, [n]);
  }
  const tracks = new Set(file.notes.map((n) => n.track)).size;
  return [...by.entries()]
    .map(([id, notes]) => {
      const { track, channel } = notes[0]!;
      // (a file of one track names it as the file's title, not a part's)
      const name = tracks > 1 ? file.tracks[track]?.name?.trim() : undefined;
      const drums = channel === 9;
      const where = drums ? 'drums' : `channel ${channel + 1}`;
      const label = name
        ? tracks > 1 && by.size === tracks
          ? name
          : `${name}, ${where}`
        : tracks > 1
          ? `Track ${track + 1}, ${where}`
          : drums
            ? 'Drums'
            : `Channel ${channel + 1}`;
      const keys = notes.map((n) => n.key);
      return { id, label, track, channel, drums, notes: notes.length, range: [Math.min(...keys), Math.max(...keys)] as const };
    })
    .sort((a, b) => a.track - b.track || a.channel - b.channel);
}

/** The notes of a part. */
export const notesOfPart = <N extends Pick<MidiNote, 'track' | 'channel'>>(notes: readonly N[], part: Pick<ScorePart, 'track' | 'channel'>): N[] =>
  notes.filter((n) => n.track === part.track && n.channel === part.channel);

/** The voice a part is of, by its label as cells' `pieceMidi` names a track: `hookV_hookA` is `hookV`'s, `bd(A1) sd` `bd`'s. */
export const partVoice = (part: Pick<ScorePart, 'label'>): string => part.label.split(/[\s_(]/)[0]!;
