/**
 * A score performed (decision 069): each part of it on as many voices as are given it, each voice moved by semitones of
 * its own, the whole moved, at a tempo and a swing, looping or not; kept as a page like a mixer's preset (decision 056),
 * from version 8 a page of kind `play` (decision 184): its parts, each a chain, and its mix; version 7's, a processor of
 * events whose engine is `perform`, its voices in its `parameters`, read alike. Its source is the score. Pure.
 */
import { linkedPage, linkTo } from '../format/library';
import {
  FEATURES_MOST,
  engineFeature,
  mixOf,
  mixYaml,
  LAYERS_MOST,
  mixSays,
  outputsOf,
  outputsYaml,
  partsOf,
  partYaml,
  chainFeaturesOf,
  featuresYaml,
  TRANSPOSE_PAGE,
  type PlayChain,
  type PlayInstrument,
  type PlayMix,
  type PlayPart,
  type FeatureValues,
  type ChainFeatures,
} from '../format/play';
import type { YamlValue } from '../format/yaml';
import { settledSplits } from './voice-split';

/** A part played on a voice: the part's id (`track:channel`), the target's (`devices/circuit-tracks#synth2`, an instrument's page, `browser`), semitones of its own. */
export interface Voicing {
  readonly part: string;
  readonly to: string;
  readonly transpose?: number;
  /** An instrument of cells' knobs (decision 105), each a share from 0 to 1 by its name; one left out rests at the instrument's default. */
  readonly knobs?: Readonly<Record<string, number>>;
  /**
   * A device's voice's choices (decision 119): each by its name, the choice as the device labels it, a number where the
   * label is one (a Circuit Tracks' patch `6`), else its words; one left out is left as the device has it.
   */
  readonly chosen?: Readonly<Record<string, Choice>>;
  /**
   * An instrument of cells' knobs moved over time (decision 124): each by its name, its line as cells writes a take
   * (cells' decision 126), a value a step of its grid; the knob plays the line, not its share.
   */
  readonly sweeps?: Readonly<Record<string, Sweep>>;
  /**
   * A processor its part's notes go through before they reach `to` (#272, decision 166): an event processor's page by its
   * name (an arpeggiator, a step sequencer, one written in cells over `&in` or `&held`).
   */
  readonly through?: string;
  /** Every event processor of its chain, in order, where it has more than one (decision 183); `through` is the first. */
  readonly events?: readonly string[];
  /** Each of its event features' values where it is used, by place among `events` (or `through`'s alone), decision 186. */
  readonly eventValues?: readonly (FeatureValues | undefined)[];
  /** Its chain's audio processors (decision 184), kept as written until a play plays them. */
  readonly audio?: readonly string[];
  /** Each of its audio features' values where it is used, by place (decision 186). */
  readonly audioValues?: readonly (FeatureValues | undefined)[];
  /** Which part of its part's split it takes, from 0, where the part's notes are split over its voices (`Performance.splits`). */
  readonly zone?: number;
  /** How many of its event processors come before that split, where some of its own come after; absent, all of them. */
  readonly splitAfter?: number;
  /** Its layer's level in its part's stack, 0 to 1, where it is one of several (decision 186); absent, 1. */
  readonly layerLevel?: number;
  /** Its strip's level as it plays, 0 to 1 (`mixed`, decision 184): set from the mix, never written. */
  readonly level?: number;
  /** Its strip's pan as it plays, -1 to 1 (`mixed`): set from the mix, never written. */
  readonly pan?: number;
  /** Silent as it plays, muted or another part soloed (`mixed`): set from the mix, never written. */
  readonly muted?: boolean;
}

/** A knob's moves as a line on the piece's grid: `64n`, 64 steps to a whole note, each step's value a share from 0 to 1. */
export interface Sweep {
  readonly step: string;
  readonly values: readonly number[];
}

/** The most steps a sweep keeps: 256 bars of 4/4 on cells' grid of 64 a whole note. */
export const SWEEP_STEPS = 16384;

/** A choice as its device labels it: a number where the label is one. */
export type Choice = number | string;

/** A choice's label as a voicing keeps it: `6`, not `"6"`. */
export const choiceOf = (label: string): Choice => (/^\d+$/.test(label) ? Number(label) : label);

