// Levels and the flow of time, as the ui layer's live pictures draw them (cell-universe decision 093, staged for
// cell-ui's ui layer, decision 061). A level is drawn by its decibels, mirrored about the middle: the floor at the
// middle, full scale at the edges, so a trigger in dBFS is one line across a waveform and a meter alike. Time flows
// right to left, the newest at the right, compressed by the log of its age so the last second is wide and the last
// minute still in view.

/** The quietest level drawn, dBFS: the middle line. */
export const FLOOR = -60;

/** Where a level's colour turns: silent below, good, look, and clipping near full scale. */
export const ZONES = { silent: -48, look: -12, hot: -3 } as const;

export const dbOf = (amplitude: number): number => (amplitude > 0 ? 20 * Math.log10(amplitude) : -Infinity);

/** How far from the middle a level reaches, 0 (the floor or under) to 1 (full scale or over). */
export const reach = (db: number, floor = FLOOR): number => (db >= 0 ? 1 : db <= floor || Number.isNaN(db) ? 0 : (db - floor) / -floor);

/** The level a reach stands for, dBFS. */
export const dbAt = (u: number, floor = FLOOR): number => floor + Math.min(1, Math.max(0, u)) * -floor;

/** A sample's height from the middle, signed, -1 to 1, by its decibels. */
export const heightOf = (v: number, floor = FLOOR): number => Math.sign(v) * reach(dbOf(Math.abs(v)), floor);

/**
 * Where an age (seconds ago) falls across `width`, the newest at the right edge: by the log of `1 + age / knee`, so a
 * knee of a quarter second gives the last second about a third of a 30 s span.
 */
export function xOfAge(age: number, span: number, width: number, knee = 0.25): number {
  const a = Math.min(span, Math.max(0, age));
  return width * (1 - Math.log1p(a / knee) / Math.log1p(span / knee));
}

/** The age at `x` across `width`: `xOfAge`'s inverse. */
export function ageOfX(x: number, span: number, width: number, knee = 0.25): number {
  const f = 1 - Math.min(width, Math.max(0, x)) / width;
  return knee * Math.expm1(f * Math.log1p(span / knee));
}

/** The ages worth a tick within a span: a few round numbers of seconds. */
export const ticksIn = (span: number): number[] => [0.25, 1, 2, 5, 10, 20, 30, 60, 120, 300, 600, 1800, 3600].filter((t) => t < span * 0.98);

/** An age as a tick says it. */
export const ageWord = (s: number): string => (s < 1 ? `${Math.round(s * 1000)} ms` : s < 60 ? `${s} s` : s < 3600 ? `${s / 60} min` : `${s / 3600} h`);

/** A level as a readout says it: one decimal (or `digits`), a true minus, `−∞` for silence. */
export const dbWord = (db: number, digits = 1): string => {
  if (db === -Infinity || db < -99) return '−∞';
  const n = Math.abs(db).toFixed(digits);
  return `${Number(n) === 0 ? '' : db < 0 ? '−' : '+'}${n}`;
};

/** A gain or a level with its unit, as a field's value says it: `+1.5 dB`, `−12 dB`, `0.0 dB`. */
export const dbSaid = (db: number, digits = 1, unit = 'dB'): string => `${dbWord(db, digits)} ${unit}`;
