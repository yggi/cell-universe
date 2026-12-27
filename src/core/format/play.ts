/**
 * The library's version 8 (decision 184, `docs/format.md`): what plays sound kept as parts, chains and a mix. A part is a
 * named slot where events become sound (a score's `track:channel`, or a live source's `from`), a chain fills it (event
 * processors, an instrument or layers of chains, audio processors), the mix is where chains end (a strip each, a setup's
 * main chain). Read from and written to a page's frontmatter here; turned into today's performances' voicings and a
 * setup's crossings by `voicingsOf` and `crossingsOf`, and back. Pure, importing nothing of the library's reader.
 */
import type { YamlValue } from './yaml';

/** This computer, as a part's source or an instrument's `to` (version 7's `browser`). */
const HOST = 'computer';

/** At most, a chain's event processors and its audio processors, a setup's main chain's (decisions 180, 183). */
export const FEATURES_MOST = 3;
/** The most effects a play's parts share (decision 197), and the most characters the name of one, or of a group, has. */
export const EFFECTS_MOST = 4;
export const CHAIN_NAME_MOST = 40;

/**
 * A feature named by an engine of this computer's rather than a page (decision 186): `engine:transpose`. A chain's features
 * are each a page's name or such a reference; what each is set to where it is used is its values, beside it.
 */
export const ENGINE_FEATURE = 'engine:';
/** A feature of an engine, by the engine's id. */
export const engineFeature = (id: string): string => `${ENGINE_FEATURE}${id}`;
/** The engine a feature names, where it names one rather than a page. */
export const engineOfFeature = (feature: string): string | undefined => (feature.startsWith(ENGINE_FEATURE) ? feature.slice(ENGINE_FEATURE.length) : undefined);

/** A feature's values where it is used (decision 186): each by its parameter's name, over its page's or its engine's own. */
export type FeatureValues = Readonly<Record<string, YamlValue>>;

/** A list of features as read: each a page's name or an engine's feature, and what each is set to here, where it is. */
export interface ChainFeatures {
  readonly features: readonly string[];
  /** By place among `features`; absent where none has values of its own. */
  readonly values?: readonly (FeatureValues | undefined)[];
}
/** Layers in an instrument's place, at least and at most, and how deep they nest. */
export const LAYERS_LEAST = 2;
export const LAYERS_MOST = 8;
export const LAYERS_DEEP = 4;

/** What a chain's events sound on: an instrument's page, a device (its voice, or a channel), or this computer. */
export interface PlayInstrument {
  readonly to: string;
  readonly voice?: string;
  readonly channel?: number | readonly number[];
  readonly transpose?: number;
  readonly knobs?: Readonly<Record<string, number>>;
  readonly chosen?: Readonly<Record<string, number | string>>;
}

/** Events, then an instrument or layers, then audio; a page of kind `chain` where it is named by a link (`page`). */
export interface PlayChain {
  readonly events: readonly string[];
  /** Each event feature's values where it is used, by its place (decision 186). */
  readonly eventValues?: readonly (FeatureValues | undefined)[];
  readonly instrument?: PlayInstrument;
  readonly layers?: readonly PlayChain[];
  /** Who of its layers gets which notes (decision 193 step 5): by key, drum or velocity; absent, every layer gets them all. */
  readonly split?: FeatureValues;
  readonly audio: readonly string[];
  /** Each audio feature's values where it is used, by its place (decision 186). */
  readonly audioValues?: readonly (FeatureValues | undefined)[];
  /** A layer's level in its stack, 0 to 1; absent, 1 (decision 186). */
  readonly level?: number;
  /** The chain's page, where the part names one by a link rather than writing it inline. */
  readonly page?: string;
}

/**
 * What an audio part plays (decision 186): a recording's page, this computer's audio inputs (1 and up, a pair a stereo
 * one), or another part's audio, by its name in the mix, before its strip.
 */
export type PlayAudioIn = { readonly recording: string } | { readonly input: readonly number[] } | { readonly after: string };

/**
 * A named slot where sound is made: a score's part, a live one from a device or this computer, both (a score's part
 * with a controller played into it, decision 186), or an audio part, whose chain is audio features alone.
 */
export interface PlayPart {
  readonly part?: string;
  readonly from?: string;
  readonly audio?: PlayAudioIn;
  /** A live part's: the channel its notes are taken from, 0 or absent every one, or a list. */
  readonly channel?: number | readonly number[];
  readonly score?: string;
  readonly name?: string;
  readonly chain?: PlayChain;
  readonly sweeps?: YamlValue;
}

export interface Strip {
  readonly part: string;
  readonly level?: number;
  readonly pan?: number;
  readonly mute?: boolean;
  readonly solo?: boolean;
  /** How much of it goes to each effect the parts share, by the effect's name, over 0 to 1, after the strip (decision 197); one not named, none. */
  readonly sends?: Readonly<Record<string, number>>;
}

/**
 * Parts mixed among themselves before the play's own mixer (decision 193 step 5): a drum bus. Its parts' strips come
 * first, then its processors of audio, then its own strip, into the group it stands in or the mixer.
 */
