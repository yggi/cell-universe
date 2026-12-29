/**
 * Arrange and Merge (decision 193 step 4): a group of notes, which is a split, its parts and a join, standing where one
 * processor of events does. Arrange splits the notes that reach it into parts (by the key, by the drum, by how hard each
 * is struck, or a copy to each), every part goes through processors of its own, and Merge makes them one again. Every
 * note lands in exactly one part, the last taking what no other names, but for a copy, which every part gets whole.
 *
 * On a chain a group is a feature of the engine `arrange` whose values hold its parts and its join under `GROUP_KEY`
 * (`../format/play.ts` reads and writes it as `split`, `parts` and `join`, format 12), so wherever a feature's values go
 * its group goes too. Pure.
 */
import { GROUP_KEY, LAYERS_LEAST, LAYERS_MOST, FEATURES_MOST, engineFeature, chainFeaturesOf, featuresYaml, type FeatureValues, type ChainFeatures } from '../format/play';
import type { YamlValue } from '../format/yaml';
import type { MidiNote } from '../midi/smf';

/** The features these are, by their engines. */
export const ARRANGE_FEATURE = engineFeature('arrange');
export const MERGE_FEATURE = engineFeature('merge');

/** What Arrange tells notes apart by. */
export const ARRANGE_BY = ['range', 'drum', 'velocity', 'copy'] as const;
export type ArrangeBy = (typeof ARRANGE_BY)[number];

/** Notes on one key at once: struck once, or as often as they come. */
export const MERGE_SAME = ['once', 'both'] as const;
/** What sounds at once: every note, or the newest alone. */
export const MERGE_AT_ONCE = ['all', 'newest'] as const;
export interface MergeRules {
  readonly same: (typeof MERGE_SAME)[number];
  readonly atOnce: (typeof MERGE_AT_ONCE)[number];
}

export interface EventGroup {
  readonly by: ArrangeBy;
  /** By range or velocity: where each part but the first begins, rising, one fewer than the parts. */
  readonly at: readonly number[];
  /** By drum: the keys each part but the last takes. */
  readonly drums: readonly (readonly number[])[];
  /** Each part's own processors, in order, with their values. */
  readonly parts: readonly ChainFeatures[];
  readonly join: MergeRules;
}

const isMap = (v: unknown): v is { readonly [key: string]: YamlValue } => !!v && typeof v === 'object' && !Array.isArray(v);
const oneOf = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d);
const midi = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 127;

/** The page a link names, as `featuresYaml` writes it. */
const linkOf = (text: string): string | undefined => /^\[\[([^\]|]+)\]\]$/.exec(text)?.[1];

/** Merge's rules from its values: a key struck once, every note at once, where they say nothing else. */
export const mergeRulesOf = (values: Readonly<Record<string, unknown>> | undefined): MergeRules => ({
  same: oneOf(values?.same, MERGE_SAME, 'once'),
  atOnce: oneOf(values?.atOnce, MERGE_AT_ONCE, 'all'),
});

/**
 * Edges for `parts` parts from those given: rising, within 1 to 127, one fewer than the parts; those missing put halfway
 * between the last and the top (the middle C, or the middle of the velocities, where none is given).
 */
export function edgesFor(given: readonly number[], parts: number): number[] {
  const out = [...new Set(given.filter((x) => midi(x) && x > 0))].sort((a, b) => a - b).slice(0, parts - 1);
  while (out.length < parts - 1) {
    const last = out.at(-1);
    const next = last === undefined ? 60 : Math.round((last + 128) / 2);
    if (last === undefined || next < 128) out.push(next);
    else {
      // (no room above the last: the widest gap below it halved)
      const all = [0, ...out];
      const i = all.reduce((best, x, k) => (k + 1 < all.length && all[k + 1]! - x > all[best + 1]! - all[best]! ? k : best), 0);
      out.splice(i, 0, Math.round((all[i]! + all[i + 1]!) / 2));
    }
  }
  return out;
}

