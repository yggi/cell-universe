// Where what is picked goes (decision 191): a scope is the slots an add may fill, each taking some kinds and saying what
// would fit it best. The play's scope is every slot of a play (a part's voice, its events, its sound, every part's
// events, the master, a score laid over, an audio part); a field's is one of them; everywhere is going to a page.
// Only what cannot work at all is left out (an audio processor in a slot of events, a processor already on that chain):
// what fits better is said by ranking, never by hiding (the owner's ask of 2026-12-21).
import type { ScorePart } from '../midi/parts';
import type { Performance } from '../perform/performance';
import { ARRANGE_FEATURE, MERGE_FEATURE } from '../events/arrange';
import { audioPartsOf } from '../perform/audio-parts';
import { mixEffectsOf } from '../perform/mix-effects';
import { mixGroupsOf } from '../perform/mix-groups';
import { EFFECTS_MOST, FEATURES_MOST } from '../format/play';
import { liveInputsOf, livePartsOf, partInputsOf } from '../perform/live-parts';
import { eventsOfPart } from '../perform/rig';
import { CANDIDATE_KINDS, type Candidate, type CandidateKind } from './candidates';

export interface ScopeSlot {
  /** As `slotsFor` names them (`voice:<part>`, `events:<part>`, `events:every`, `audio:<part>`, `audio:main`), and `over`, `audio-part`, `go`. */
  readonly id: string;
  readonly label: string;
  readonly kinds: readonly CandidateKind[];
  /** Words a candidate fitting it is named or tagged by: the part's name, its role (`bass`, `lead`, `drums`). */
  readonly words?: readonly string[];
  /** The part's own tags (a part of cells' says them). */
  readonly tags?: readonly string[];
  /** A part of drums (true), of pitches (false). */
  readonly drums?: boolean;
  /** The ids already in it, which it does not take twice. */
  readonly has?: readonly string[];
  /** The only ids it takes, where not every one of its kinds can work there (a part of drums' processors of events). */
  readonly only?: readonly string[];
  /** Always a candidate's first place where it takes it, however well another fits (going to it, on Ctrl K). */
  readonly lead?: boolean;
}

export interface Scope {
  readonly id: string;
  /** Its chip's words: `The play`, `Channel 2 › Events`, `Everywhere`. */
  readonly label: string;
  readonly slots: readonly ScopeSlot[];
  /** The scope one step wider, its chip's ✕ (a field → the play → everywhere). */
  readonly wider?: Scope;
}

/** A slot's kind of place, by its id's first word (`voice`, `events`, `audio`): what recent use is kept by. */
export const placeKind = (slot: string): string => slot.split(':')[0]!;

/** Everywhere: every kind, to go to. */
export const EVERYWHERE: Scope = { id: 'everywhere', label: 'Everywhere', slots: [{ id: 'go', label: 'Go to it', kinds: CANDIDATE_KINDS.map((k) => k.kind), lead: true }] };

/** One slot of a wider scope as a scope of its own (a field's "+"). */
export const fieldScope = (slot: ScopeSlot, wider: Scope, label = slot.label): Scope => ({ id: slot.id, label, slots: [slot], wider });

/** The slots a candidate may go to in a scope: of its kind, it not already there, one the slot can take. */
export const slotsTaking = (c: Candidate, scope: Scope): ScopeSlot[] =>
  scope.slots.filter((s) => s.kinds.includes(c.kind) && !(s.has ?? []).includes(c.as ?? c.id) && (!s.only || s.only.includes(c.id)));

/** Words a part is known by: its role from its range or drums (below E3 a bass, from C4 a lead or keys, between a pad), and the words of its name. */
export function partWords(part: ScorePart): string[] {
  const role = part.drums ? ['drums', 'kit', 'percussion'] : part.range[1] < 52 ? ['bass'] : part.range[0] >= 60 ? ['lead', 'keys'] : ['pad', 'keys', 'chords'];
  const own = part.label
    .toLowerCase()
    .split(/[^\p{L}]+/u)
    .filter((w) => w.length >= 3 && !['channel', 'track', 'part'].includes(w));
  return [...new Set([...role, ...own])];
}

/** A part of the score as an input of a live part (decision 202): its candidate's id. */
export const scoreInputId = (part: string): string => `part:${part}`;
export const partOfInput = (id: string): string | undefined => (id.startsWith('part:') ? id.slice(5) : undefined);

/** A play's processors on one chain at most this many (as `slotsFor`). */
const CHAIN_MOST = 8;