export interface Performance {
  readonly voicings: readonly Voicing[];
  /** Semitones, the whole score's, drums kept on their keys. */
  readonly transpose: number;
  /** 1 is as written. */
  readonly tempo: number;
  /** 0.5 is straight, to 0.75. */
  readonly swing: number;
  readonly loop: boolean;
  /** The setup it is performed with (decision 129), by its page: its controls, clock and patch; any setup where none. */
  readonly setup?: string;
  /** Its mix (decision 184): a strip a part, applied as it plays (`mixed`). */
  readonly mix?: PlayMix;
  /** Its parts no voice can hold (live ones, another score's), kept as written until a play plays them (#350 step 5). */
  readonly others?: readonly PlayPart[];
  /** Its parts' names in the mix where they have their own, by `track:channel`. */
  readonly names?: Readonly<Record<string, string>>;
  /** What splits a part's notes over its voices, by part (decision 193 step 5): an Arrange's values; absent, each voice gets them all. */
  readonly splits?: Readonly<Record<string, FeatureValues>>;
  /** Its own event features, after its transposition, run on each of its parts before the part's own (decision 186). */
  readonly events?: readonly string[];
  readonly eventValues?: readonly (FeatureValues | undefined)[];
  /** Where its audio goes: `computer`, or devices' pages (decision 186); absent, this computer's chosen output. */
  readonly outputs?: readonly string[];
}

/**
 * The transposition as a feature (decisions 186 and 188): cells' Transpose, the seed's page, its `shift` the semitones;
 * played here as it plays (decision 160's modes) where it is plain, a part of drums kept on its keys.
 */
export const TRANSPOSE_FEATURE = TRANSPOSE_PAGE;
/** The transposition as version 9 named it: an engine of this computer's. */
const TRANSPOSE_ENGINE_FEATURE = engineFeature('transpose');
/** Whether a feature is a plain transposition, drums kept on their keys: what a performance's `transpose` and a voicing's are. */
const plainTranspose = (feature: string | undefined, values: FeatureValues | undefined): boolean =>
  (feature === TRANSPOSE_FEATURE || feature === TRANSPOSE_ENGINE_FEATURE) &&
  (values?.drums ?? 'keep') === 'keep' &&
  Object.keys(values ?? {}).every((k) => k === 'shift' || k === 'semitones' || k === 'drums');
const semitonesOf = (values: FeatureValues | undefined): number => clampInt(values?.shift ?? values?.semitones, -TRANSPOSE_RANGE, TRANSPOSE_RANGE, 0);
/** A transposition as its feature's values: the Transpose's `shift`. */
export const transposeValues = (semitones: number): FeatureValues => ({ shift: semitones });

/** ChainFeatures and their values, the values left out where none has any. */
const withValues = (features: readonly string[], values: readonly (FeatureValues | undefined)[]): { features: string[]; values?: (FeatureValues | undefined)[] } => ({
  features: [...features],
  ...(values.some((x) => x) ? { values: features.map((_, i) => values[i]) } : {}),
});

/** A play's own features as a performance holds them: a plain transposition first its `transpose`, the rest its `events`. */
function ownFeatures(st: ChainFeatures, legacy: number): { transpose: number; events?: readonly string[]; eventValues?: readonly (FeatureValues | undefined)[] } {
  const first = plainTranspose(st.features[0], st.values?.[0]);
  const transpose = Math.max(-TRANSPOSE_RANGE, Math.min(TRANSPOSE_RANGE, legacy + (first ? semitonesOf(st.values?.[0]) : 0)));
  const rest = withValues(st.features.slice(first ? 1 : 0), (st.values ?? []).slice(first ? 1 : 0));
  return { transpose, ...(rest.features.length ? { events: rest.features } : {}), ...(rest.values ? { eventValues: rest.values } : {}) };
}

/** A voicing moved by so many semitones more, within the range. */
export function shiftedBy(v: Voicing, by: number): Voicing {
  const { transpose: was = 0, ...rest } = v;
  const transpose = Math.max(-TRANSPOSE_RANGE, Math.min(TRANSPOSE_RANGE, was + by));
  return transpose ? { ...rest, transpose } : rest;
}