export interface MixGroup {
  /** Its name, no other group's nor part's: what a group around it calls it by. */
  readonly name: string;
  /** The parts and the groups it joins, by their names in the mix, 2 to 8, each in one group alone. */
  readonly parts: readonly string[];
  readonly level?: number;
  readonly pan?: number;
  readonly mute?: boolean;
  readonly solo?: boolean;
  readonly audio: readonly string[];
  readonly audioValues?: readonly (FeatureValues | undefined)[];
}

/**
 * An effect the parts share (decision 197): what their strips send it, through its processors of audio, then its own
 * level and pan, into the play's mixer beside them.
 */
export interface MixEffect {
  /** Its name, no other effect's: what a strip's `sends` call it by. */
  readonly name: string;
  readonly audio: readonly string[];
  readonly audioValues?: readonly (FeatureValues | undefined)[];
  readonly level?: number;
  readonly pan?: number;
  readonly mute?: boolean;
}

export interface PlayMix {
  readonly strips: readonly Strip[];
  readonly main: readonly string[];
  /** Each main feature's values where it is used, by its place (decision 186). */
  readonly mainValues?: readonly (FeatureValues | undefined)[];
  /** Its parts mixed in groups of their own (decision 193 step 5); absent, none. */
  readonly groups?: readonly MixGroup[];
  /** The effects its parts share by sends (decision 197); absent, none. */
  readonly effects?: readonly MixEffect[];
}

type Linked = (text: string) => string | undefined;
type Map_ = { readonly [key: string]: YamlValue };
const isMap = (v: unknown): v is Map_ => !!v && typeof v === 'object' && !Array.isArray(v);
const WORD = /^[A-Za-z]\w*$/;
/** A value's name: a word, or several where a piece's cell has several controls (`in lpf`, `arp choice 2`: `freeKeyOf`). */
const NAME = /^[A-Za-z]\w*(?: \w+)*$/;
const PART = /^\d+:\d+$/;
const share = (x: number) => Math.round(Math.max(0, Math.min(1, x)) * 1000) / 1000;

/** A channel as written: 0, 1 to 16, or a list of 1 to 16 (one is the bare number); undefined where it can't be read. */
export function channelOf(v: unknown): number | readonly number[] | undefined {
  const ch = (x: unknown) => (typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 16 ? x : undefined);
  if (v === 0) return 0;
  if (typeof v === 'number') return ch(v);
  if (!Array.isArray(v)) return undefined;
  const set = [...new Set(v.map(ch).filter((x): x is number => x !== undefined))].sort((a, b) => a - b);
  return set.length === 0 ? undefined : set.length === 1 ? set[0] : set;
}

const linkTo = (page: string) => `[[${page}]]`;

/**
 * A feature's place on the front panel (decision 190 step 6, format 11): written `panel: true` beside its `values`, carried
 * among its values under this key, which no free()'s name can be (a name is a word), so wherever a feature's values go its
 * toggle goes too, and a piece's free()s never see it.
 */
export const PANEL_KEY = '#panel';

/**
 * A group's parts and its join (decision 193 step 4, format 12), carried among its Arrange's values under this key as the
 * front panel's toggle is under its own: `{ parts, join }`, the parts as a page writes them. `../events/arrange.ts` reads it.
 */
export const GROUP_KEY = '#group';
/** The engines a group is written with: what splits it, what joins it; notes by the first pair, sound by the second (step 6). */
const SPLIT = 'arrange';
const JOIN = 'merge';
const SOUND_SPLIT = 'crossover';
const SOUND_JOIN = 'mixer';

/** Whether a feature's values put it on the front panel. */
export const onPanel = (values: FeatureValues | undefined): boolean => values?.[PANEL_KEY] === true;

/** A feature's values without its front panel's toggle: what its piece and its face are set to. */
export const withoutPanel = (values: FeatureValues | undefined): FeatureValues | undefined => without(values, PANEL_KEY);

function without(values: FeatureValues | undefined, key: string): FeatureValues | undefined {
  if (!values || !(key in values)) return values;
  const { [key]: _, ...rest } = values;
  return Object.keys(rest).length ? rest : undefined;
}

/** A feature's values with its front panel's toggle set; none where nothing is left. */
export function withPanel(values: FeatureValues | undefined, on: boolean): FeatureValues | undefined {
  const rest = withoutPanel(values);
  return on ? { ...(rest ?? {}), [PANEL_KEY]: true } : rest;
}

/** A feature's values as written: a map of names to values; none, undefined. */
function valuesOf(v: unknown): FeatureValues | undefined {
  if (!isMap(v)) return undefined;
  const out = Object.fromEntries(Object.entries(v).filter(([k]) => NAME.test(k)));
  return Object.keys(out).length ? out : undefined;
}

/**
 * A group as written (decision 193 step 4, format 12), as its Arrange's values: `split` (the engine `arrange` and what it is
 * set to), `parts`, 2 to 8, each its `events`, and `join` (the engine `merge` and what it is set to). A part's features may be
 * groups again, `LAYERS_DEEP` deep. A group of sound (step 6) splits by `crossover` and joins by `mixer`, its parts each
 * their `audio` and their strip. Undefined where it can't be read.
 */
