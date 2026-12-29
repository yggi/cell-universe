/**
 * Crossover and its Mixer (decision 193 step 6): a group of sound, which is a split, its parts and a join, standing where
 * one processor of audio does. Crossover splits the sound that reaches it into parts (bands of frequency, its middle and
 * its sides, its left and its right, or a copy to each), every part goes through processors of its own, and a Mixer makes
 * them one again, each part a strip on it. With no processors and its strips as they start, what comes out is what came
 * in, but for copies, which add up.
 *
 * On a chain it is a feature of the engine `crossover`, its parts among its values under `GROUP_KEY`, as Arrange's are
 * (`../events/arrange.ts`); `../format/play.ts` reads and writes it as `split`, `parts` and `join`. What plays it is
 * `../../web/crossover.ts`. Pure.
 */
import {
  GROUP_KEY,
  LAYERS_LEAST,
  LAYERS_MOST,
  FEATURES_MOST,
  engineOfFeature,
  engineFeature,
  chainFeaturesOf,
  featuresYaml,
  stripSet,
  type FeatureValues,
  type ChainFeatures,
  type Strip,
} from '../format/play';
import type { YamlValue } from '../format/yaml';

export const CROSSOVER_FEATURE = engineFeature('crossover');
/**
 * What a "+" offers a Mixer by, no feature of its own: a Mixer never stands without what splits its sound (decision 193 §4),
 * so one added is a Crossover that gives a copy to each part, the sound beside itself.
 */
export const MIXER_PICK = engineFeature('mixer');

/** What Crossover tells sound apart by. */
export const CROSSOVER_BY = ['frequency', 'sides', 'channels', 'copy'] as const;
export type CrossoverBy = (typeof CROSSOVER_BY)[number];

/** The most parts each way of splitting makes: bands as many as were measured to sum flat, a middle and sides, a left and a right. */
export const CROSSOVER_MOST: Readonly<Record<CrossoverBy, number>> = { frequency: 4, sides: 2, channels: 2, copy: LAYERS_MOST };

/** The lowest and highest frequency two bands may part at, Hz, and the least one stands above another (a third of an octave). */
export const EDGE_LOW = 40;
export const EDGE_HIGH = 16000;
export const EDGE_APART = 2 ** (1 / 3);

/** One part: its processors of audio in order, with their values, and its strip on the group's Mixer. */
export type SoundPart = ChainFeatures & Omit<Strip, 'part'>;

export interface SoundGroup {
  readonly by: CrossoverBy;
  /** By frequency: where each band but the first begins, Hz, rising, one fewer than the parts. */
  readonly at: readonly number[];
  readonly parts: readonly SoundPart[];
}

const isMap = (v: unknown): v is { readonly [key: string]: YamlValue } => !!v && typeof v === 'object' && !Array.isArray(v);
const linkOf = (text: string): string | undefined => /^\[\[([^\]|]+)\]\]$/.exec(text)?.[1];

/** Whether a feature of audio is one that plays: a page's (a processor's, a device's), or a Crossover; any other engine is passed by. */
export const isAudioFeature = (feature: string): boolean => engineOfFeature(feature) === undefined || feature === CROSSOVER_FEATURE;

/**
 * Edges for `parts` bands from those given: within bounds, rising, each a third of an octave above the last at least; those
 * missing put at 200 Hz, then 2.5 kHz, else halfway (in octaves) across the top band, or the widest where that has no room.
 */
export function bandEdges(given: readonly number[], parts: number): number[] {
  const out: number[] = [];
  const clear = (x: number) => out.every((e) => Math.max(e / x, x / e) >= EDGE_APART - 1e-3);
  const add = (x: number) => (out.push(Math.round(x)), out.sort((a, b) => a - b));
  for (const x of given) if (out.length < parts - 1 && Number.isFinite(x) && x >= EDGE_LOW && x <= EDGE_HIGH && clear(x)) add(x);
  while (out.length < parts - 1) {
    const usual = [200, 2500].find((x) => clear(x) && !(out.length && x < out.at(-1)!));
    if (usual !== undefined) {
      add(usual);
      continue;
    }
    // (the top band halved while there is room, so the bands there are keep their places)
    const top = Math.sqrt((out.at(-1) ?? EDGE_LOW) * EDGE_HIGH);
    if (clear(top)) {
      add(top);
      continue;
    }
    const all = [EDGE_LOW, ...out, EDGE_HIGH];
    const wide = all.slice(1).reduce((best, x, i) => (x / all[i]! > all[best + 1]! / all[best]! ? i : best), 0);
    add(Math.sqrt(all[wide]! * all[wide + 1]!));
  }
  return out;
}

