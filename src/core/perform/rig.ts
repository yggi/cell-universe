/**
 * A play's rig (decision 185, step 3): what `perform` runs, resolved before it starts: a lane a voice, each its part, its
 * event processors in order, its instrument, its audio processors; and what stands in a lane's way said once, so the
 * runner plays what it can and names the rest. A score's part runs through every event processor of its chain in turn,
 * each over the notes the one before gave (decision 183's three, played here for the first time on a score's part, not
 * only the first); its audio processors are kept and said, not played, until step 7. Pure.
 */
import { FEATURES_MOST, engineOfFeature, type FeatureValues } from '../format/play';
import { ARRANGE_FEATURE, groupOf, groupValues } from '../events/arrange';
import { eventEngineOf } from '../events/processors';
import type { Performance, Voicing } from './performance';

/** A lane of the rig: one voicing, by its place among the performance's. */
export interface RigLane {
  readonly at: number;
  readonly part: string;
  /** Its event processors, in order, those that can run: the play's own first, then the part's (decision 186). */
  readonly events: readonly string[];
  /** Each one's values where it is used, by place among `events`. */
  readonly values: readonly (FeatureValues | undefined)[];
  /** How many of `events` come before its part's notes are split over its voices, where some come after (decision 193). */
  readonly splitAfter?: number;
  /** Its instrument, as a voicing names it (a device's voice, an instrument's page, `browser`). */
  readonly to: string;
  /** Its audio processors, kept as written. */
  readonly audio: readonly string[];
}

export interface Rig {
  readonly lanes: readonly RigLane[];
  /** What stands in a lane's way, each once, in its words. */
  readonly problems: readonly string[];
}

/** What the rig is told of the library: a page's title where it has it, and whether it is a processor of events (an engine's feature it knows itself). */
export interface RigKnows {
  readonly title: (page: string) => string | undefined;
  readonly isEvents: (page: string) => boolean;
  /** A page that is a group (an Arrange's, decision 193), as its feature's values; undefined for any other. */
  readonly group?: (page: string) => FeatureValues | undefined;
}

/** A voicing's event processors in order: its `events` where it has several, else its `through`. */
export const eventsOfVoicing = (v: Voicing): readonly string[] => (v.events?.length ? v.events : v.through ? [v.through] : []);

/**
 * A performance's rig: each voicing a lane, the play's own event features run first on each (decision 186), then its own,
 * each checked, what can't run said and left out.
 */
export function rigOf(p: Performance, knows: RigKnows): Rig {
  const problems = new Set<string>();
  const own = (p.events ?? []).slice(0, FEATURES_MOST);
  if ((p.events ?? []).length > FEATURES_MOST) problems.add(`the play names ${p.events!.length} processors of events of its own: the first ${FEATURES_MOST} play`);
  const title = (e: string) => {
    const engine = engineOfFeature(e);
    return engine === undefined ? knows.title(e) : eventEngineOf(engine)?.label;
  };
  /** A feature as it can run, or none, what stops it said: a group's own features alike, a page that is a group run as one. */
  const standing = (
    x: { readonly feature: string; readonly values: FeatureValues | undefined },
    part: string,
    seen: readonly string[] = [],
  ): { feature: string; values: FeatureValues | undefined }[] => {
    const e = x.feature;
    const t = title(e);
    const named = engineOfFeature(e) !== undefined;
    if (t === undefined) return (void problems.add(`${named ? `No engine ${engineOfFeature(e)} here` : `${e} is not in the library`}: ${part} plays without it`), []);
    if (!named && !knows.isEvents(e)) return (void problems.add(`${t} is no processor of events: ${part} plays without it`), []);
    if (seen.includes(e)) return (void problems.add(`${t} is a part of itself: ${part} plays without it there`), []);
    const held = e === ARRANGE_FEATURE ? x.values : named ? undefined : knows.group?.(e);
    if (e !== ARRANGE_FEATURE && !held) return [x];
    const g = groupOf(held);
    const parts = g.parts.map((q) => {
      const kept = q.features.flatMap((feature, i) => standing({ feature, values: q.values?.[i] }, part, named ? seen : [...seen, e]));
      return { features: kept.map((k) => k.feature), values: kept.map((k) => k.values) };
    });
    return [{ feature: ARRANGE_FEATURE, values: groupValues({ ...g, parts }) }];
  };
  const lanes = p.voicings.map((v, at): RigLane => {
    const named = eventsOfVoicing(v);
    if (named.length > FEATURES_MOST) problems.add(`${v.part} names ${named.length} processors of events: the first ${FEATURES_MOST} play`);
    const all = [
      ...own.map((feature, i) => ({ feature, values: p.eventValues?.[i] })),
      ...named.slice(0, FEATURES_MOST).map((feature, i) => ({ feature, values: v.eventValues?.[i] })),
    ];
    const stood = all.map((x) => standing(x, v.part));
    const kept = stood.flat();
    // (those before its part is split over its voices, where some of its own come after)
    const splitAfter = v.splitAfter === undefined ? undefined : stood.slice(0, own.length + v.splitAfter).flat().length;
    const events = kept.map((x) => x.feature);
    const values = kept.map((x) => x.values);
    const audio = [...(v.audio ?? [])];
    return { at, part: v.part, events, values, ...(splitAfter !== undefined ? { splitAfter } : {}), to: v.to, audio };
  });
  return { lanes, problems: [...problems] };
}

/** A part's event processors, as its lane shows them: its first voicing's (every voicing of a part shares them on the stage). */
export const eventsOfPart = (p: Performance, part: string): readonly string[] => {
  const v = p.voicings.find((x) => x.part === part);
  return v ? eventsOfVoicing(v) : [];
};

/**
 * The performance with a part's event processors set (decision 185, step 4): on every voicing of the part, the first as
 * its `through`, all of them as its `events` where there are several; at most 3, a name twice kept once.
 */
export function withEvents(p: Performance, part: string, events: readonly string[]): Performance {
  const list = [...new Set(events)].slice(0, FEATURES_MOST);
  return {
    ...p,
    voicings: p.voicings.map((v): Voicing => {
      if (v.part !== part) return v;
      const { through: _, events: __, eventValues: was, splitAfter: ___, ...rest } = v;
      // (each feature's values kept with it, by its place where it was)
      const before = eventsOfVoicing(v);
      const values = list.map((e) => was?.[before.indexOf(e)]);
      return {
        ...rest,
        ...(list.length ? { through: list[0]! } : {}),
        ...(list.length > 1 ? { events: list } : {}),
        ...(values.some((x) => x) ? { eventValues: values } : {}),
      };
    }),
  };
}