function groupFeature(x: Map_, linked: Linked, depth: number): FeatureValues | undefined {
  if (!isMap(x.split) || !Array.isArray(x.parts) || depth >= LAYERS_DEEP) return undefined;
  const sound = x.split.engine === SOUND_SPLIT;
  if (!sound && x.split.engine !== SPLIT) return undefined;
  const parts = x.parts
    .filter(isMap)
    .slice(0, LAYERS_MOST)
    .map((p): YamlValue => {
      const st = chainFeaturesOf(sound ? p.audio : p.events, linked, depth + 1);
      return { ...(sound ? stripSet(p) : {}), ...(st.features.length ? { [sound ? 'audio' : 'events']: featuresYaml(st.features, st.values) } : {}) };
    });
  if (parts.length < LAYERS_LEAST) return undefined;
  const join = isMap(x.join) ? valuesOf(x.join.values) : undefined;
  return { ...valuesOf(x.split.values), [GROUP_KEY]: { parts, join: { ...join } } };
}

/**
 * ChainFeatures as written (decision 186): each a link to a processor's page, a map naming a `page` (a link) or an `engine`
 * (an engine of this computer's, a word) with the `values` it is set to here, or a group (`split`, `parts` and `join`,
 * format 12); at most `FEATURES_MOST`, those that can't be read passed by.
 */
export function chainFeaturesOf(v: unknown, linked: Linked, depth = 0): ChainFeatures {
  const features: string[] = [];
  const values: (FeatureValues | undefined)[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    if (features.length >= FEATURES_MOST) break;
    const page = typeof x === 'string' ? linked(x) : isMap(x) && typeof x.page === 'string' ? linked(x.page) : undefined;
    const group = isMap(x) && page === undefined ? groupFeature(x, linked, depth) : undefined;
    const engine = group
      ? engineFeature((x as { readonly split: { readonly engine: string } }).split.engine)
      : isMap(x) && page === undefined && typeof x.engine === 'string' && WORD.test(x.engine)
        ? engineFeature(x.engine)
        : undefined;
    const feature = page ?? engine;
    if (feature === undefined) continue;
    features.push(feature);
    values.push(isMap(x) ? withPanel(group ?? valuesOf(x.values), x.panel === true) : undefined);
  }
  return { features, ...(values.some((x) => x) ? { values } : {}) };
}

/** A feature as a page writes it: its link where it has no values of its own, else a map; a group its split, its parts and its join. */
export function featureYaml(feature: string, values?: FeatureValues): YamlValue {
  const engine = engineOfFeature(feature);
  const group = values?.[GROUP_KEY];
  const own = without(withoutPanel(values), GROUP_KEY);
  const panel = onPanel(values);
  if ((engine === SPLIT || engine === SOUND_SPLIT) && isMap(group) && Array.isArray(group.parts))
    return {
      split: { engine, ...(own ? { values: { ...own } } : {}) },
      parts: group.parts,
      join: { engine: engine === SPLIT ? JOIN : SOUND_JOIN, ...(isMap(group.join) && Object.keys(group.join).length ? { values: group.join } : {}) },
      ...(panel ? { panel: true } : {}),
    };
  if (engine === undefined && !own && !panel) return linkTo(feature);
  return { ...(engine !== undefined ? { engine } : { page: linkTo(feature) }), ...(own ? { values: { ...own } } : {}), ...(panel ? { panel: true } : {}) };
}

/** ChainFeatures as a page writes them. */
export const featuresYaml = (features: readonly string[], values?: readonly (FeatureValues | undefined)[]): YamlValue[] => features.map((x, i) => featureYaml(x, values?.[i]));

/** An audio part's input as written (decision 186): `recording` a link, `input` 1 and up or a list, `after` a part's name. */
export function audioInOf(v: unknown, linked: Linked): PlayAudioIn | undefined {
  if (!isMap(v)) return undefined;
  if (typeof v.recording === 'string' && linked(v.recording)) return { recording: linked(v.recording)! };
  const ins = (Array.isArray(v.input) ? v.input : [v.input]).filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= 1 && x <= 64);
  if (ins.length) return { input: [...new Set(ins)].slice(0, 2) };
  if (typeof v.after === 'string' && v.after.trim()) return { after: v.after.trim() };
  return undefined;
}

/** An audio part's input as a page writes it. */
export function audioInYaml(a: PlayAudioIn): { [key: string]: YamlValue } {
  if ('recording' in a) return { recording: linkTo(a.recording) };
  if ('input' in a) return { input: a.input.length === 1 ? a.input[0]! : [...a.input] };
  return { after: a.after };
}

/** A play's outputs as written (decision 186): `computer` (this computer's own) or links to devices whose audio in it plays to. */
export function outputsOf(v: unknown, linked: Linked): string[] {
  const out: string[] = [];
  for (const x of Array.isArray(v) ? v : []) {
    const to = x === HOST ? HOST : typeof x === 'string' ? linked(x) : undefined;
    if (to !== undefined && !out.includes(to)) out.push(to);
  }
  return out;
}

