/**
 * A score performed (decision 069): each part of it on as many voices as are given it, each voice moved by semitones of
 * its own, the whole moved, at a tempo and a swing, looping or not; kept as a page like a mixer's preset (decision 056),
 * a processor of events whose engine is `perform`, its source the score. Pure.
 */
import { linkedPage, linkTo } from '../format/library';
import type { YamlValue } from '../format/yaml';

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
}

/** The engine a performance's page names. */
export const PERFORM_ENGINE = 'perform';
/** Whether a page is a kept performance: a processor of `perform`, its score's, read on its score's page (#272). */
export const isPerformancePage = (p: { readonly kind: string }): boolean => p.kind === 'processor' && (p as { readonly engine?: string }).engine === PERFORM_ENGINE;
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

/** A performance from a page's `parameters`; what isn't one passed by, every number kept in its range. */
export function performanceOf(meta: Readonly<Record<string, unknown>>): Performance {
  const p = meta.parameters && typeof meta.parameters === 'object' && !Array.isArray(meta.parameters) ? (meta.parameters as Record<string, unknown>) : {};
  const voices = Array.isArray(p.voices) ? p.voices : [];
  const voicings: Voicing[] = [];
  for (const v of voices) {
    if (!v || typeof v !== 'object') continue;
    const { part, to, transpose, knobs, chosen, sweeps, through } = v as Record<string, unknown>;
    if (typeof part !== 'string' || !/^\d+:\d+$/.test(part) || typeof to !== 'string' || !to) continue;
    const t = clampInt(transpose, -TRANSPOSE_RANGE, TRANSPOSE_RANGE, 0);
    const k = knobsOf(knobs);
    const c = chosenOf(chosen);
    const w = sweepsOf(sweeps);
    const by = typeof through === 'string' ? linkedPage(through) : undefined;
    voicings.push({
      part,
      to,
      ...(t ? { transpose: t } : {}),
      ...(by ? { through: by } : {}),
      ...(k ? { knobs: k } : {}),
      ...(c ? { chosen: c } : {}),
      ...(w ? { sweeps: w } : {}),
    });
  }
  return {
    voicings,
    transpose: clampInt(p.transpose, -TRANSPOSE_RANGE, TRANSPOSE_RANGE, 0),
    tempo: clamp(p.tempo, 0.25, 4, 1),
    swing: clamp(p.swing, 0.5, 0.75, 0.5),
    loop: p.loop === true,
    ...(typeof p.setup === 'string' && linkedPage(p.setup) ? { setup: linkedPage(p.setup)! } : {}),
  };
}

/** A performance's page: a processor of events, engine `perform`, its source the score it performs. */
export function performanceFrontmatter(title: string, added: string, score: string, p: Performance): { [key: string]: YamlValue } {
  return {
    kind: 'processor',
    title,
    tags: [PERFORMANCE_TAG],
    added,
    engine: PERFORM_ENGINE,
    stream: 'events',
    source: `[[${score}]]`,
    parameters: {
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
        ...(v.knobs && Object.keys(v.knobs).length ? { knobs: Object.fromEntries(Object.entries(v.knobs).map(([k, x]) => [k, shareOf(x)])) } : {}),
        ...(v.chosen && Object.keys(v.chosen).length ? { chosen: { ...v.chosen } } : {}),
        ...(v.sweeps && Object.keys(v.sweeps).length
          ? { sweeps: Object.fromEntries(Object.entries(v.sweeps).map(([k, w]) => [k, { step: w.step, values: w.values.map(shareOf) }])) }
          : {}),
      })),
    },
  };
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
