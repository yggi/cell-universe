/**
 * A play's parts mixed in groups (decision 193 step 5): a drum bus, its parts' strips into processors of audio of its own,
 * then a strip of its own into the group it stands in or the play's mixer. Kept in the mix by names, so a part's own
 * chain and strip stay as they were as it goes in and out. A group of fewer than two is none: its part goes back to the
 * mix the group stood in. Pure.
 */
import { CROSSOVER_FEATURE, soundGroupOf, splitShape } from '../audio/crossover';
import { CHAIN_NAME_MOST, LAYERS_DEEP, LAYERS_MOST, mixSays, soundEffects, soundGroups, soundSends, type MixGroup, type PlayMix, type FeatureValues } from '../format/play';
import type { Performance } from './performance';

export const mixGroupsOf = (p: Performance): readonly MixGroup[] => p.mix?.groups ?? [];

/** The groups a part, or a group, stands in, by its name in the mix: the nearest first. */
export function groupsAround(groups: readonly MixGroup[], name: string): MixGroup[] {
  const out: MixGroup[] = [];
  for (let at = groups.find((g) => g.parts.includes(name)); at && !out.includes(at); at = groups.find((g) => g.parts.includes(at!.name))) out.push(at);
  return out;
}

/** Every part in a group, those of the groups within it too. */
export const partsInGroup = (groups: readonly MixGroup[], g: MixGroup): string[] =>
  g.parts.flatMap((x) => {
    const inner = groups.find((y) => y.name === x);
    return inner ? partsInGroup(groups, inner) : [x];
  });

/** How many groups stand in one another down from a group, itself counted: 1 for one of parts alone. */
export const groupHigh = (groups: readonly MixGroup[], g: MixGroup): number =>
  1 + Math.max(0, ...g.parts.flatMap((x) => groups.filter((y) => y.name === x).map((y) => groupHigh(groups, y))));

/** The groups from those of parts alone outwards: each after every one it holds. */
export const groupsInward = (groups: readonly MixGroup[]): MixGroup[] => [...groups].sort((a, b) => groupHigh(groups, a) - groupHigh(groups, b));

/** The performance with its mix set, its other settings kept; a mix that says nothing left out. */
export function withMix(p: Performance, change: Partial<PlayMix>): Performance {
  const { mix: was, ...rest } = p;
  const { groups, effects: given, mainValues, ...mix } = { strips: [], main: [], ...was, ...change };
  // (what a strip sends to an effect that is gone goes with it, and the strip where that was all it said)
  const effects = soundEffects(given ?? []);
  const strips = soundSends(mix.strips, effects).filter((s, i) => !mix.strips[i]!.sends || Object.keys(s).length > 1);
  const next: PlayMix = {
    ...mix,
    strips,
    ...(mainValues?.some((x) => x) ? { mainValues } : {}),
    ...(groups?.length ? { groups } : {}),
    ...(effects.length ? { effects } : {}),
  };
  return mixSays(next) ? { ...rest, mix: next } : rest;
}

const withGroups = (p: Performance, groups: readonly MixGroup[]) => withMix(p, { groups: soundGroups(groups) });