/** A play's outputs as a page writes them. */
export const outputsYaml = (outputs: readonly string[]): YamlValue[] => outputs.map((o) => (o === HOST ? HOST : linkTo(o)));
function instrumentOf(v: unknown, linked: Linked): PlayInstrument | undefined {
  if (!isMap(v)) return undefined;
  const to = v.to === HOST ? HOST : typeof v.to === 'string' ? linked(v.to) : undefined;
  if (to === undefined) return undefined;
  const knobs: Record<string, number> = {};
  if (isMap(v.knobs)) for (const [k, x] of Object.entries(v.knobs)) if (WORD.test(k) && typeof x === 'number' && Number.isFinite(x)) knobs[k] = share(x);
  const chosen: Record<string, number | string> = {};
  if (isMap(v.chosen))
    for (const [k, x] of Object.entries(v.chosen)) {
      if (!WORD.test(k)) continue;
      if (typeof x === 'number' && Number.isInteger(x)) chosen[k] = x;
      else if (typeof x === 'string' && x.trim() && x.length <= 64) chosen[k] = /^\d+$/.test(x.trim()) ? Number(x.trim()) : x.trim();
    }
  const channel = v.channel === undefined ? undefined : channelOf(v.channel);
  const t = typeof v.transpose === 'number' && Number.isFinite(v.transpose) ? Math.max(-48, Math.min(48, Math.round(v.transpose))) : 0;
  return {
    to,
    ...(typeof v.voice === 'string' && /^[\w:.-]+$/.test(v.voice) ? { voice: v.voice } : {}),
    ...(channel !== undefined ? { channel } : {}),
    ...(t ? { transpose: t } : {}),
    ...(Object.keys(knobs).length ? { knobs } : {}),
    ...(Object.keys(chosen).length ? { chosen } : {}),
  };
}

/**
 * A chain as written, inline (a map) or a link to a page of kind `chain` (`chainPage` gives that page's frontmatter, where
 * it can be had): its features each kept to their most, layers to theirs and to `LAYERS_DEEP` deep, a loop of chain pages
 * cut where it returns. Undefined where it has neither an instrument nor layers.
 */
export function chainOf(
  v: unknown,
  linked: Linked,
  chainPage: (page: string) => Map_ | undefined = () => undefined,
  depth = 0,
  seen: readonly string[] = [],
  audioOnly = false,
): PlayChain | undefined {
  if (depth >= LAYERS_DEEP) return undefined;
  if (typeof v === 'string') {
    const page = linked(v);
    if (page === undefined || seen.includes(page)) return undefined;
    const fm = chainPage(page);
    const c = fm ? chainOf(fm, linked, chainPage, depth, [...seen, page], audioOnly) : undefined;
    return c ? { ...c, page } : undefined;
  }
  if (!isMap(v)) return undefined;
  const audio = chainFeaturesOf(v.audio, linked);
  // (an audio part's chain: its audio features alone, decision 186)
  if (audioOnly) return { events: [], audio: audio.features, ...(audio.values ? { audioValues: audio.values } : {}) };
  const instrument = instrumentOf(v.instrument, linked);
  const layers = instrument
    ? undefined
    : (Array.isArray(v.layers) ? v.layers : [])
        .map((l) => chainOf(l, linked, chainPage, depth + 1, seen))
        .filter((l): l is PlayChain => l !== undefined)
        .slice(0, LAYERS_MOST);
  if (!instrument && (!layers || layers.length < LAYERS_LEAST)) return undefined;
  const events = chainFeaturesOf(v.events, linked);
  // (what splits its notes over its layers, decision 193 step 5: an Arrange with no parts of its own, the layers are them)
  const split = layers && isMap(v.split) && v.split.engine === SPLIT ? valuesOf(v.split.values) : undefined;
  const level = depth > 0 && typeof v.level === 'number' && Number.isFinite(v.level) ? share(v.level) : undefined;
  return {
    events: events.features,
    ...(events.values ? { eventValues: events.values } : {}),
    ...(instrument ? { instrument } : { layers: layers! }),
    ...(split ? { split } : {}),
    audio: audio.features,
    ...(audio.values ? { audioValues: audio.values } : {}),
    ...(level !== undefined && level !== 1 ? { level } : {}),
  };
}

/** A play's or a setup's `parts` as written: those that can be read, a part either a score's (`part`) or a live one (`from`). */
export function partsOf(v: unknown, linked: Linked, chainPage?: (page: string) => Map_ | undefined): PlayPart[] {
  const out: PlayPart[] = [];
  for (const p of Array.isArray(v) ? v : []) {
    if (!isMap(p)) continue;
    const part = typeof p.part === 'string' && PART.test(p.part) ? p.part : undefined;
    const from = p.from === HOST ? HOST : typeof p.from === 'string' ? linked(p.from) : undefined;
    // (an audio part: no events, its chain audio features alone; a score's part and a live source may share a part, decision 186)
    const audio = part === undefined && from === undefined ? audioInOf(p.audio, linked) : undefined;
    if (part === undefined && from === undefined && audio === undefined) continue;
    const chain = p.chain === undefined ? undefined : chainOf(p.chain, linked, chainPage, 0, [], audio !== undefined);
    const channel = from !== undefined && p.channel !== undefined ? channelOf(p.channel) : undefined;
    const score = part !== undefined && typeof p.score === 'string' ? linked(p.score) : undefined;
    out.push({
      ...(part !== undefined ? { part } : {}),
      ...(from !== undefined ? { from } : {}),
      ...(audio !== undefined ? { audio } : {}),
      ...(channel !== undefined ? { channel } : {}),
      ...(score !== undefined ? { score } : {}),
      ...(typeof p.name === 'string' && p.name.trim() ? { name: p.name.trim() } : {}),
      ...(chain ? { chain } : {}),
      ...(part !== undefined && isMap(p.sweeps) ? { sweeps: p.sweeps } : {}),
    });
  }
  return out;
}

