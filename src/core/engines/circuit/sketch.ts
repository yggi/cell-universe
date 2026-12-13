/**
 * A Circuit patch drawn from its bytes (decision 165): what a small picture of it needs, each a number from 0 to 1 or a
 * word, read where `PATCH_AT` says each field stands (Programmer's Reference Guide v3, pp. 13–15, read, not run on
 * hardware): its oscillators heard (their level in the mixer above 0) and the shape of each wave, its noise, its filter's
 * kind, frequency and resonance, its amp envelope, and its category's name.
 */
import { CATEGORIES } from './patch';
import { PATCH_AT } from './fields';

/** A wave's shape as a picture draws it. */
export type WaveShape = 'sine' | 'triangle' | 'saw' | 'square' | 'pulse' | 'digital';

export interface PatchSketch {
  /** The oscillators heard, loudest first. */
  readonly waves: readonly { readonly shape: WaveShape; readonly level: number }[];
  readonly noise: number;
  readonly filter: { readonly kind: 'low' | 'band' | 'high'; readonly frequency: number; readonly resonance: number };
  /** Env 1, the amp's: its attack, decay, sustain and release. */
  readonly amp: { readonly attack: number; readonly decay: number; readonly sustain: number; readonly release: number };
  readonly category: string;
}

/** `OSC_WAVES`' 30 by the shape each draws as. */
export function waveShape(wave: number): WaveShape {
  if (wave === 0 || wave === 14) return 'sine';
  if (wave === 1 || wave === 17) return 'triangle';
  if (wave === 2 || wave === 16 || (wave >= 3 && wave <= 11)) return 'saw';
  if (wave === 13) return 'square';
  if (wave === 12 || wave === 15) return 'pulse';
  return 'digital';
}

const unit = (v: number | undefined): number => Math.min(1, Math.max(0, (v ?? 0) / 127));

/** A patch's 340 bytes as its picture needs them. */
export function sketchOf(body: Uint8Array): PatchSketch {
  const at = (section: string, field: string) => body[PATCH_AT[section]![field]!];
  const waves = (['osc1', 'osc2'] as const)
    .map((o, i) => ({ shape: waveShape(at(o, 'Wave') ?? 2), level: unit(at('mixer', i ? 'Osc 2' : 'Osc 1')) }))
    .filter((w) => w.level > 0)
    .sort((a, b) => b.level - a.level);
  const type = at('filter', 'Type') ?? 1;
  return {
    waves,
    noise: unit(at('mixer', 'Noise')),
    filter: { kind: type < 2 ? 'low' : type < 4 ? 'band' : 'high', frequency: unit(at('filter', 'Frequency')), resonance: unit(at('filter', 'Resonance')) },
    amp: { attack: unit(at('env1', 'Attack')), decay: unit(at('env1', 'Decay')), sustain: unit(at('env1', 'Sustain')), release: unit(at('env1', 'Release')) },
    category: CATEGORIES[body[16] ?? 0] ?? 'None',
  };
}
