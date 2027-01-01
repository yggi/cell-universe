/**
 * A feature's face (the one stage, step 1): what a processor of events, an instrument or a processor of audio shows to be
 * played, as data, so one card draws every feature of a chain alike. A face is its parameters, each a range, a choice or a
 * flag with its value now, plus a widget where it has one of its own (a step sequencer's steps). Gathered from what
 * already declares them: an event processor's parameters (decision 183), an instrument of cells' knobs (decision 105), a
 * device voice's knobs (decision 117) and a processor of audio's `free()`s (decision 180). Pure.
 */
import type { YamlValue } from '../format/yaml';
import type { EventProcessor } from '../events/processors';

/** What a parameter may be: numbers between two ends (on a step, with a unit), one of a few words, or on and off. */
export type FaceDomain =
  | {
      readonly kind: 'range';
      readonly lo: number;
      readonly hi: number;
      readonly step?: number;
      readonly unit?: string;
      /** Turned evenly by ratio (a frequency): both ends above 0. */ readonly log?: boolean;
    }
  | { readonly kind: 'choice'; readonly choices: readonly string[] }
  | { readonly kind: 'flag' };

/** A parameter on a face: its name (its key where it is kept), its label, what it does, its value now and where it rests. */
export interface FaceParam {
  readonly name: string;
  readonly label: string;
  readonly about?: string;
  readonly domain: FaceDomain;
  readonly value: number | string | boolean;
  readonly rest?: number | string | boolean;
  /** Not heard as it turns (a load moves it), and why. */
  readonly later?: string;
  /** Not known yet: `value` is only where a hand starts from. */
  readonly unknown?: true;
  /** Set elsewhere alone, and where (a device's menu, decision 227): said, never turned. */
  readonly fixed?: string;
}

/** A widget of a feature's own beside its parameters. */
export type FaceWidget = { readonly kind: 'steps'; readonly steps: readonly (number | null)[]; readonly accents: readonly number[] };

