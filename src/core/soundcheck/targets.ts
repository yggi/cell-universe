/**
 * What a soundcheck holds a sound to (decision 097): where a track's loudest note should peak, how far a note may be off
 * its pitch, how loud the silence between notes may be and how far mains hum may stand over it. Each a setting kept with
 * the library (`soundcheck-*`), these its defaults. Pure.
 */

export interface SoundcheckTargets {
  /** The window a track's peaks should land in, dBFS: under `peakLow` is quiet, over `peakHigh` hot. */
  readonly peakLow: number;
  readonly peakHigh: number;
  /** How far a note may be off the one played, cents. */
  readonly cents: number;
  /** The loudest the silence before a note may be, dBFS RMS. */
  readonly floor: number;
  /** How far mains hum (50 or 60 Hz and its harmonics) may stand over the silence around it, dB. */
  readonly hum: number;
}

export const SOUNDCHECK_DEFAULTS: SoundcheckTargets = { peakLow: -18, peakHigh: -6, cents: 10, floor: -70, hum: 10 };

/** The settings' keys, by target. */
export const SOUNDCHECK_KEYS: { readonly [K in keyof SoundcheckTargets]: string } = {
  peakLow: 'soundcheck-peak-low',
  peakHigh: 'soundcheck-peak-high',
  cents: 'soundcheck-cents',
  floor: 'soundcheck-floor',
  hum: 'soundcheck-hum',
};

/** The targets from settings read by key; anything missing, not a number, or a window upside down falls back to its default. */
export function targetsOf(get: (key: string) => unknown): SoundcheckTargets {
  const out = { ...SOUNDCHECK_DEFAULTS };
  for (const k of Object.keys(SOUNDCHECK_KEYS) as (keyof SoundcheckTargets)[]) {
    const v = get(SOUNDCHECK_KEYS[k]);
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
  }
  if (out.peakLow >= out.peakHigh) ((out.peakLow = SOUNDCHECK_DEFAULTS.peakLow), (out.peakHigh = SOUNDCHECK_DEFAULTS.peakHigh));
  return out;
}