/** A group from its feature's values: two parts at least, whatever they say, and no more than its way of splitting makes. */
export function soundGroupOf(values: FeatureValues | undefined): SoundGroup {
  const held = values?.[GROUP_KEY];
  const written = isMap(held) && Array.isArray(held.parts) ? held.parts : [];
  const by = CROSSOVER_BY.find((x) => x === values?.by) ?? 'frequency';
  const parts = written.slice(0, CROSSOVER_MOST[by]).map((p): SoundPart => (isMap(p) ? { ...chainFeaturesOf(p.audio, linkOf), ...stripSet(p) } : { features: [] }));
  while (parts.length < LAYERS_LEAST) parts.push({ features: [] });
  const at = values?.at;
  return { by, at: bandEdges(Array.isArray(at) ? at.filter((x): x is number => typeof x === 'number') : typeof at === 'number' ? [at] : [], parts.length), parts };
}

/** A group as its feature's values, what a chain keeps: `values`' other keys kept. */
export function soundGroupValues(g: SoundGroup, values?: FeatureValues): FeatureValues {
  const { by: _, at: __, ...rest } = values ?? {};
  return {
    ...rest,
    by: g.by,
    ...(g.by === 'frequency' ? { at: [...g.at] } : {}),
    [GROUP_KEY]: {
      parts: g.parts.map(({ features, values: set, ...strip }): YamlValue => ({ ...strip, ...(features.length ? { audio: featuresYaml(features, set) } : {}) })),
      join: {},
    },
  };
}

/** A new group: two bands parting at 200 Hz, with no processors. */
export const newSoundGroup = (): SoundGroup => soundGroupOf(undefined);

/** A new Mixer: the sound beside a copy of itself, with no processors. */
export const newMixer = (): SoundGroup => soundGroupOf({ by: 'copy' });

/** What a group goes by: a Mixer where each part is a copy, since its split does nothing then; else a Crossover. */
export const soundGroupTitle = (g: SoundGroup): string => (g.by === 'copy' ? 'Mixer' : 'Crossover');

/** The engines a group's own page is of (decision 193): `crossover`, its split among its `parameters`, or `mixer`, whose split is a copy. */
export const isSoundEngine = (engine: string | undefined): boolean => engine === 'crossover' || engine === 'mixer';

/** A group on a page of its own: its split's values its `parameters`, its `parts` beside them. */
export const soundGroupOfPage = (engine: string | undefined, meta: Readonly<Record<string, YamlValue>>): SoundGroup =>
  soundGroupOf({
    ...(isMap(meta.parameters) ? meta.parameters : {}),
    ...(engine === 'mixer' ? { by: 'copy' } : {}),
    [GROUP_KEY]: { parts: Array.isArray(meta.parts) ? meta.parts : [] },
  });

/** A group as a page of its own keeps it: a Mixer's its `parts` alone, a Crossover's its `parameters`, `parts` and `join`. */
export function soundGroupPage(g: SoundGroup): Readonly<Record<'engine' | 'parameters' | 'parts' | 'join', YamlValue | undefined>> {
  const { [GROUP_KEY]: held, ...parameters } = soundGroupValues(g);
  const { parts } = held as { readonly parts: YamlValue };
  return g.by === 'copy' ? { engine: 'mixer', parameters: undefined, parts, join: undefined } : { engine: 'crossover', parameters, parts, join: { engine: 'mixer' } };
}

/** The group that what is picked puts on a chain: a new Crossover or Mixer, or a page's own as it stands; undefined where it is none. */
export const soundGroupPicked = (id: string, page?: { readonly engine?: string | undefined; readonly meta: Readonly<Record<string, YamlValue>> }): SoundGroup | undefined =>
  id === CROSSOVER_FEATURE ? newSoundGroup() : id === MIXER_PICK ? newMixer() : page && isSoundEngine(page.engine) ? soundGroupOfPage(page.engine, page.meta) : undefined;

/** Whether a group may be split another way with the parts it has. */
export const canSplitBy = (g: SoundGroup, by: CrossoverBy): boolean => g.parts.length <= CROSSOVER_MOST[by];

/** A group split another way, its parts kept; as it was where it has more than that way makes. */
export const soundGroupBy = (g: SoundGroup, by: CrossoverBy): SoundGroup => (canSplitBy(g, by) ? { ...g, by, at: bandEdges(g.at, g.parts.length) } : g);

/** A part more, the highest band; as many as its way of splitting makes at most. */
export function withBand(g: SoundGroup): SoundGroup {
  if (g.parts.length >= CROSSOVER_MOST[g.by]) return g;
  const parts = [...g.parts, { features: [] }];
  return { ...g, parts, at: bandEdges(g.at, parts.length) };
}

/** A part taken off, its band its neighbour's; two are left at least. */
export function withoutBand(g: SoundGroup, i: number): SoundGroup {
  if (g.parts.length <= LAYERS_LEAST) return g;
  return { ...g, parts: g.parts.filter((_, k) => k !== i), at: g.at.filter((_, k) => k !== Math.max(0, i - 1)) };
}