/** A performance's own features as a play writes them: its transposition first, then its events. */
export function playFeatures(p: Performance): { features: string[]; values?: (FeatureValues | undefined)[] } {
  const own = p.events ?? [];
  return withValues([...(p.transpose ? [TRANSPOSE_FEATURE] : []), ...own], [...(p.transpose ? [transposeValues(p.transpose)] : []), ...own.map((_, i) => p.eventValues?.[i])]);
}

/** The engine a performance's page names. */
export const PERFORM_ENGINE = 'perform';
/** Whether a page is a kept performance: a processor of `perform`, its score's, read on its score's page (#272). */
export const isPerformancePage = (p: { readonly kind: string }): boolean =>
  p.kind === 'play' || (p.kind === 'processor' && (p as { readonly engine?: string }).engine === PERFORM_ENGINE);
export const PERFORMANCE_TAG = 'performance';

export const TRANSPOSE_RANGE = 48;

/** The page a voice's id names, where it names one: a device's voice is `<device page>#<voice>`, an instrument its page; this browser none. */
export const voicePage = (id: string): string | undefined => (id === 'browser' || !id ? undefined : id.split('#')[0]);
const clampInt = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d);
const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

/** A voice's knobs from a page: each a name of a cell (a word) and a share, kept from 0 to 1 at three places; none, none. */
function knobsOf(v: unknown): Readonly<Record<string, number>> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Record<string, number> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) if (/^[A-Za-z]\w*$/.test(k) && typeof x === 'number' && Number.isFinite(x)) out[k] = shareOf(x);
  return Object.keys(out).length ? out : undefined;
}
const shareOf = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 1000) / 1000;

/** A voice's sweeps from a page: each a word, a grid (`64n`, or steps a second) and its values, shares at three places; none, none. */
function sweepsOf(v: unknown): Readonly<Record<string, Sweep>> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Record<string, Sweep> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (!/^[A-Za-z]\w*$/.test(k) || !x || typeof x !== 'object' || Array.isArray(x)) continue;
    const { step, values } = x as Record<string, unknown>;
    if (typeof step !== 'string' || !/^[1-9]\d{0,3}n?$/.test(step) || !Array.isArray(values) || !values.length || values.length > SWEEP_STEPS) continue;
    if (!values.every((y) => typeof y === 'number' && Number.isFinite(y))) continue;
    out[k] = { step, values: (values as number[]).map(shareOf) };
  }
  return Object.keys(out).length ? out : undefined;
}

/** A voice's choices from a page: each a word and a label (a whole number, or words up to 64 characters); none, none. */
function chosenOf(v: unknown): Readonly<Record<string, Choice>> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Record<string, Choice> = {};
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) {
    if (!/^[A-Za-z]\w*$/.test(k)) continue;
    if (typeof x === 'number' && Number.isInteger(x)) out[k] = x;
    else if (typeof x === 'string' && x.trim() && x.length <= 64) out[k] = choiceOf(x.trim());
  }
  return Object.keys(out).length ? out : undefined;
}

export const plainPerformance = (voicings: readonly Voicing[] = []): Performance => ({ voicings, transpose: 0, tempo: 1, swing: 0.5, loop: false });

/**
 * A performance from a page: a play's parts and mix (version 8), or version 7's `parameters`; what isn't one passed by,
 * every number kept in its range. `chainPage` gives a chain's page's frontmatter where a part names one by a link.
 */
