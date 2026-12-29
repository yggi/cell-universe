/**
 * A play's audio parts (decision 186, played from decision 185's step 7): each a named part whose sound is a recording
 * or this computer's audio input, its chain processors of audio alone, its strip the mix's by its name. A performance
 * keeps them among its other parts (`others`). Pure.
 */
import type { PlayAudioIn, PlayPart, FeatureValues } from '../format/play';
import type { MidiFile } from '../midi/smf';
import type { Performance } from './performance';

/** An audio part as a performance keeps it: its name, what it plays, its processors of audio. */
export interface AudioPart {
  readonly name: string;
  readonly audio: PlayAudioIn;
  readonly features: readonly string[];
  /** Each processor's values where it is used (decision 186), by its place. */
  readonly values?: readonly (FeatureValues | undefined)[];
}

const isAudio = (x: PlayPart): boolean => x.audio !== undefined;

/** Its audio parts, in order, each named (`Audio 1` where its page names none). */
export function audioPartsOf(p: Performance): AudioPart[] {
  let n = 0;
  return (p.others ?? []).filter(isAudio).map((x) => ({
    name: x.name ?? `Audio ${++n}`,
    audio: x.audio!,
    features: [...(x.chain?.audio ?? [])],
    ...(x.chain?.audioValues?.some((v) => v) ? { values: [...x.chain.audioValues] } : {}),
  }));
}

/** Its audio parts set anew, its other parts kept where they were. */
export function withAudioParts(p: Performance, parts: readonly AudioPart[]): Performance {
  const rest = (p.others ?? []).filter((x) => !isAudio(x));
  const others: PlayPart[] = [
    ...rest,
    ...parts.map((a) => ({
      name: a.name,
      audio: a.audio,
      chain: { events: [], audio: [...a.features], ...(a.values?.some((v) => v) ? { audioValues: a.values.slice(0, a.features.length) } : {}) },
    })),
  ];
  const { others: _, ...without } = p;
  return others.length ? { ...without, others } : without;
}

/** A name for a new audio part none of its parts has: `Audio 1`, `Audio 2`. */
export function audioPartName(p: Performance): string {
  const taken = new Set(audioPartsOf(p).map((a) => a.name));
  let n = 1;
  while (taken.has(`Audio ${n}`)) n++;
  return `Audio ${n}`;
}

/** What an audio part plays, in words: a recording's title, an input's channels, another part's name. */
export function audioInWords(a: PlayAudioIn, title: (page: string) => string): string {
  if ('recording' in a) return title(a.recording);
  if ('input' in a) return `input ${a.input.join('+')}`;
  return `after ${a.after}`;
}

/** Bars of silence an audio lane alone plays over, looped: its transport's length where no score is (an audio processor's page). */
export const SILENT_BARS = 4;

/** A score of no notes, `bars` of 4/4 at `bpm`: what a play of audio parts alone keeps time by. */
export function silentScore(bars = SILENT_BARS, bpm = 120): MidiFile {
  const ppq = 96;
  return { format: 0, ppq, tracks: [], notes: [], tempos: [{ tick: 0, micros: Math.round(60e6 / bpm) }], meters: [{ tick: 0, numerator: 4, denominator: 4 }], end: bars * 4 * ppq };
}