/** A group from its feature's values (its split's own, its parts and join under `GROUP_KEY`): two parts at least, whatever they say. */
export function groupOf(values: FeatureValues | undefined): EventGroup {
  const held = values?.[GROUP_KEY];
  const own = isMap(held) ? held : {};
  const written = (Array.isArray(own.parts) ? own.parts : []).slice(0, LAYERS_MOST);
  const parts = written.map((p) => chainFeaturesOf(isMap(p) ? p.events : undefined, linkOf));
  while (parts.length < LAYERS_LEAST) parts.push({ features: [] });
  const drums = (Array.isArray(values?.drums) ? values.drums : []).map((d) => (Array.isArray(d) ? d.filter(midi) : midi(d) ? [d] : []));
  return {
    by: oneOf(values?.by, ARRANGE_BY, 'range'),
    at: edgesFor(Array.isArray(values?.at) ? values.at.filter(midi) : midi(values?.at) ? [values.at] : [], parts.length),
    drums: parts.slice(1).map((_, i) => drums[i] ?? []),
    parts,
    join: mergeRulesOf(isMap(own.join) ? own.join : undefined),
  };
}

/** A group as its feature's values, what a chain keeps: `values`' other keys (its place on the front panel) kept. */
export function groupValues(g: EventGroup, values?: FeatureValues): FeatureValues {
  const { by: _, at: __, drums: ___, ...rest } = values ?? {};
  return {
    ...rest,
    by: g.by,
    ...(g.by === 'range' || g.by === 'velocity' ? { at: [...g.at] } : {}),
    ...(g.by === 'drum' ? { drums: g.drums.map((d) => [...d]) } : {}),
    [GROUP_KEY]: {
      parts: g.parts.map((p): YamlValue => (p.features.length ? { events: featuresYaml(p.features, p.values) } : {})),
      join: { ...g.join },
    },
  };
}

/** A group on a page of its own (a processor's, `engine: arrange`): its split's values its `parameters`, its `parts` and `join` beside them. */
export function groupOfPage(meta: Readonly<Record<string, YamlValue>>): EventGroup {
  const join = isMap(meta.join) && isMap(meta.join.values) ? meta.join.values : {};
  return groupOf({ ...(isMap(meta.parameters) ? meta.parameters : {}), [GROUP_KEY]: { parts: Array.isArray(meta.parts) ? meta.parts : [], join } });
}

/** A group as a page of its own keeps it: `parameters`, `parts` and `join`. */
export function groupPage(g: EventGroup): { readonly parameters: YamlValue; readonly parts: YamlValue; readonly join: YamlValue } {
  const { [GROUP_KEY]: held, ...parameters } = groupValues(g);
  const own = held as { readonly parts: YamlValue; readonly join: YamlValue };
  return { parameters, parts: own.parts, join: { engine: 'merge', values: own.join } };
}

/** The part a note lands in; undefined for a copy, which every part gets. */
export function groupPartOf(g: EventGroup, n: Pick<MidiNote, 'key' | 'velocity'>): number | undefined {
  if (g.by === 'copy') return undefined;
  if (g.by === 'drum') {
    const i = g.drums.findIndex((d) => d.includes(n.key));
    return i < 0 ? g.parts.length - 1 : i;
  }
  const x = g.by === 'range' ? n.key : n.velocity;
  return g.at.filter((edge) => x >= edge).length;
}

/** Notes split into a group's parts, each part's in the order they came. */
export function arrangeNotes<N extends Pick<MidiNote, 'key' | 'velocity'>>(g: EventGroup, notes: readonly N[]): N[][] {
  const out: N[][] = g.parts.map(() => []);
  for (const n of notes) {
    const i = groupPartOf(g, n);
    if (i === undefined) out.forEach((p) => p.push(n));
    else out[i]!.push(n);
  }
  return out;
}

/**
 * Parts made one (Merge). A key several strike together is struck once, as long as the longest and as hard as the
 * hardest; struck again while it sounds, the first ends there and the last lasts as long as any (`once`). The newest
 * alone (`newest`): each note ends where the next is struck, the highest of those struck together kept.
 */
export function mergeNotes(parts: readonly (readonly MidiNote[])[], rules: MergeRules): MidiNote[] {
  let notes = parts.flat().sort((a, b) => a.tick - b.tick || a.key - b.key);
  if (rules.same === 'once') {
    const out: MidiNote[] = [];
    // (by channel and key: where the one sounding stands among `out`)
    const last = new Map<string, number>();
    for (const n of notes) {
      const id = `${n.channel}:${n.key}`;
      const at = last.get(id);
      const was = at === undefined ? undefined : out[at]!;
      if (was && was.tick === n.tick) {
        out[at!] = { ...was, velocity: Math.max(was.velocity, n.velocity), ticks: Math.max(was.ticks, n.ticks) };
        continue;
      }
      let ticks = n.ticks;
      if (was && was.tick + was.ticks > n.tick) {
        ticks = Math.max(ticks, was.tick + was.ticks - n.tick);
        out[at!] = { ...was, ticks: n.tick - was.tick };
      }
      last.set(id, out.push({ ...n, ticks }) - 1);
    }
    notes = out;
  }
  if (rules.atOnce === 'newest') {
    const top = notes.filter((n, i) => notes[i + 1]?.tick !== n.tick);
    notes = top.map((n, i) => (i + 1 < top.length ? { ...n, ticks: Math.min(n.ticks, top[i + 1]!.tick - n.tick) } : n));
  }
  return notes;
}

