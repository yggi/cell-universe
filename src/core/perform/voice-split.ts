/**
 * A part's notes split over its voices (decision 193 step 5): the low ones to one instrument, the high to another, by key,
 * by drum or by how hard they are struck, as Arrange tells notes apart, its voices the parts and the mixer their join.
 * A part with none has its notes copied to each voice, as layers always were. Kept on the performance by part, each voice
 * saying which it takes (`zone`). Pure.
 */
import { GROUP_KEY, LAYERS_LEAST, type FeatureValues } from '../format/play';
import type { MidiNote } from '../midi/smf';
import { arrangeNotes, groupBy, groupOf, groupValues, withPart, withoutPart, type ArrangeBy, type EventGroup } from '../events/arrange';
import type { Performance, Voicing } from './performance';

/** How many parts a part's voices are split into: one more than the last zone any takes, two at least. */
const zonesOf = (p: Performance, part: string) => Math.max(LAYERS_LEAST, ...p.voicings.filter((v) => v.part === part).map((v) => (v.zone ?? 0) + 1));

/** A split's values as a group of `n` parts, none with processors here: the voices are its parts. */
const groupOfSplit = (values: FeatureValues, n: number): EventGroup => groupOf({ ...values, [GROUP_KEY]: { parts: Array.from({ length: n }, () => ({})), join: {} } });

/** A part's split as a group whose parts are its voices, where it has one. */
export function voiceSplitOf(p: Performance, part: string): EventGroup | undefined {
  const s = p.splits?.[part];
  return s && groupOfSplit(s, zonesOf(p, part));
}

/** The notes of a part's one of its voices gets: every one where the part isn't split. */
export function notesForVoice(p: Performance, v: Voicing, notes: readonly MidiNote[]): readonly MidiNote[] {
  const g = voiceSplitOf(p, v.part);
  return g && v.zone !== undefined ? (arrangeNotes(g, notes)[v.zone] ?? []) : notes;
}

/** The split without what only a group's feature has (its parts, its join): what a play keeps of it. */
function splitValues(g: EventGroup): FeatureValues {
  const { [GROUP_KEY]: _, ...rest } = groupValues(g);
  return rest;
}

/** A part's split set (or let go, undefined, or told apart by nothing): its voices keep the zones they had, or take one each. */
export function withVoiceSplit(p: Performance, part: string, g: EventGroup | undefined): Performance {
  const { [part]: _, ...others } = p.splits ?? {};
  const splits = g && g.by !== 'copy' ? { ...others, [part]: splitValues(g) } : others;
  const { splits: __, ...rest } = p;
  return settledSplits({ ...rest, ...(Object.keys(splits).length ? { splits } : {}) });
}

/** A part's voices told apart by something else, or by nothing. */
export const splitVoicesBy = (p: Performance, part: string, by: ArrangeBy): Performance =>
  withVoiceSplit(p, part, by === 'copy' ? undefined : groupBy(voiceSplitOf(p, part) ?? groupOfSplit({}, zonesOf(p, part)), by));

/**
 * The performance with each split fitting the voices it has, after voices came or went: a voice more takes a zone of its
 * own at the top, one gone leaves what it took to its neighbour, and a part left with one voice plays every note on it.
 */
export function settledSplits(p: Performance): Performance {
  if (!p.splits && !p.voicings.some((v) => v.zone !== undefined)) return p;
  const splits: Record<string, FeatureValues> = {};
  const zone = new Map<Voicing, number>();
  for (const [part, values] of Object.entries(p.splits ?? {})) {
    const mine = p.voicings.filter((v) => v.part === part);
    if (mine.length < LAYERS_LEAST) continue;
    const edges = Array.isArray(values.at) ? values.at.length : Array.isArray(values.drums) ? values.drums.length : 0;
    let g = groupOfSplit(values, Math.max(edges + 1, zonesOf(p, part)));
    // (the zones no voice takes any more, from the top, then a zone each for the voices with none)
    let at = mine.map((v) => v.zone);
    for (let z = g.parts.length - 1; z >= 0; z--)
      if (!at.includes(z) && g.parts.length > LAYERS_LEAST) {
        g = withoutPart(g, z);
        at = at.map((x) => (x !== undefined && x > z ? x - 1 : x));
      }
    at = at.map((x) => {
      if (x !== undefined) return x;
      const free = g.parts.findIndex((_, z) => !at.includes(z));
      if (free >= 0) return ((at = [...at, free]), free);
      g = withPart(g);
      return ((at = [...at, g.parts.length - 1]), g.parts.length - 1);
    });
    // (two voices left on one zone of two: the split says nothing any more)
    if (new Set(at).size < LAYERS_LEAST) continue;
    splits[part] = splitValues(g);
    mine.forEach((v, i) => zone.set(v, at[i]!));
  }
  const { splits: _, ...rest } = p;
  return {
    ...rest,
    voicings: p.voicings.map((v) => {
      const { zone: __, splitAfter, ...was } = v;
      const z = zone.get(v);
      return z === undefined ? was : { ...was, zone: z, ...(splitAfter !== undefined ? { splitAfter } : {}) };
    }),
    ...(Object.keys(splits).length ? { splits } : {}),
  };
}