export interface Face {
  readonly params: readonly FaceParam[];
  readonly widget?: FaceWidget;
  /** Values the face draws no control for (a list it has no widget for), said as they are. */
  readonly said?: readonly { readonly label: string; readonly value: string; readonly about?: string }[];
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** Where a parameter's value stands, 0 to 1: a range's share, a choice's place among its choices, a flag off or on. */
export function shareOf(p: FaceParam, value: FaceParam['value'] = p.value): number {
  const d = p.domain;
  if (d.kind === 'range') {
    if (d.hi === d.lo) return 0;
    if (logged(d)) return clamp(Math.log(Number(value) / d.lo) / Math.log(d.hi / d.lo), 0, 1);
    return clamp((Number(value) - d.lo) / (d.hi - d.lo), 0, 1);
  }
  if (d.kind === 'choice') return d.choices.length > 1 ? Math.max(0, d.choices.indexOf(String(value))) / (d.choices.length - 1) : 0;
  return value ? 1 : 0;
}

/** A range's value at a share, on its step (a hundredth of its span where it has none). */
export function valueAt(p: FaceParam, share: number): number {
  const d = p.domain;
  if (d.kind !== 'range') return share;
  const raw = logged(d) ? d.lo * Math.pow(d.hi / d.lo, clamp(share, 0, 1)) : d.lo + clamp(share, 0, 1) * (d.hi - d.lo);
  const step = d.step ?? stepOf(d);
  const on = step > 0 ? d.lo + Math.round((raw - d.lo) / step) * step : raw;
  // (no float's tail: a step of 0.01 gives 0.37, not 0.37000000000000005)
  return clamp(Number(on.toFixed(decimals(step))), d.lo, d.hi);
}

/** A range's step where it says none: a power of ten near a hundredth of its span (0.01 over 0.05 to 1). */
const stepOf = (d: { readonly lo: number; readonly hi: number }): number => (d.hi > d.lo ? Math.pow(10, Math.ceil(Math.log10((d.hi - d.lo) / 100))) : 1);

const logged = (d: { readonly lo: number; readonly hi: number; readonly log?: boolean }): boolean => !!d.log && d.lo > 0 && d.hi > d.lo;

const decimals = (step: number): number => (Number.isInteger(step) ? 0 : Math.min(6, Math.max(0, Math.ceil(-Math.log10(step) - 1e-9))));

/** A value as the face reads it out: a range on its step with its unit, a choice as it is, a flag on or off. */
export function readoutOf(p: FaceParam, value: FaceParam['value'] = p.value): string {
  const d = p.domain;
  if (p.unknown) return '–';
  if (d.kind === 'flag') return value ? 'on' : 'off';
  if (d.kind === 'choice') return String(value);
  const n = Number(value);
  const step = d.step ?? stepOf(d);
  const shown = Number.isFinite(n) ? n.toFixed(decimals(step)) : '–';
  return d.unit ? `${shown} ${d.unit}` : shown;
}

const whole = (x: unknown): boolean => typeof x === 'number' && Number.isInteger(x);

/** An event processor's face from its declared parameters and its page's values: a list a widget draws or is said as it is. */
export function eventFace(processor: EventProcessor, values: Readonly<Record<string, YamlValue>>): Face {
  const params: FaceParam[] = [];
  const said: { label: string; value: string; about?: string }[] = [];
  const steps = processor.widget === 'steps' ? values.steps : undefined;
  for (const p of processor.parameters) {
    const v = values[p.name] ?? p.default;
    const about = p.about;
    if (p.choices) params.push({ name: p.name, label: p.label, about, domain: { kind: 'choice', choices: p.choices }, value: String(v), rest: String(p.default) });
    else if (typeof p.default === 'boolean') params.push({ name: p.name, label: p.label, about, domain: { kind: 'flag' }, value: v === true, rest: p.default });
    else if (typeof p.default === 'number' && p.min !== undefined && p.max !== undefined) {
      const step = whole(p.min) && whole(p.max) && whole(p.default) ? 1 : undefined;
      params.push({ name: p.name, label: p.label, about, domain: { kind: 'range', lo: p.min, hi: p.max, ...(step ? { step } : {}) }, value: Number(v), rest: p.default });
    } else if (!(processor.widget === 'steps' && (p.name === 'steps' || p.name === 'accents')))
      said.push({ label: p.label, value: Array.isArray(v) ? v.map((x) => (x === null ? '·' : String(x))).join(' ') : v === null ? '–' : String(v), about });
  }
  const widget: FaceWidget | undefined = Array.isArray(steps)
    ? {
        kind: 'steps',
        steps: steps.map((s) => (typeof s === 'number' ? s : null)),
        accents: Array.isArray(values.accents) ? values.accents.filter((a): a is number => typeof a === 'number') : [],
      }
    : undefined;
  return { params, ...(widget ? { widget } : {}), ...(said.length ? { said } : {}) };
}

/** A knob of an instrument (of cells, or a device voice's share): its name, its value 0 to 1, where it rests, whether it is heard as it turns. */
export interface KnobLike {
  readonly name: string;
  readonly label?: string;
  readonly value: number;
  readonly live?: boolean;
  readonly why?: string;
}

/** Knobs as a face: each a share from 0 to 1, its value as turned where it is, else where it rests. */
export const knobFace = <K extends KnobLike>(knobs: readonly K[], valueOf: (k: K) => number = (k) => k.value): FaceParam[] =>
  knobs.map((k) => ({
    name: k.name,
    label: k.label ?? k.name,
    domain: { kind: 'range', lo: 0, hi: 1, step: 0.01 },
    value: valueOf(k),
    rest: k.value,
    ...(k.live === false ? { later: k.why ?? 'a load moves it' } : {}),
  }));

/** A processor of audio's control (a `free()` of its piece): its place among them, its cell, what it is and its range. */
export interface FreeLike {
  readonly index: number;
  readonly cell: string;
  /** What it sets in its cell, short (`erase`, `lpf`): its name where its cell has more than one. */
  readonly key?: string;
  readonly label: string;
  readonly lo: number;
  readonly hi: number;
  readonly step: number;
  readonly unit?: string;
  readonly value: number;
  readonly scale?: string;
  /** Named choices, one a whole value from `lo`. */
  readonly choices?: readonly string[];
}

/**
 * The word a control was kept under before cells v0.41.0 named what it sets (cells#1282: `gaps`, `figure` where it said
 * `choice`; `invert`, `drop`, `spread` where it said `voicing`): plays keep values under those names, so they still do.
 */
const VOICED = new Set(['invert', 'drop', 'spread']);
const keptWord = (c: FreeLike): string | undefined => (c.scale === 'choice' ? 'choice' : c.key && VOICED.has(c.key) ? 'voicing' : c.key);

/** A processor of audio's control's name where it is used (decision 186's values): its cell, with what it sets where its cell has more. */
export const freeKeyOf = <C extends FreeLike>(c: C, controls: readonly C[]): string => {
  const base = (x: C) => (controls.filter((y) => y.cell === x.cell).length > 1 && x.key ? `${x.cell} ${keptWord(x)}` : x.cell);
  // (two of a cell setting the same, as an arpeggiator's two choices: the later ones counted, `arp choice 2`)
  const same = controls.filter((x) => base(x) === base(c));
  const at = same.indexOf(c);
  return at > 0 ? `${base(c)} ${at + 1}` : base(c);
};

/** A processor of audio's controls set where it is used, by their names, as the piece takes them: by place, each its value. */
export function freeValuesOf<C extends FreeLike>(
  controls: readonly C[],
  values: Readonly<Record<string, unknown>> | undefined,
): { readonly index: number; readonly value: number }[] {
  if (!values) return [];
  return controls.flatMap((c) => {
    const v = values[freeKeyOf(c, controls)];
    if (typeof v === 'number' && Number.isFinite(v)) return [{ index: c.index, value: clamp(v, c.lo, c.hi) }];
    if (typeof v === 'string' && c.choices?.includes(v)) return [{ index: c.index, value: freeValue(c, v) }];
    return [];
  });
}

/** A processor's controls written as text (a braid's steps) set where it is used, by place: each as it is written there. */
export const freeTextsOf = <C extends FreeLike>(
  controls: readonly C[],
  values: Readonly<Record<string, unknown>> | undefined,
): { readonly index: number; readonly value: string }[] =>
  controls.flatMap((c) => {
    const v = c.scale === 'text' ? values?.[freeKeyOf(c, controls)] : undefined;
    return typeof v === 'string' ? [{ index: c.index, value: v }] : [];
  });

/**
 * What a control is called on a face, in a performer's words: cells names a control by what it sets (`by`, `laps`,
 * `even`) and a keypad only `choice`, so a keypad is named by its choices and a few of cells' words by what they do.
 * (cells has no name a text gives its own control yet: yggi/cells#1282; till then, this table.)
 */
const WORDS: Readonly<Record<string, string>> = { by: 'rate', laps: 'octaves', legato: 'gate', even: 'mode', euclid: 'hits', swing: 'swing', step: 'drift' };
const CHOICES: Readonly<Record<string, string>> = {
  'latch gaps': 'latch',
  'lowest each': 'chord on',
  'up down updown played pick': 'order',
  'nearest down up off': 'snap',
};
/** A voicing's counts in the order the seed's Chords writes them, `spread(invert(&shape, n), m)` (cells#1247). */
const VOICINGS = ['inversion', 'spread', 'drop'];
const wordOf = <C extends FreeLike>(c: C, controls: readonly C[]): string | undefined => {
  const choice = c.choices?.length ? CHOICES[c.choices.join(' ')] : undefined;
  if (choice) return choice;
  if (c.key === 'voicing') return VOICINGS[controls.filter((x) => x.cell === c.cell && x.key === 'voicing').indexOf(c)];
  return c.key ? WORDS[c.key] : undefined;
};

/** A control's label on a face: its performer's word where it has one, else what it sets (`lpf`) where no other control sets the same, else its cell with it (`tape erase`), else its cell. */
const freeLabelOf = <C extends FreeLike>(c: C, controls: readonly C[]): string => {
  const word = wordOf(c, controls);
  if (word && controls.filter((x) => wordOf(x, controls) === word).length === 1) return word;
  const short = (x: C) => (controls.filter((y) => y.cell === x.cell).length > 1 && x.key ? x.key : x.cell);
  return controls.filter((x) => short(x) === short(c)).length > 1 ? freeKeyOf(c, controls) : short(c);
};

/** A processor of audio's controls as a face, named by their place (`0`, `1`, …), labelled by what they set; a keypad's as a choice. */
export const freeFace = <C extends FreeLike>(controls: readonly C[], valueOf: (c: C) => number = (c) => c.value): FaceParam[] =>
  controls.map((c): FaceParam => {
    const base = { name: String(c.index), label: freeLabelOf(c, controls), about: c.label };
    if (c.choices?.length) {
      const at = (v: number) => c.choices![clamp(Math.round(v - c.lo), 0, c.choices!.length - 1)]!;
      return { ...base, domain: { kind: 'choice', choices: c.choices }, value: at(valueOf(c)), rest: at(c.value) };
    }
    return {
      ...base,
      domain: { kind: 'range', lo: c.lo, hi: c.hi, ...(c.step > 0 ? { step: c.step } : {}), ...(c.unit ? { unit: c.unit } : {}), ...(c.scale === 'log' ? { log: true } : {}) },
      value: valueOf(c),
      rest: c.value,
    };
  });

/** A face's value for a processor of audio's control as the piece takes it: a choice its whole value from `lo`. */
export function freeValue(c: FreeLike, value: FaceParam['value']): number {
  if (c.choices?.length && typeof value === 'string') return c.lo + Math.max(0, c.choices.indexOf(value));
  return Number(value);
}

/** A step sequencer's steps changed: one step's semitones set (null a rest), one added at the end, or the last taken off (one at least). */
export function stepsWith(steps: readonly (number | null)[], change: { readonly at: number; readonly to: number | null } | 'add' | 'drop'): (number | null)[] {
  if (change === 'add') return [...steps, steps.at(-1) ?? 0];
  if (change === 'drop') return steps.length > 1 ? steps.slice(0, -1) : [...steps];
  return steps.map((s, i) => (i === change.at ? (change.to === null ? null : clamp(Math.round(change.to), -48, 48)) : s));
}

/** Accents with one step's turned (steps counted from 1), in order. */
export const accentsWith = (accents: readonly number[], step: number): number[] =>
  (accents.includes(step) ? accents.filter((a) => a !== step) : [...accents, step]).sort((a, b) => a - b);