/** Every page a group names, those of the groups within it too. */
export const pagesOfGroup = (g: EventGroup): string[] =>
  g.parts.flatMap((p) => p.features.flatMap((s, i) => (s === ARRANGE_FEATURE ? pagesOfGroup(groupOf(p.values?.[i])) : s.startsWith('engine:') ? [] : [s])));

/** A new group: two parts with no processors, split at middle C, by drum where the part is one of drums. */
export const newGroup = (drums = false): EventGroup => ({
  ...groupOf({ by: drums ? 'drum' : 'range' }),
});

/** A group told apart another way: edges of its own for what it is told apart by. */
export const groupBy = (g: EventGroup, by: ArrangeBy): EventGroup => ({ ...g, by, at: edgesFor(by === 'velocity' ? [80] : [], g.parts.length) });

/** A part more, at the top; at most 8. */
export function withPart(g: EventGroup): EventGroup {
  if (g.parts.length >= LAYERS_MOST) return g;
  const parts = [...g.parts, { features: [] }];
  return { ...g, parts, at: edgesFor(g.at, parts.length), drums: [...g.drums, []] };
}

/** A part taken off, what it took going to its neighbour; two are left at least. */
export function withoutPart(g: EventGroup, i: number): EventGroup {
  if (g.parts.length <= LAYERS_LEAST) return g;
  const parts = g.parts.filter((_, k) => k !== i);
  return { ...g, parts, at: g.at.filter((_, k) => k !== Math.max(0, i - 1)), drums: [...g.drums, []].filter((_, k) => k !== i).slice(0, parts.length - 1) };
}

/** An edge moved, kept between its neighbours. */
export const withEdge = (g: EventGroup, i: number, x: number): EventGroup => ({
  ...g,
  at: g.at.map((e, k) => (k === i ? Math.max((g.at[i - 1] ?? 0) + 1, Math.min((g.at[i + 1] ?? 128) - 1, Math.round(x))) : e)),
});

/** A drum given to a part: taken from any other; the last part's are those none names. */
export const withDrum = (g: EventGroup, key: number, part: number): EventGroup => ({
  ...g,
  drums: g.drums.map((d, i) => (i === part ? [...d.filter((k) => k !== key), key].sort((a, b) => a - b) : d.filter((k) => k !== key))),
});

/** A part's processors set, at most 3. */
export function withPartFeatures(g: EventGroup, part: number, features: readonly string[], values: readonly (FeatureValues | undefined)[] = []): EventGroup {
  const kept = features.slice(0, FEATURES_MOST);
  const mine = kept.map((_, i) => values[i]);
  return { ...g, parts: g.parts.map((p, i) => (i === part ? { features: kept, ...(mine.some((x) => x) ? { values: mine } : {}) } : p)) };
}

/** What a part of a group takes, in words: `below C4`, `C4 to B4`, `C5 and up`, `softer than 80`, `Kick, Snare`, `all of it`. */
export function takesWords(g: EventGroup, i: number, keyName: (key: number) => string, drumName: (key: number) => string): string {
  if (g.by === 'copy') return 'all of it';
  if (g.by === 'drum') return i === g.parts.length - 1 ? 'every other drum' : g.drums[i]!.length ? g.drums[i]!.map(drumName).join(', ') : 'no drum yet';
  const [lo, hi] = [g.at[i - 1], g.at[i]];
  if (g.by === 'velocity') return lo === undefined ? `softer than ${hi}` : hi === undefined ? `${lo} and harder` : `${lo} to ${hi - 1}`;
  return lo === undefined ? `below ${keyName(hi!)}` : hi === undefined ? `${keyName(lo)} and up` : hi - 1 === lo ? keyName(lo) : `${keyName(lo)} to ${keyName(hi - 1)}`;
}