/**
 * Every slot of a play, in the play's order: each part's voice, every part's events, each part's events (a drum part's
 * only what splits and joins notes) and its sound, a live part's events, an audio part's sound, the master, a score laid over, each part's inputs (decision 202), an event part, an audio part, its output. `tags` gives a part's own tags where its score says them.
 */
export function playScope(p: Performance, parts: readonly ScorePart[], tags: Readonly<Record<string, readonly string[]>> = {}): Scope {
  const voiced = parts.filter((x) => p.voicings.some((v) => v.part === x.id));
  const about = (x: ScorePart) => ({ words: partWords(x), drums: x.drums, ...(tags[x.id]?.length ? { tags: tags[x.id]! } : {}) });
  const full = (on: readonly string[]) => on.length >= CHAIN_MOST;
  const scored = parts.map((x) => scoreInputId(x.id));
  const slots: ScopeSlot[] = [
    ...voiced.map((x) => ({
      id: `voice:${x.id}`,
      label: `${x.label} › Voice`,
      kinds: ['voice'] as const,
      ...about(x),
      has: p.voicings.filter((v) => v.part === x.id).map((v) => v.to),
    })),
    ...(full(p.events ?? []) ? [] : [{ id: 'events:every', label: 'Every part › Events', kinds: ['events'] as const, has: p.events ?? [] }]),
    ...voiced
      .filter((x) => !full(eventsOfPart(p, x.id)))
      .map((x) => ({
        id: `events:${x.id}`,
        label: `${x.label} › Events`,
        kinds: ['events'] as const,
        ...about(x),
        has: eventsOfPart(p, x.id),
        ...(x.drums ? { only: [ARRANGE_FEATURE, MERGE_FEATURE] } : {}),
      })),
    ...voiced.flatMap((x) => {
      const on = p.voicings.find((v) => v.part === x.id)?.audio ?? [];
      return full(on) ? [] : [{ id: `audio:${x.id}`, label: `${x.label} › Audio`, kinds: ['audio'] as const, ...about(x), has: on }];
    }),
    ...livePartsOf(p).flatMap((x) => {
      const on = x.chain?.events ?? [];
      return full(on) ? [] : [{ id: `events-of:${x.name}`, label: `${x.name} › Events`, kinds: ['events'] as const, has: on }];
    }),
    ...audioPartsOf(p).flatMap((a) => (full(a.features) ? [] : [{ id: `audio-of:${a.name}`, label: `${a.name} › Audio`, kinds: ['audio'] as const, has: a.features }])),
    ...mixGroupsOf(p).flatMap((g) =>
      g.audio.length >= FEATURES_MOST ? [] : [{ id: `audio:group:${g.name}`, label: `${g.name} › Audio`, kinds: ['audio'] as const, words: ['bus', 'group'], has: g.audio }],
    ),
    ...mixEffectsOf(p).flatMap((e) =>
      e.audio.length >= FEATURES_MOST ? [] : [{ id: `audio:effect:${e.name}`, label: `${e.name} › Audio`, kinds: ['audio'] as const, words: ['send', 'shared'], has: e.audio }],
    ),
    ...(mixEffectsOf(p).length < EFFECTS_MOST ? [{ id: 'effect', label: 'A shared effect', kinds: ['audio'] as const, words: ['echo', 'reverb', 'delay'] }] : []),
    ...(full(p.mix?.main ?? []) ? [] : [{ id: 'audio:main', label: 'Master › Audio', kinds: ['audio'] as const, has: p.mix?.main ?? [] }]),
    { id: 'over', label: 'A score laid over', kinds: ['score'] },
    ...voiced.map((x) => ({
      id: `input:${x.id}`,
      label: `${x.label} › Input`,
      kinds: ['input'] as const,
      has: [...scored, ...partInputsOf(p, x.id).map((i) => i.from)],
    })),
    ...livePartsOf(p).map((x) => ({
      id: `input-of:${x.name}`,
      label: `${x.name} › Input`,
      kinds: ['input'] as const,
      has: liveInputsOf(p, x.name!).map((i) => i.from),
    })),
    { id: 'event-part', label: 'An event part', kinds: ['input'], has: scored },
    { id: 'audio-part', label: 'An audio part', kinds: ['recording'] },
    { id: 'output', label: 'Its output', kinds: ['output'], has: p.outputs ?? [] },
  ];
  return { id: 'play', label: 'The play', slots, wider: EVERYWHERE };
}