/** A part's name in the mix: its own, else its score part, its source's page, or `computer` (an audio part's, `audio`). */
export const partName = (p: PlayPart): string => p.name ?? p.part ?? p.from ?? (p.audio ? 'audio' : HOST);

const flag = (v: unknown, k: 'mute' | 'solo') => (v === true ? { [k]: true } : {});
/** A strip's settings as written: a level 0 to 1, a pan -1 to 1, muted, soloed. */
export function stripSet(s: Map_): Omit<Strip, 'part'> {
  const num = (x: unknown, lo: number, hi: number) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(Math.max(lo, Math.min(hi, x)) * 1000) / 1000 : undefined);
  const level = num(s.level, 0, 1);
  const pan = num(s.pan, -1, 1);
  return { ...(level !== undefined ? { level } : {}), ...(pan !== undefined ? { pan } : {}), ...flag(s.mute, 'mute'), ...flag(s.solo, 'solo') };
}

/**
 * Groups of a mix that hold together (decision 193 step 5): each named once, a part or a group in the first that names
 * it alone, no group within itself, `LAYERS_DEEP` deep at most, 2 to `LAYERS_MOST` parts each; one that isn't is passed
 * by, its parts back in the mix it stood in.
 */
export function soundGroups(given: readonly MixGroup[]): MixGroup[] {
  const named = given.filter((g, i) => given.findIndex((x) => x.name === g.name) === i);
  const taken = new Set<string>();
  let out = named.map((g) => ({ ...g, parts: g.parts.filter((x) => x !== g.name && !taken.has(x) && !!taken.add(x)).slice(0, LAYERS_MOST) }));
  // (how deep each stands: one that comes back to itself never ends, so it is counted out)
  const deep = (name: string) => {
    let n = 1;
    for (let at = out.find((g) => g.parts.includes(name)); at && n <= LAYERS_DEEP; at = out.find((g) => g.parts.includes(at!.name))) n++;
    return n;
  };
  for (;;) {
    const bad = out.find((g) => g.parts.length < LAYERS_LEAST || deep(g.name) > LAYERS_DEEP);
    if (!bad) return out;
    out = out
      .filter((g) => g !== bad)
      .map((g) => (g.parts.includes(bad.name) ? { ...g, parts: g.parts.flatMap((x) => (x === bad.name ? bad.parts : [x])).slice(0, LAYERS_MOST) } : g));
  }
}

/** Effects that hold: each named once, with a processor at least, `EFFECTS_MOST` at most; the others passed by. */
export const soundEffects = (given: readonly MixEffect[]): MixEffect[] =>
  given.filter((e, i) => e.audio.length > 0 && given.findIndex((x) => x.name === e.name) === i).slice(0, EFFECTS_MOST);

/** Strips whose sends are to effects there are, each over 0 to 1; a strip's with none left out. */
export const soundSends = (strips: readonly Strip[], effects: readonly MixEffect[]): Strip[] =>
  strips.map(({ sends, ...s }) => {
    const kept = Object.entries(sends ?? {}).flatMap(([name, x]) => {
      const amount = Math.round(Math.min(1, x) * 1000) / 1000;
      return amount > 0 && effects.some((e) => e.name === name) ? [[name, amount] as const] : [];
    });
    return kept.length ? { ...s, sends: Object.fromEntries(kept) } : s;
  });

/** A mix as written: strips that can be read, its groups of parts, the effects they share, and a main chain of up to three; none, none. */
export function mixOf(v: unknown, linked: Linked): PlayMix | undefined {
  if (!isMap(v)) return undefined;
  const strips: Strip[] = [];
  for (const s of Array.isArray(v.strips) ? v.strips : []) {
    if (!isMap(s) || typeof s.part !== 'string' || !s.part || strips.some((x) => x.part === s.part)) continue;
    const sends = Object.entries(isMap(s.sends) ? s.sends : {}).filter((x): x is [string, number] => typeof x[1] === 'number' && Number.isFinite(x[1]));
    strips.push({ part: s.part, ...stripSet(s), ...(sends.length ? { sends: Object.fromEntries(sends) } : {}) });
  }
  const groups = soundGroups(
    (Array.isArray(v.groups) ? v.groups : []).flatMap((g): MixGroup[] => {
      if (!isMap(g) || typeof g.name !== 'string' || !g.name.trim() || !Array.isArray(g.parts)) return [];
      const audio = chainFeaturesOf(g.audio, linked);
      const parts = g.parts.filter((x): x is string => typeof x === 'string' && !!x);
      return [{ name: g.name.trim(), parts, ...stripSet(g), audio: audio.features, ...(audio.values ? { audioValues: audio.values } : {}) }];
    }),
  );
  const effects = soundEffects(
    (Array.isArray(v.effects) ? v.effects : []).flatMap((e): MixEffect[] => {
      if (!isMap(e) || typeof e.name !== 'string' || !e.name.trim()) return [];
      const audio = chainFeaturesOf(e.audio, linked);
      const { solo: _, ...set } = stripSet(e);
      return [{ name: e.name.trim(), ...set, audio: audio.features, ...(audio.values ? { audioValues: audio.values } : {}) }];
    }),
  );
  const main = chainFeaturesOf(v.main, linked);
  return strips.length || groups.length || effects.length || main.features.length
    ? {
        strips: soundSends(strips, effects),
        main: main.features,
        ...(main.values ? { mainValues: main.values } : {}),
        ...(groups.length ? { groups } : {}),
        ...(effects.length ? { effects } : {}),
      }
    : undefined;
}

