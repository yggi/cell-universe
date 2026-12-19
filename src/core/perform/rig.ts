/**
 * A play's rig (decision 185, step 3): what `perform` runs, resolved before it starts: a lane a voice, each its part, its
 * event processors in order, its instrument, its audio processors; and what stands in a lane's way said once, so the
 * runner plays what it can and names the rest. A score's part runs through every event processor of its chain in turn,
 * each over the notes the one before gave (decision 183's three, played here for the first time on a score's part, not
 * only the first); its audio processors are kept and said, not played, until step 7. Pure.
 */
import { STAGE_MOST, engineOfStage, type StageValues } from '../format/play';
import { eventEngineOf } from '../events/processors';
import type { Performance, Voicing } from './performance';

/** A lane of the rig: one voicing, by its place among the performance's. */
export interface RigLane {
  readonly at: number;
  readonly part: string;
  /** Its event processors, in order, those that can run: the play's own first, then the part's (decision 186). */
  readonly events: readonly string[];
  /** Each one's values where it is used, by place among `events`. */
  readonly values: readonly (StageValues | undefined)[];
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

/** What the rig is told of the library: a page's title where it has it, and whether it is a processor of events (an engine's stage it knows itself). */
export interface RigKnows {
  readonly title: (page: string) => string | undefined;
  readonly isEvents: (page: string) => boolean;
}

/** A voicing's event processors in order: its `events` where it has several, else its `through`. */
export const eventsOfVoicing = (v: Voicing): readonly string[] => (v.events?.length ? v.events : v.through ? [v.through] : []);

/**
 * A performance's rig: each voicing a lane, the play's own event stages run first on each (decision 186), then its own,
 * each checked, what can't run said and left out.
 */
export function rigOf(p: Performance, knows: RigKnows): Rig {
  const problems = new Set<string>();
  const own = (p.events ?? []).slice(0, STAGE_MOST);
  if ((p.events ?? []).length > STAGE_MOST) problems.add(`the play names ${p.events!.length} processors of events of its own: the first ${STAGE_MOST} play`);
  const title = (e: string) => {
    const engine = engineOfStage(e);
    return engine === undefined ? knows.title(e) : eventEngineOf(engine)?.label;
  };
  const lanes = p.voicings.map((v, at): RigLane => {
    const named = eventsOfVoicing(v);
    if (named.length > STAGE_MOST) problems.add(`${v.part} names ${named.length} processors of events: the first ${STAGE_MOST} play`);
    const all = [...own.map((stage, i) => ({ stage, values: p.eventValues?.[i] })), ...named.slice(0, STAGE_MOST).map((stage, i) => ({ stage, values: v.eventValues?.[i] }))];
    const kept = all.filter(({ stage: e }) => {
      const t = title(e);
      if (t === undefined)
        return void problems.add(`${engineOfStage(e) !== undefined ? `No engine ${engineOfStage(e)} here` : `${e} is not in the library`}: ${v.part} plays without it`);
      if (engineOfStage(e) === undefined && !knows.isEvents(e)) return void problems.add(`${t} is no processor of events: ${v.part} plays without it`);
      return true;
    });
    const events = kept.map((x) => x.stage);
    const values = kept.map((x) => x.values);
    const audio = [...(v.audio ?? [])];
    if (audio.length) problems.add(`${audio.map((a) => knows.title(a) ?? a).join(', ')}: a part's processors of audio are kept, not played yet`);
    return { at, part: v.part, events, values, to: v.to, audio };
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
  const list = [...new Set(events)].slice(0, STAGE_MOST);
  return {
    ...p,
    voicings: p.voicings.map((v): Voicing => {
      if (v.part !== part) return v;
      const { through: _, events: __, eventValues: was, ...rest } = v;
      // (each stage's values kept with it, by its place where it was)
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
