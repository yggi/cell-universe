/**
 * What a Circuit patch's numbers mean in seconds, Hz and semitones, each curve with its source, for a rendition of the
 * patch (`cells.ts`). None is measured on a Circuit yet: cell-universe#60 lists the recordings that replace them
 * (docs/circuit-engine.md, "Left to measure on hardware"). Change one and raise `CIRCUIT_CELLS_VERSION`.
 *
 * M: Novation's MiniNova User Guide, whose engine Novation says the Circuit's is based on and whose defaults are the
 * Circuit's. W: namirsab/circuit-tracks-tools webapp/js/audio/synth.js @ f064cee (MIT), a guess by ear or by eye.
 */
const MOST = 127;
const within = (v: number) => Math.max(0, Math.min(MOST, v));

/** An exponential from 0 at 0 through `mid` seconds at 64 to `end` at 127, never under a millisecond (a click). */
function seconds(mid: number, end: number): (v: number) => number {
  // (a·(e^(64k) − 1) = mid and a·(e^(127k) − 1) = end, k found by halving)
  let lo = 1e-4;
  let hi = 0.2;
  for (let i = 0; i < 60; i++) {
    const k = (lo + hi) / 2;
    if (Math.expm1(MOST * k) / Math.expm1(64 * k) < end / mid) lo = k;
    else hi = k;
  }
  const a = mid / Math.expm1(64 * lo);
  return (v) => Math.max(0.001, a * Math.expm1(within(v) * lo));
}

/** M: about 250 ms at 64, over 20 s at 127. */
export const attackSeconds = seconds(0.25, 20);
/** M: about 150 ms at 64; its end isn't given, taken as the attack's. */
export const decaySeconds = seconds(0.15, 20);
/** M: about 360 ms at 64, over 20 s at 127. */
export const releaseSeconds = seconds(0.36, 20);
/** M: 115 is about 1 s; its shape isn't given, taken as straight. */
export const glideSeconds = (v: number): number => within(v) / 115;

/** W: 20 Hz at 0, 20 kHz at 127, each step the same interval. */
export const cutoffHz = (v: number): number => 20 * 1000 ** (within(v) / MOST);
/** W: the filter's Q from 0.5 to 14.5, straight. */
export const resonanceQ = (v: number): number => 0.5 + (within(v) / MOST) * 14;
/** W: envelope 2 moves the cutoff five octaves at either end. */
export const ENV2_OCTAVES = 5;
/** W: an LFO at full depth moves the cutoff four octaves. */
export const MOD_OCTAVES = 4;
/** W: a modulation moves a pitch an octave at full depth, by the square of the depth. */
export const modSemitones = (depth: number): number => Math.sign(depth) * depth * depth * 12;

/** W: 0.05 Hz at 0, 30 Hz at 127; 0 stops it (Novation's Synth Engine Explained). */
export const lfoHz = (v: number): number => (v <= 0 ? 0 : 0.05 * 600 ** (within(v) / MOST));
/** A synced rate's length in beats, value 1 on, as its names say (`SYNC_RATES`). */
export const SYNC_BEATS: readonly number[] = [
  ...[1 / 12, 1 / 8, 1 / 6, 1 / 4, 1 / 3, 3 / 8, 1 / 2, 2 / 3, 3 / 4, 1, 4 / 3, 3 / 2, 2, 8 / 3, 3, 4, 16 / 3],
  ...[6, 8, 32 / 3, 12, 40 / 3, 16, 18, 56 / 3, 20, 64 / 3, 24, 28, 30, 32, 36, 42, 48, 64],
];

/** Novation: up to eight copies; how many a value gives isn't said, and six is the most played here. */
export const densityCopies = (v: number): number => Math.round((within(v) / MOST) * 6);
/** The copies' spread either side, in semitones: a guess, a quarter tone at most. */
export const detuneSemitones = (v: number): number => (within(v) / MOST) * 0.5;
/** A pulse's share of its cycle up, by its index: a guess, half at the centre. */
export const pulseShare = (v: number): number => 0.5 + ((within(v) - 64) / 64) * 0.45;
/** Novation: at multiples of 16 a harmonic up. */
export const syncRatio = (v: number): number => 1 + within(v) / 16;
/** Novation: pre- and post-FX levels, 1 dB a step round 64. */
export const levelGain = (v: number): number => 10 ** ((v - 64) / 20);
/** Semitones from a pitch's two fields: one a step, and fifty cents at either end. */
export const pitchSemitones = (semitones: number, cents: number): number => semitones - 64 + ((cents - 64) / 64) * 0.5;