/** A name no group and no part of `names` has: `base`, then `base 2`. */
function freeName(p: Performance, names: readonly string[], base: string): string {
  const taken = new Set([...mixGroupsOf(p).map((g) => g.name), ...names]);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** Whether a part or a group may go into a group: not itself nor one within it, with room, no deeper than groups go. */
export function groupTakes(p: Performance, group: string, name: string): boolean {
  const groups = mixGroupsOf(p);
  const g = groups.find((x) => x.name === group);
  if (!g || g.parts.includes(name) || g.parts.length >= LAYERS_MOST) return false;
  const around = [g, ...groupsAround(groups, group)];
  const inner = groups.find((x) => x.name === name);
  return !around.some((x) => x.name === name) && around.length + (inner ? groupHigh(groups, inner) : 0) <= LAYERS_DEEP;
}

/** A part or a group put into a group, or out into the play's mixer (undefined). */
export function putInGroup(p: Performance, name: string, group: string | undefined): Performance {
  if (group !== undefined && !groupTakes(p, group, name)) return p;
  const out = mixGroupsOf(p).map((g) => ({ ...g, parts: g.parts.filter((x) => x !== name) }));
  return withGroups(
    p,
    out.map((g) => (g.name === group ? { ...g, parts: [...g.parts, name] } : g)),
  );
}

/** Whether two may be a new group: they stand in the same one, or in none. */
export const canGroup = (p: Performance, a: string, b: string): boolean => {
  const groups = mixGroupsOf(p);
  const [x, y] = [groupsAround(groups, a), groupsAround(groups, b)];
  const high = (n: string) => Math.max(0, ...groups.filter((g) => g.name === n).map((g) => groupHigh(groups, g)));
  return a !== b && x[0]?.name === y[0]?.name && x.length + 1 + Math.max(high(a), high(b)) <= LAYERS_DEEP;
};

/** A new group of two that stand together, where they stood; `names` those of the play's parts, which it can't be called. */
export function groupTogether(p: Performance, a: string, b: string, names: readonly string[], base = 'Group'): Performance {
  if (!canGroup(p, a, b)) return p;
  const name = freeName(p, names, base);
  const groups = mixGroupsOf(p);
  // (alone together in one: they leave it for the new one, so the one around would hold that alone; it takes its place)
  const around = groups.find((g) => g.parts.includes(a));
  if (around?.parts.length === 2) return p;
  const kept = groups.map((g) => (g === around ? { ...g, parts: g.parts.flatMap((x) => (x === a ? [name] : x === b ? [] : [x])) } : g));
  return withGroups(p, [...kept, { name, parts: [a, b], audio: [] }]);
}

/** A group taken away, its parts back in the mix it stood in. */
export function withoutGroup(p: Performance, name: string): Performance {
  const g = mixGroupsOf(p).find((x) => x.name === name);
  if (!g) return p;
  const rest = mixGroupsOf(p).filter((x) => x !== g);
  return withGroups(
    p,
    rest.map((x) => ({ ...x, parts: x.parts.flatMap((y) => (y === name ? g.parts : [y])) })),
  );
}

/** A group's strip moved. */
export const withGroupStrip = (p: Performance, name: string, change: Partial<Pick<MixGroup, 'level' | 'pan' | 'mute' | 'solo'>>): Performance =>
  withGroups(
    p,
    mixGroupsOf(p).map((g): MixGroup => {
      if (g.name !== name) return g;
      const { level = 1, pan = 0, mute, solo, ...rest } = { ...g, ...change };
      const at = (x: number, lo: number) => Math.round(Math.max(lo, Math.min(1, x)) * 1000) / 1000;
      return {
        ...rest,
        ...(at(level, 0) !== 1 ? { level: at(level, 0) } : {}),
        ...(at(pan, -1) ? { pan: at(pan, -1) } : {}),
        ...(mute ? { mute } : {}),
        ...(solo ? { solo } : {}),
      };
    }),
  );

/** A group's processors of audio set anew, their values kept where a feature stays, or as given. */
export const withGroupAudio = (p: Performance, name: string, audio: readonly string[], values?: readonly (FeatureValues | undefined)[]): Performance =>
  withGroups(
    p,
    mixGroupsOf(p).map((g): MixGroup => {
      if (g.name !== name) return g;
      const { audio: was, audioValues, ...rest } = g;
      const kept = values ?? audio.map((a) => audioValues?.[was.indexOf(a)]);
      return { ...rest, audio: [...audio], ...(kept.some((x) => x) ? { audioValues: [...kept] } : {}) };
    }),
  );

/** A group called otherwise; as it was where the name is another's or none. */
export function renameGroup(p: Performance, from: string, to: string, names: readonly string[]): Performance {
  const name = to.trim().slice(0, CHAIN_NAME_MOST);
  if (!name || name === from || names.includes(name) || mixGroupsOf(p).some((g) => g.name === name)) return p;
  return withGroups(
    p,
    mixGroupsOf(p).map((g) => ({ ...g, name: g.name === from ? name : g.name, parts: g.parts.map((x) => (x === from ? name : x)) })),
  );
}

/** Parts in order, each group's brought together where the first of them stands: a group is drawn as one span of columns. */
export function groupedOrder<T>(all: readonly T[], nameOf: (x: T) => string | undefined, groups: readonly MixGroup[]): T[] {
  const place = (xs: readonly T[], within: readonly MixGroup[]): T[] => {
    const out: T[] = [];
    const done = new Set<T>();
    for (const x of xs) {
      if (done.has(x)) continue;
      const name = nameOf(x);
      // (the outermost group it is in, of those not already opened)
      const g =
        name === undefined
          ? undefined
          : groupsAround(groups, name)
              .filter((y) => !within.includes(y))
              .at(-1);
      const mine = g ? new Set(partsInGroup(groups, g)) : undefined;
      const span = g
        ? place(
            xs.filter((y) => !done.has(y) && mine!.has(nameOf(y) ?? '')),
            [...within, g],
          )
        : [x];
      for (const y of span) (out.push(y), done.add(y));
    }
    return out;
  };
  return place(all, []);
}

/**
 * What a change of mix must match to be heard on what plays rather than played again: the groups' parts and processors,
 * the shared effects' and which parts send to each, the main chain's. What each processor is set to is not in it: that is moved on it as it plays.
 */
export const mixShape = (p: Performance): string =>
  JSON.stringify([
    mixGroupsOf(p).map((g) => [g.name, g.parts, splits(g.audio, g.audioValues)]),
    (p.mix?.effects ?? []).map((e) => [e.name, splits(e.audio, e.audioValues), (p.mix?.strips ?? []).flatMap((s) => (s.sends?.[e.name] ? [s.part] : [])).sort()]),
    splits(p.mix?.main ?? [], p.mix?.mainValues),
  ]);
/** A chain's features, a Crossover's parts and their processors with it (step 6). */
const splits = (features: readonly string[], values?: readonly (FeatureValues | undefined)[]) =>
  features.map((s, i) => (s === CROSSOVER_FEATURE ? [s, splitShape(soundGroupOf(values?.[i]))] : s));