/** An edge moved, kept a third of an octave from its neighbours. */
export const withBandEdge = (g: SoundGroup, i: number, hz: number): SoundGroup => ({
  ...g,
  at: g.at.map((e, k) => {
    if (k !== i) return e;
    const lo = i ? g.at[i - 1]! * EDGE_APART : EDGE_LOW;
    const hi = i + 1 < g.at.length ? g.at[i + 1]! / EDGE_APART : EDGE_HIGH;
    return Math.round(Math.max(lo, Math.min(hi, hz)));
  }),
});

/** A part's strip changed. */
export const withBandStrip = (g: SoundGroup, i: number, change: Partial<Omit<Strip, 'part'>>): SoundGroup => ({
  ...g,
  parts: g.parts.map((p, k) => {
    if (k !== i) return p;
    const { mute, solo, ...rest } = { ...p, ...change };
    return { ...rest, ...(mute ? { mute } : {}), ...(solo ? { solo } : {}) };
  }),
});

/** A part's processors set, at most 3, its strip kept. */
export function withBandFeatures(g: SoundGroup, part: number, features: readonly string[], values: readonly (FeatureValues | undefined)[] = []): SoundGroup {
  const kept = features.slice(0, FEATURES_MOST);
  const mine = kept.map((_, i) => values[i]);
  return {
    ...g,
    parts: g.parts.map((p, i) => {
      if (i !== part) return p;
      const { values: _, ...rest } = p;
      return { ...rest, features: kept, ...(mine.some((x) => x) ? { values: mine } : {}) };
    }),
  };
}

/** How loud each part is on the group's Mixer, 0 to 1: none where it is muted, or another is soloed and it isn't. */
export function bandGains(g: SoundGroup): number[] {
  const solo = g.parts.some((p) => p.solo);
  return g.parts.map((p) => (p.mute || (solo && !p.solo) ? 0 : (p.level ?? 1)));
}

/**
 * What of a group can't change as it plays, as words to compare: how it is split, into how many parts, each through which
 * processors. Its edges, its strips and its processors' values are moved on it; a device's program is sent only as it
 * starts, so one that changed plays it again.
 */
export const splitShape = (g: SoundGroup): string => JSON.stringify([g.by, g.parts.map((p) => soundShape(p.features, p.values))]);

/** The same of a chain of audio: its features, a Crossover's own shape with it. */
export const soundShape = (features: readonly string[], values?: readonly (FeatureValues | undefined)[]): YamlValue[] =>
  features.map((s, n) => (s === CROSSOVER_FEATURE ? [s, splitShape(soundGroupOf(values?.[n]))] : [s, values?.[n]?.program ?? null]));

/** Whether one group can become the other as it plays. */
export const sameSplit = (a: SoundGroup, b: SoundGroup): boolean => splitShape(a) === splitShape(b);

/** Every page a group names, those of the groups within it too. */
export const pagesOfSound = (g: SoundGroup): string[] =>
  g.parts.flatMap((p) => p.features.flatMap((s, i) => (s === CROSSOVER_FEATURE ? pagesOfSound(soundGroupOf(p.values?.[i])) : engineOfFeature(s) !== undefined ? [] : [s])));

/** A frequency in words: `200 Hz`, `2.5 kHz`. */
export const hertz = (hz: number): string => (Math.round(hz) < 1000 ? `${Math.round(hz)} Hz` : `${Number((hz / 1000).toFixed(hz < 9950 ? 1 : 0))} kHz`);

/** What a part of a group is, in a word or two: `low`, `mid`, `high`, `sides`, `left`, `copy 2`. */
export function bandWords(g: SoundGroup, i: number): string {
  if (g.by === 'sides') return i ? 'sides' : 'middle';
  if (g.by === 'channels') return i ? 'right' : 'left';
  if (g.by === 'copy') return `copy ${i + 1}`;
  const names = { 2: ['low', 'high'], 3: ['low', 'mid', 'high'], 4: ['low', 'low mid', 'high mid', 'high'] }[g.parts.length];
  return names?.[i] ?? `band ${i + 1}`;
}

/** What a group does, in words, for its card and its node: `low · mid · high`, `into 3 copies`. */
export const soundGroupWords = (g: SoundGroup): string => (g.by === 'copy' ? `into ${g.parts.length} copies` : g.parts.map((_, i) => bandWords(g, i)).join(' · '));

/** Where a frequency stands on the axis its face draws, 0 to 1 over `low` to `high` Hz in octaves, and back. */
export const AXIS_LOW = 27.5;
export const AXIS_HIGH = 20000;
export const axisAt = (hz: number): number => Math.log(hz / AXIS_LOW) / Math.log(AXIS_HIGH / AXIS_LOW);
export const axisHertz = (x: number): number => AXIS_LOW * (AXIS_HIGH / AXIS_LOW) ** x;
