/** Test signals named by a few words, so a vector can describe its input instead of holding it: `sine 1000 0.5` at a rate. */

export interface Signal {
  readonly shape: 'sine' | 'impulse' | 'constant' | 'sweep';
  /** Hz for a sine, the end Hz for a sweep; unused otherwise. */
  readonly hz?: number;
  readonly amplitude: number;
  readonly rate: number;
  readonly frames: number;
}

export function signal(s: Signal): Float32Array {
  const out = new Float32Array(s.frames);
  for (let i = 0; i < s.frames; i++) {
    const t = i / s.rate;
    if (s.shape === 'sine') out[i] = s.amplitude * Math.sin(2 * Math.PI * (s.hz ?? 1000) * t);
    else if (s.shape === 'constant') out[i] = s.amplitude;
    else if (s.shape === 'impulse') out[i] = i === Math.floor(s.frames / 2) ? s.amplitude : 0;
    else {
      const k = (s.hz ?? s.rate / 2) / (s.frames / s.rate); // Hz per second, from 0
      out[i] = s.amplitude * Math.sin(Math.PI * k * t * t);
    }
  }
  return out;
}
