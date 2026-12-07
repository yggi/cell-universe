/**
 * A score performed (decision 069): each part of it on as many voices as are given it, each voice moved by semitones of
 * its own, the whole moved, at a tempo and a swing, looping or not; kept as a page like a mixer's preset (decision 056),
 * a processor of events whose engine is `perform`, its source the score. Pure.
 */
import type { YamlValue } from '../format/yaml';

/** A part played on a voice: the part's id (`track:channel`), the target's (`devices/circuit-tracks#synth2`, an instrument's page, `browser`), semitones of its own. */
export interface Voicing {
  readonly part: string;
  readonly to: string;
  readonly transpose?: number;
}

export interface Performance {
  readonly voicings: readonly Voicing[];
  /** Semitones, the whole score's, drums kept on their keys. */
  readonly transpose: number;
  /** 1 is as written. */
  readonly tempo: number;
  /** 0.5 is straight, to 0.75. */
  readonly swing: number;
  readonly loop: boolean;
}

/** The engine a performance's page names. */
export const PERFORM_ENGINE = 'perform';
export const PERFORMANCE_TAG = 'performance';

export const TRANSPOSE_RANGE = 48;

/** The page a voice's id names, where it names one: a device's voice is `<device page>#<voice>`, an instrument its page; this browser none. */
export const voicePage = (id: string): string | undefined => (id === 'browser' || !id ? undefined : id.split('#')[0]);
const clampInt = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : d);
const clamp = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

export const plainPerformance = (voicings: readonly Voicing[] = []): Performance => ({ voicings, transpose: 0, tempo: 1, swing: 0.5, loop: false });

/** A performance from a page's `parameters`; what isn't one passed by, every number kept in its range. */
export function performanceOf(meta: Readonly<Record<string, unknown>>): Performance {
  const p = meta.parameters && typeof meta.parameters === 'object' && !Array.isArray(meta.parameters) ? (meta.parameters as Record<string, unknown>) : {};
  const voices = Array.isArray(p.voices) ? p.voices : [];
  const voicings: Voicing[] = [];
  for (const v of voices) {
    if (!v || typeof v !== 'object') continue;
    const { part, to, transpose } = v as Record<string, unknown>;
    if (typeof part !== 'string' || !/^\d+:\d+$/.test(part) || typeof to !== 'string' || !to) continue;
    const t = clampInt(transpose, -TRANSPOSE_RANGE, TRANSPOSE_RANGE, 0);
    voicings.push({ part, to, ...(t ? { transpose: t } : {}) });
  }
  return {
    voicings,
    transpose: clampInt(p.transpose, -TRANSPOSE_RANGE, TRANSPOSE_RANGE, 0),
    tempo: clamp(p.tempo, 0.25, 4, 1),
    swing: clamp(p.swing, 0.5, 0.75, 0.5),
    loop: p.loop === true,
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
      voices: p.voicings.map((v) => ({ part: v.part, to: v.to, ...(v.transpose ? { transpose: v.transpose } : {}) })),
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