export function performanceOf(meta: Readonly<Record<string, unknown>>, chainPage?: (page: string) => Readonly<Record<string, YamlValue>> | undefined): Performance {
  if (meta.kind === 'play' || (meta.parameters === undefined && Array.isArray(meta.parts))) return playPerformance(meta, chainPage);
  const p = meta.parameters && typeof meta.parameters === 'object' && !Array.isArray(meta.parameters) ? (meta.parameters as Record<string, unknown>) : {};
  const voices = Array.isArray(p.voices) ? p.voices : [];
  const mixed = mixOf(p.mix, linkedPage);
  const others = partsOf(p.parts, linkedPage, chainPage);
  const voicings: Voicing[] = [];
  for (const v of voices) {
    if (!v || typeof v !== 'object') continue;
    const { part, to, transpose, knobs, chosen, sweeps, through, events, stages, zone } = v as Record<string, unknown>;
    if (typeof part !== 'string' || !/^\d+:\d+$/.test(part) || typeof to !== 'string' || !to) continue;
    const t = clampInt(transpose, -TRANSPOSE_RANGE, TRANSPOSE_RANGE, 0);
    const k = knobsOf(knobs);
    const c = chosenOf(chosen);
    const w = sweepsOf(sweeps);
    const by = typeof through === 'string' ? linkedPage(through) : undefined;
    // (every processor of its chain, where it has several and the first is its `through`: decision 185, step 4)
    const all = by && Array.isArray(events) ? events.flatMap((e) => (typeof e === 'string' && linkedPage(e) ? [linkedPage(e)!] : [])) : [];
    const set = chainFeaturesOf(stages, linkedPage);
    voicings.push({
      part,
      to,
      ...(t ? { transpose: t } : {}),
      ...(set.features.length
        ? { through: set.features[0]!, ...(set.features.length > 1 ? { events: set.features } : {}), ...(set.values ? { eventValues: set.values } : {}) }
        : { ...(by ? { through: by } : {}), ...(all.length > 1 && all[0] === by ? { events: all } : {}) }),
      ...(typeof zone === 'number' && Number.isInteger(zone) && zone >= 0 && zone < LAYERS_MOST ? { zone } : {}),
      ...(k ? { knobs: k } : {}),
      ...(c ? { chosen: c } : {}),
      ...(w ? { sweeps: w } : {}),
    });
  }
  return settledSplits({
    voicings,
    ...(isValues(p.splits) ? { splits: Object.fromEntries(Object.entries(p.splits).filter((x): x is [string, FeatureValues] => isValues(x[1]))) } : {}),
    transpose: clampInt(p.transpose, -TRANSPOSE_RANGE, TRANSPOSE_RANGE, 0),
    tempo: clamp(p.tempo, 0.25, 4, 1),
    swing: clamp(p.swing, 0.5, 0.75, 0.5),
    loop: p.loop === true,
    ...(typeof p.setup === 'string' && linkedPage(p.setup) ? { setup: linkedPage(p.setup)! } : {}),
    // (this browser's last performance keeps its mix and its parts no voice holds beside version 7's voices)
    ...(mixed ? { mix: mixed } : {}),
    ...(others.length ? { others } : {}),
  });
}

const isValues = (v: unknown): v is FeatureValues => !!v && typeof v === 'object' && !Array.isArray(v);

/** A voicing's target as a play's instrument: `browser` this computer, `<page>#<voice>` a device's voice, else a page. */
function instrumentOfVoicing(v: Voicing): PlayInstrument {
  const [page, voice] = v.to === 'browser' ? ['computer', undefined] : v.to.split('#');
  return {
    to: page!,
    ...(voice ? { voice } : {}),
    ...(v.transpose ? { transpose: v.transpose } : {}),
    ...(v.knobs && Object.keys(v.knobs).length ? { knobs: Object.fromEntries(Object.entries(v.knobs).map(([k, x]) => [k, shareOf(x)])) } : {}),
    ...(v.chosen && Object.keys(v.chosen).length ? { chosen: { ...v.chosen } } : {}),
  };
}

/**
 * A voicing's chain: its event processors, its transposition the last of them (decision 186) where there is room, else its
 * instrument's as version 8 wrote it, its instrument, its audio processors.
 */
export function chainOfVoicing(v: Voicing): PlayChain {
  const named = v.events?.length && v.events[0] === v.through ? [...v.events] : v.through ? [v.through] : [];
  const room = !!v.transpose && named.length < FEATURES_MOST;
  const events = withValues([...named, ...(room ? [TRANSPOSE_FEATURE] : [])], [...named.map((_, i) => v.eventValues?.[i]), ...(room ? [transposeValues(v.transpose!)] : [])]);
  const instrument = instrumentOfVoicing(room ? { ...v, transpose: 0 } : v);
  const audio = withValues([...(v.audio ?? [])], v.audioValues ?? []);
  return {
    events: events.features,
    ...(events.values ? { eventValues: events.values } : {}),
    instrument,
    audio: audio.features,
    ...(audio.values ? { audioValues: audio.values } : {}),
    ...(v.layerLevel !== undefined && v.layerLevel !== 1 ? { level: v.layerLevel } : {}),
  };
}