/** Whether a mix says anything: a strip, a group, an effect, or a main chain. */
export const mixSays = (m: PlayMix | undefined): m is PlayMix => !!m && (m.strips.length > 0 || m.main.length > 0 || !!m.groups?.length || !!m.effects?.length);

const end = (n: string) => (n === HOST ? HOST : linkTo(n));
const channelYaml = (c: number | readonly number[]): YamlValue => (typeof c === 'number' ? c : [...c]);

/** An instrument as a page writes it. */
export function instrumentYaml(i: PlayInstrument): { [key: string]: YamlValue } {
  return {
    to: end(i.to),
    ...(i.voice ? { voice: i.voice } : {}),
    ...(i.channel !== undefined ? { channel: channelYaml(i.channel) } : {}),
    ...(i.transpose ? { transpose: i.transpose } : {}),
    ...(i.knobs && Object.keys(i.knobs).length ? { knobs: { ...i.knobs } } : {}),
    ...(i.chosen && Object.keys(i.chosen).length ? { chosen: { ...i.chosen } } : {}),
  };
}

/** A chain as a page writes it: its link where it is a page's, else whole. */
export function chainYaml(c: PlayChain, whole = false): YamlValue {
  if (c.page && !whole) return linkTo(c.page);
  return {
    ...(c.events.length ? { events: featuresYaml(c.events, c.eventValues) } : {}),
    ...(c.layers?.length && c.split ? { split: { engine: SPLIT, values: { ...c.split } } } : {}),
    ...(c.instrument ? { instrument: instrumentYaml(c.instrument) } : c.layers?.length ? { layers: c.layers.map((l) => chainYaml(l)) } : {}),
    ...(c.audio.length ? { audio: featuresYaml(c.audio, c.audioValues) } : {}),
    ...(c.level !== undefined && c.level !== 1 ? { level: c.level } : {}),
  };
}

export function partYaml(p: PlayPart): { [key: string]: YamlValue } {
  return {
    ...(p.part !== undefined ? { part: p.part } : {}),
    ...(p.from !== undefined || (p.part === undefined && !p.audio) ? { from: end(p.from ?? HOST) } : {}),
    ...(p.audio ? { audio: audioInYaml(p.audio) } : {}),
    ...(p.channel !== undefined && p.channel !== 0 ? { channel: channelYaml(p.channel) } : {}),
    ...(p.score ? { score: linkTo(p.score) } : {}),
    ...(p.name ? { name: p.name } : {}),
    ...(p.chain ? { chain: chainYaml(p.chain) } : {}),
    ...(p.sweeps !== undefined ? { sweeps: p.sweeps } : {}),
  };
}

export function mixYaml(m: PlayMix): { [key: string]: YamlValue } {
  return {
    ...(m.strips.length ? { strips: m.strips.map(({ sends, ...s }) => ({ ...s, ...(sends ? { sends: { ...sends } } : {}) })) } : {}),
    ...(m.groups?.length
      ? {
          groups: m.groups.map(({ name, parts, audio, audioValues, ...set }) => ({
            name,
            parts: [...parts],
            ...set,
            ...(audio.length ? { audio: featuresYaml(audio, audioValues) } : {}),
          })),
        }
      : {}),
    ...(m.effects?.length ? { effects: m.effects.map(({ name, audio, audioValues, ...set }) => ({ name, audio: featuresYaml(audio, audioValues), ...set })) } : {}),
    ...(m.main.length ? { main: featuresYaml(m.main, m.mainValues) } : {}),
  };
}

/** A crossing of a setup's patch, as version 7 keeps it and the app plays it (decision 095). */
export interface Crossing {
  readonly from: string;
  readonly to: string;
  readonly channel: number | readonly number[];
}

/**
 * A setup's live parts as the crossings the app plays (decisions 133 and 183): from the source through each event
 * processor to the instrument. Into a page (a processor, an instrument of cells) the first crossing's channel is the one
 * the notes are taken from, the part's; straight into a device it is the one they go out on, the instrument's. Layers
 * and audio processors are a play's (steps 5 and 6 of #350) and make no crossings; a layered part gives one crossing
 * a layer.
 */
