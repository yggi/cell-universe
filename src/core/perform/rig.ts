/**
 * A play's rig (decision 185, step 3): what `perform` runs, resolved before it starts: a lane a voice, each its part, its
 * event processors in order, its instrument, its audio processors; and what stands in a lane's way said once, so the
 * runner plays what it can and names the rest. A score's part runs through every event processor of its chain in turn,
 * each over the notes the one before gave (decision 183's three, played here for the first time on a score's part, not
 * only the first); its audio processors are kept and said, not played, until step 7. Pure.
 */
import { STAGE_MOST } from '../format/play';
import type { Performance, Voicing } from './performance';

/** A lane of the rig: one voicing, by its place among the performance's. */
export interface RigLane {
  readonly at: number;
  readonly part: string;
  /** Its event processors, in order, those that can run. */
  readonly events: readonly string[];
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

/** What the rig is told of the library: a page's title where it has it, and whether it is a processor of events. */
export interface RigKnows {
  readonly title: (page: string) => string | undefined;
  readonly isEvents: (page: string) => boolean;
}

/** A voicing's event processors in order: its `events` where it has several, else its `through`. */
export const eventsOfVoicing = (v: Voicing): readonly string[] => (v.events?.length ? v.events : v.through ? [v.through] : []);

/** A performance's rig: each voicing a lane, its processors checked, what can't run said and left out. */
export function rigOf(p: Performance, knows: RigKnows): Rig {
  const problems = new Set<string>();
  const lanes = p.voicings.map((v, at): RigLane => {
    const named = eventsOfVoicing(v);
    if (named.length > STAGE_MOST) problems.add(`${v.part} names ${named.length} processors of events: the first ${STAGE_MOST} play`);
    const events = named.slice(0, STAGE_MOST).filter((e) => {
      const title = knows.title(e);
      if (title === undefined) return void problems.add(`${e} is not in the library: ${v.part} plays without it`);
      if (!knows.isEvents(e)) return void problems.add(`${title} is no processor of events: ${v.part} plays without it`);
      return true;
    });
    const audio = [...(v.audio ?? [])];
    if (audio.length) problems.add(`${audio.map((a) => knows.title(a) ?? a).join(', ')}: a part's processors of audio are kept, not played yet`);
    return { at, part: v.part, events, to: v.to, audio };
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
      const { through: _, events: __, ...rest } = v;
      return { ...rest, ...(list.length ? { through: list[0]! } : {}), ...(list.length > 1 ? { events: list } : {}) };
    }),
  };
}