/** A voicing's sweeps as written, shares at three places. */
const sweepsYaml = (w: Readonly<Record<string, Sweep>>): YamlValue => Object.fromEntries(Object.entries(w).map(([k, x]) => [k, { step: x.step, values: x.values.map(shareOf) }]));

/** A part split over its voices as a chain: the processors before the split its own, a layer a zone, two voices on one zone layers in turn. */
function splitChain(vs: readonly Voicing[], split: FeatureValues): PlayChain {
  const first = chainOfVoicing({ ...vs[0]!, transpose: 0 });
  const after = vs[0]!.splitAfter ?? first.events.length;
  const outer = withValues(first.events.slice(0, after), first.eventValues?.slice(0, after) ?? []);
  const layer = (v: Voicing): PlayChain => {
    const { eventValues, ...c } = chainOfVoicing(v);
    const own = withValues(c.events.slice(after), eventValues?.slice(after) ?? []);
    return { ...c, events: own.features, ...(own.values ? { eventValues: own.values } : {}) };
  };
  const zones = [...new Set(vs.map((v) => v.zone ?? 0))].sort((a, b) => a - b);
  const layers = zones.map((z) => vs.filter((v) => (v.zone ?? 0) === z).map(layer)).map((all): PlayChain => (all.length === 1 ? all[0]! : { events: [], layers: all, audio: [] }));
  return { events: outer.features, ...(outer.values ? { eventValues: outer.values } : {}), split, layers, audio: [] };
}

/** A performance's parts as a play writes them: a part a voice, a part on several voices its layers in order. */
export function performanceParts(p: Performance): PlayPart[] {
  const order: string[] = [];
  for (const v of p.voicings) if (!order.includes(v.part)) order.push(v.part);
  const parts: PlayPart[] = order.map((part) => {
    const vs = p.voicings.filter((v) => v.part === part);
    const name = p.names?.[part];
    if (vs.length === 1) {
      const v = vs[0]!;
      return { part, ...(name ? { name } : {}), chain: chainOfVoicing(v), ...(v.sweeps && Object.keys(v.sweeps).length ? { sweeps: sweepsYaml(v.sweeps) } : {}) };
    }
    const split = p.splits?.[part];
    if (split) return { part, ...(name ? { name } : {}), chain: splitChain(vs, split) };
    return { part, ...(name ? { name } : {}), chain: { events: [], layers: vs.slice(0, 8).map(chainOfVoicing), audio: [] } };
  });
  return [...parts, ...(p.others ?? [])];
}

/** A performance's page (decision 184): a play, its source the score it performs; a layer with parts (decision 210), `play` in a library before version 16. */
export function performanceFrontmatter(
  title: string,
  added: string,
  score: string,
  p: Performance,
  tags: readonly string[] = [],
  kind: 'layer' | 'play' = 'layer',
): { [key: string]: YamlValue } {
  const own = playFeatures(p);
  return {
    kind,
    title,
    tags: [PERFORMANCE_TAG, ...tags.filter((t) => t !== PERFORMANCE_TAG)],
    added,
    source: `[[${score}]]`,
    ...(p.setup ? { setup: linkTo(p.setup) } : {}),
    // (the score's face, decision 186: what its transport sets)
    tempo: Math.round(p.tempo * 100) / 100,
    swing: Math.round(p.swing * 100) / 100,
    loop: p.loop,
    ...(own.features.length ? { events: featuresYaml(own.features, own.values) } : {}),
    parts: performanceParts(p).map(partYaml),
    ...(mixSays(p.mix) ? { mix: mixYaml(p.mix) } : {}),
    ...(p.outputs?.length ? { outputs: outputsYaml(p.outputs) } : {}),
  };
}