export function crossingsOf(parts: readonly PlayPart[]): Crossing[] {
  const out: Crossing[] = [];
  const add = (c: Crossing) => {
    if (!out.some((x) => x.from === c.from && x.to === c.to)) out.push(c);
  };
  const walk = (from: string, taken: number | readonly number[], c: PlayChain) => {
    let at = from;
    let ch = taken;
    // (an engine's feature is no page a wire reaches: the chain runs it where it is, decision 186)
    for (const e of c.events.filter((x) => engineOfFeature(x) === undefined)) {
      add({ from: at, to: e, channel: at === from ? ch : 0 });
      at = e;
      ch = 0;
    }
    if (c.instrument && c.instrument.to !== HOST) {
      const into = at === from && c.instrument.channel !== undefined ? c.instrument.channel : at === from ? ch : (c.instrument.channel ?? 0);
      add({ from: at, to: c.instrument.to, channel: into });
    }
    for (const l of c.layers ?? []) walk(at, at === from ? ch : 0, l);
  };
  for (const p of parts) if (p.from !== undefined && p.chain) walk(p.from, p.channel ?? 0, p.chain);
  return out;
}

/**
 * A setup's crossings as its live parts: each crossing from a device or this computer followed through the processors it
 * reaches (`isProcessor`) to its end, the processors the chain's events and the end its instrument; the channel into a
 * page the part's, into a device the instrument's. A crossing that no source reaches is left out (`stranded`).
 */
export function partsOfCrossings(
  patch: readonly Crossing[],
  isProcessor: (page: string) => boolean,
  isDevice: (page: string) => boolean,
): { parts: PlayPart[]; stranded: Crossing[] } {
  const parts: PlayPart[] = [];
  const reached = new Set<Crossing>();
  const follow = (at: string, seen: readonly string[]): { events: string[]; ends: Crossing[] }[] => {
    const out: { events: string[]; ends: Crossing[] }[] = [];
    for (const r of patch.filter((x) => x.from === at)) {
      reached.add(r);
      if (isProcessor(r.to) && !seen.includes(r.to) && seen.length < FEATURES_MOST) {
        for (const f of follow(r.to, [...seen, r.to])) out.push({ events: [r.to, ...f.events], ends: [r, ...f.ends] });
      } else out.push({ events: [], ends: [r] });
    }
    return out;
  };
  for (const r of patch) {
    if (isProcessor(r.from)) continue;
    reached.add(r);
    const into = (e: Crossing): PlayInstrument => ({ to: e.to, ...(isDevice(e.to) && e.channel !== 0 ? { channel: e.channel } : {}) });
    if (isProcessor(r.to)) {
      for (const f of follow(r.to, [r.to])) {
        const last = f.ends.at(-1) ?? r;
        if (isProcessor(last.to)) continue;
        parts.push({ from: r.from, ...(r.channel !== 0 ? { channel: r.channel } : {}), chain: { events: [r.to, ...f.events], instrument: into(last), audio: [] } });
      }
    } else if (isDevice(r.to)) parts.push({ from: r.from, chain: { events: [], instrument: into(r), audio: [] } });
    else parts.push({ from: r.from, ...(r.channel !== 0 ? { channel: r.channel } : {}), chain: { events: [], instrument: { to: r.to }, audio: [] } });
  }
  return { parts, stranded: patch.filter((r) => !reached.has(r)) };
}

/** A voice's target of version 7 as an instrument of version 8: `browser` this computer, `<page>#<voice>` a device's voice. */
function instrumentOfV7(v: Map_, linked: Linked): { [key: string]: YamlValue } | undefined {
  if (typeof v.to !== 'string' || !v.to) return undefined;
  const [page, voice] = v.to === 'browser' ? [HOST, undefined] : v.to.split('#');
  if (!page) return undefined;
  return {
    to: page === HOST ? HOST : linkTo(linked(page) ?? page),
    ...(voice ? { voice } : {}),
    ...(typeof v.transpose === 'number' && v.transpose ? { transpose: v.transpose } : {}),
    ...(isMap(v.knobs) ? { knobs: v.knobs } : {}),
    ...(isMap(v.chosen) ? { chosen: v.chosen } : {}),
  };
}

/**
 * A performance's page of version 7 (a processor of engine `perform`) as a play of version 8 (decision 184): its
 * `parameters` lifted to the page, its voices its parts, a part on several voices its layers in order, a voice's
 * `through` its chain's events, its sweeps the part's where it is the part's one voice. Every other key kept.
 */
export function playOfV7(fm: Map_, linked: Linked): { [key: string]: YamlValue } {
  const p = isMap(fm.parameters) ? fm.parameters : {};
  const voices = (Array.isArray(p.voices) ? p.voices : []).filter(isMap);
  const order: string[] = [];
  for (const v of voices) if (typeof v.part === 'string' && !order.includes(v.part)) order.push(v.part);
  const chain = (v: Map_): { [key: string]: YamlValue } | undefined => {
    const instrument = instrumentOfV7(v, linked);
    return instrument ? { ...(typeof v.through === 'string' ? { events: [v.through] } : {}), instrument } : undefined;
  };
  const parts = order.flatMap((part) => {
    const vs = voices.filter((v) => v.part === part);
    const chains = vs.map(chain).filter((c): c is { [key: string]: YamlValue } => c !== undefined);
    if (!chains.length) return [];
    if (chains.length === 1) return [{ part, chain: chains[0]!, ...(isMap(vs[0]!.sweeps) ? { sweeps: vs[0]!.sweeps } : {}) }];
    return [{ part, chain: { layers: chains.slice(0, LAYERS_MOST) } }];
  });
  const rest = Object.fromEntries(Object.entries(fm).filter(([k]) => !['kind', 'engine', 'stream', 'parameters'].includes(k)));
  return {
    kind: 'play',
    ...rest,
    ...(p.setup !== undefined ? { setup: p.setup } : {}),
    ...(p.transpose !== undefined ? { transpose: p.transpose } : {}),
    ...(p.tempo !== undefined ? { tempo: p.tempo } : {}),
    ...(p.swing !== undefined ? { swing: p.swing } : {}),
    ...(p.loop !== undefined ? { loop: p.loop } : {}),
    parts,
  };
}