/** A performance as version 7's `parameters` hold it: what this browser keeps of the last one played (#272). */
export function performanceParameters(p: Performance): { [key: string]: YamlValue } {
  return {
    transpose: p.transpose,
    tempo: Math.round(p.tempo * 100) / 100,
    swing: Math.round(p.swing * 100) / 100,
    loop: p.loop,
    ...(p.setup ? { setup: linkTo(p.setup) } : {}),
    voices: p.voicings.map((v) => ({
      part: v.part,
      to: v.to,
      ...(v.transpose ? { transpose: v.transpose } : {}),
      ...(v.through ? { through: linkTo(v.through) } : {}),
      ...(v.events && v.events.length > 1 ? { events: v.events.map(linkTo) } : {}),
      // (each feature with its values, a group with its parts: what `through` and `events` alone would drop)
      ...(v.eventValues?.some((x) => x) ? { stages: featuresYaml(v.events ?? [v.through!], v.eventValues) } : {}),
      ...(v.zone !== undefined ? { zone: v.zone } : {}),
      ...(v.knobs && Object.keys(v.knobs).length ? { knobs: Object.fromEntries(Object.entries(v.knobs).map(([k, x]) => [k, shareOf(x)])) } : {}),
      ...(v.chosen && Object.keys(v.chosen).length ? { chosen: { ...v.chosen } } : {}),
      ...(v.sweeps && Object.keys(v.sweeps).length ? { sweeps: sweepsYaml(v.sweeps) } : {}),
    })),
    ...(mixSays(p.mix) ? { mix: mixYaml(p.mix) } : {}),
    ...(p.splits && Object.keys(p.splits).length ? { splits: p.splits } : {}),
    ...(p.others?.length ? { parts: p.others.map(partYaml) } : {}),
  };
}

/** A play's instrument as a voicing's target: this computer `browser`, a device's voice `<page>#<voice>`, else its page. */
const targetOf = (i: PlayInstrument): string => (i.to === 'computer' ? 'browser' : i.voice ? `${i.to}#${i.voice}` : i.to);

/**
 * A chain's voicings for a part: one for its instrument, one a layer (nested layers flattened, outer events first, a
 * layer's level the product of its own and those around it); a plain transposition last among its events its
 * `transpose` (decision 186), with version 8's instrument's.
 */
export function voicingsOfChain(
  part: string,
  c: PlayChain,
  before: readonly string[],
  sweeps: Readonly<Record<string, Sweep>> | undefined,
  beforeValues: readonly (FeatureValues | undefined)[] = [],
  level = 1,
  /** How many of `before` come before the part's notes are split over its layers, where they are. */
  splitAfter?: number,
): Voicing[] {
  const all = [...before, ...c.events];
  const allValues = [...before.map((_, i) => beforeValues[i]), ...c.events.map((_, i) => c.eventValues?.[i])];
  const lv = level * (c.level ?? 1);
  // (split over its layers, decision 193 step 5: a layer a zone, whatever voices it holds; a split within one is none)
  if (c.layers && c.split && splitAfter === undefined)
    return c.layers.flatMap((l, zone) => voicingsOfChain(part, l, all, undefined, allValues, lv, all.length).map((v) => ({ ...v, zone })));
  if (c.layers) return c.layers.flatMap((l) => voicingsOfChain(part, l, all, undefined, allValues, lv, splitAfter));
  const i = c.instrument!;
  // (a transposition before the split stays there: it moves what the split goes by)
  const last = all.length > (splitAfter ?? 0) && plainTranspose(all.at(-1), allValues.at(-1));
  const kept = withValues(last ? all.slice(0, -1) : all, last ? allValues.slice(0, -1) : allValues);
  const events = kept.features;
  const t = Math.max(-TRANSPOSE_RANGE, Math.min(TRANSPOSE_RANGE, (i.transpose ?? 0) + (last ? semitonesOf(allValues.at(-1)) : 0)));
  const audio = withValues(c.audio, c.audioValues ?? []);
  return [
    {
      part,
      to: targetOf(i),
      ...(t ? { transpose: t } : {}),
      ...(events.length ? { through: events[0]! } : {}),
      ...(events.length > 1 ? { events } : {}),
      ...(kept.values ? { eventValues: kept.values } : {}),
      ...(c.audio.length ? { audio: [...c.audio] } : {}),
      ...(audio.values ? { audioValues: audio.values } : {}),
      ...(splitAfter !== undefined && events.length > splitAfter ? { splitAfter } : {}),
      ...(lv !== 1 ? { layerLevel: Math.round(lv * 1000) / 1000 } : {}),
      ...(i.knobs ? { knobs: i.knobs } : {}),
      ...(i.chosen ? { chosen: i.chosen } : {}),
      ...(sweeps ? { sweeps } : {}),
    },
  ];
}

/** A play's page as a performance: its score's parts each on its chain's voices, its live and other scores' parts kept. */
function playPerformance(meta: Readonly<Record<string, unknown>>, chainPage?: (page: string) => Readonly<Record<string, YamlValue>> | undefined): Performance {
  const parts = partsOf(meta.parts, linkedPage, chainPage);
  const voicings: Voicing[] = [];
  const others: PlayPart[] = [];
  const names: Record<string, string> = {};
  const splits: Record<string, FeatureValues> = {};
  for (const p of parts) {
    if (p.part === undefined || p.score !== undefined || !p.chain) {
      others.push(p);
      continue;
    }
    // (a controller played into it, written on the same entry: an input of its own beside its voices, decision 202)
    if (p.from !== undefined) others.push({ part: p.part, from: p.from, ...(p.channel !== undefined ? { channel: p.channel } : {}) });
    if (p.name) names[p.part] = p.name;
    if (p.chain.split) splits[p.part] = p.chain.split;
    voicingsOfChain(p.part, p.chain, [], p.chain.instrument ? sweepsOf(p.sweeps) : undefined).forEach((v) => voicings.push(v));
  }
  const mix = mixOf(meta.mix, linkedPage);
  // (its own features, a plain transposition first its `transpose`, with version 8's key; decision 186)
  const own = ownFeatures(chainFeaturesOf(meta.events, linkedPage), clampInt(meta.transpose, -TRANSPOSE_RANGE, TRANSPOSE_RANGE, 0));
  const outputs = outputsOf(meta.outputs, linkedPage);
  return settledSplits({
    voicings,
    ...(Object.keys(splits).length ? { splits } : {}),
    ...own,
    ...(outputs.length ? { outputs } : {}),
    tempo: clamp(meta.tempo, 0.25, 4, 1),
    swing: clamp(meta.swing, 0.5, 0.75, 0.5),
    loop: meta.loop === true,
    ...(typeof meta.setup === 'string' && linkedPage(meta.setup) ? { setup: linkedPage(meta.setup)! } : {}),
    ...(mix ? { mix } : {}),
    ...(others.length ? { others } : {}),
    ...(Object.keys(names).length ? { names } : {}),
  });
}

/** Whether two performances play the same. */
export const samePerformance = (a: Performance, b: Performance): boolean =>
  JSON.stringify(performanceFrontmatter('', '', '', a)) === JSON.stringify(performanceFrontmatter('', '', '', b));

const NAMES = [
  'unison',
  'a minor second',
  'a major second',
  'a minor third',
  'a major third',
  'a fourth',
  'a tritone',
  'a fifth',
  'a minor sixth',
  'a major sixth',
  'a minor seventh',
  'a major seventh',
];

/** Semitones in words: `a fifth up`, `an octave and a third down`, `two octaves up`. */
export function intervalName(semitones: number): string {
  const n = Math.abs(Math.round(semitones));
  if (!n) return 'as written';
  const oct = Math.floor(n / 12);
  const rest = n % 12;
  const octaves = oct === 0 ? '' : oct === 1 ? 'an octave' : `${['', '', 'two', 'three', 'four'][oct] ?? oct} octaves`;
  const within = rest ? NAMES[rest]! : '';
  const words = octaves && within ? `${octaves} and ${within}` : octaves || within;
  return `${words} ${semitones > 0 ? 'up' : 'down'}`;
}

/** The steps a transposition is offered by first: octaves, a fifth and a fourth either way. */
export const TRANSPOSE_STEPS: readonly { readonly by: number; readonly label: string }[] = [
  { by: -24, label: '−2 oct' },
  { by: -12, label: '−oct' },
  { by: -7, label: '−5th' },
  { by: -5, label: '−4th' },
  { by: 0, label: '0' },
  { by: 5, label: '+4th' },
  { by: 7, label: '+5th' },
  { by: 12, label: '+oct' },
  { by: 24, label: '+2 oct' },
];