/** A transposition of version 8 as a feature of version 9 (decision 186). */
const transposeYaml = (semitones: number): Map_ => ({ engine: 'transpose', values: { semitones } });
const semis = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(-48, Math.min(48, Math.round(v))) : 0);

/**
 * A chain of version 8 as version 9 writes it (decision 186): an instrument's `transpose` the last of its chain's event
 * features where there is room, kept on the instrument where there is none; layers alike. A link to a chain's page is
 * left as it is (the page is migrated itself).
 */
export function chainV9(v: YamlValue): YamlValue {
  if (!isMap(v)) return v;
  const out: { [key: string]: YamlValue } = { ...v };
  if (Array.isArray(v.layers)) out.layers = v.layers.map(chainV9);
  const i = v.instrument;
  const events = Array.isArray(v.events) ? v.events : [];
  if (isMap(i) && semis(i.transpose) && events.length < FEATURES_MOST) {
    const { transpose, ...rest } = i;
    out.instrument = rest;
    out.events = [...events, transposeYaml(semis(transpose))];
  }
  return out;
}

/**
 * A page of version 8 as version 9 writes it, or undefined where nothing changes: a play's `transpose` the first of its
 * own event features, run on each part (decision 186); every chain of a play's, a setup's and a chain's page by `chainV9`.
 */
export function pageV9(fm: Map_): { [key: string]: YamlValue } | undefined {
  const next: { [key: string]: YamlValue } = {};
  const kind = fm.kind;
  for (const [k, x] of Object.entries(fm)) {
    if (kind === 'play' && k === 'transpose') {
      if (semis(x)) next.events = [transposeYaml(semis(x)), ...(Array.isArray(fm.events) ? fm.events : [])].slice(0, FEATURES_MOST);
      continue;
    }
    if (kind === 'play' && k === 'events' && next.events !== undefined) continue;
    if ((kind === 'play' || kind === 'setup') && k === 'parts' && Array.isArray(x))
      next.parts = x.map((p) => (isMap(p) && p.chain !== undefined ? { ...p, chain: chainV9(p.chain) } : p));
    else next[k] = x;
  }
  const whole = kind === 'chain' ? (chainV9(next) as { [key: string]: YamlValue }) : next;
  return JSON.stringify(whole) === JSON.stringify(fm) ? undefined : whole;
}

/** A feature of version 9 as version 10 writes it (decision 188): the transposition, an engine's, cells' Transpose's page, its semitones its `shift`. */
function featureV10(x: YamlValue): YamlValue {
  if (!isMap(x) || x.engine !== 'transpose') return x;
  const values = isMap(x.values) ? x.values : {};
  const shift = semis(values.semitones);
  const rest = Object.fromEntries(Object.entries(values).filter(([k, v]) => k !== 'semitones' && !(k === 'drums' && v === 'keep')));
  const next = { ...(shift ? { shift } : {}), ...rest };
  return { page: linkTo(TRANSPOSE_PAGE), ...(Object.keys(next).length ? { values: next } : {}) };
}
/** The seed's page of cells' Transpose (decision 188), what a transposition is a feature of. */
export const TRANSPOSE_PAGE = 'processors/seed/transpose';

/** A chain of version 9 as version 10 writes it: its event features by `featureV10`, layers alike. */
function chainV10(v: YamlValue): YamlValue {
  if (!isMap(v)) return v;
  const out: { [key: string]: YamlValue } = { ...v };
  if (Array.isArray(v.layers)) out.layers = v.layers.map(chainV10);
  if (Array.isArray(v.events)) out.events = v.events.map(featureV10);
  return out;
}

/**
 * A page of version 9 as version 10 writes it, or undefined where nothing changes (decision 188): every transposition
 * cells' Transpose, in a play's own features and every chain of a play's, a setup's and a chain's page.
 */
export function pageV10(fm: Map_): { [key: string]: YamlValue } | undefined {
  const kind = fm.kind;
  const next: { [key: string]: YamlValue } = {};
  for (const [k, x] of Object.entries(fm)) {
    if (kind === 'play' && k === 'events' && Array.isArray(x)) next.events = x.map(featureV10);
    else if ((kind === 'play' || kind === 'setup') && k === 'parts' && Array.isArray(x))
      next.parts = x.map((p) => (isMap(p) && p.chain !== undefined ? { ...p, chain: chainV10(p.chain) } : p));
    else next[k] = x;
  }
  const whole = kind === 'chain' ? (chainV10(next) as { [key: string]: YamlValue }) : next;
  return JSON.stringify(whole) === JSON.stringify(fm) ? undefined : whole;
}
