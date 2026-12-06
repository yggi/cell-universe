/**
 * The seed's recordings, made here (decision 049): drums, leads, pads, basses and effects synthesised by plain
 * arithmetic, so they are the project's own (CC0) and the same bytes on every machine. Only `+ - * /`, `Math.floor`,
 * `Math.abs`, `Math.round` and bit operations are used, each exact in IEEE 754: no `Math.sin`, `Math.exp` or `**`,
 * whose last bits may differ between engines. Pure.
 */

export const SEED_RATE = 44100;

/** sin(2π·phase), by a parabola refined once (max error under 0.1%), from operations that are exact everywhere. */
export function sine(phase: number): number {
  let x = phase - Math.floor(phase); // 0..1
  x = x < 0.5 ? x : x - 1; // -0.5..0.5
  const y = 8 * x - 16 * x * Math.abs(x);
  return 0.225 * (y * Math.abs(y) - y) + y;
}

/** A soft clip, tanh's shape by a rational (Padé) for |x| ≤ 3, held at ±1 beyond. */
export function soft(x: number): number {
  if (x >= 3) return 1;
  if (x <= -3) return -1;
  return (x * (27 + x * x)) / (27 + 9 * x * x);
}

/** A white noise, seeded (xorshift32): -1..1. */
export function noise(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5;
    s >>>= 0;
    return s / 2147483648 - 1;
  };
}

/** Equal temperament's ratios within an octave, written out, so a key's frequency needs no `**`. */
const SEMITONES = [
  1, 1.0594630943592953, 1.122462048309373, 1.189207115002721, 1.2599210498948732, 1.3348398541700344, 1.4142135623730951, 1.4983070768766815, 1.5874010519681994,
  1.6817928305074292, 1.7817974362806785, 1.8877486253633868,
];

/** A MIDI key's frequency, A4 (69) at 440 Hz. */
export function hz(key: number): number {
  const k = key - 69;
  const octave = Math.floor(k / 12);
  let f = 440 * SEMITONES[k - octave * 12]!;
  for (let o = 0; o < octave; o++) f *= 2;
  for (let o = 0; o > octave; o--) f /= 2;
  return f;
}

/** The factor a level is multiplied by each sample to fall by about 60 dB in `seconds` (first order: 1 − 6.9/n). */
const fall = (seconds: number) => 1 - 6.9 / (seconds * SEED_RATE);

/** A state-variable filter (Chamberlin's): low, band and high from one input, its cutoff and resonance per sample. */
function svf() {
  let low = 0;
  let band = 0;
  return (x: number, cutoff: number, q: number) => {
    const f = 2 * sine(Math.min(cutoff, SEED_RATE / 6) / SEED_RATE / 2); // 2·sin(π·fc/fs)
    low += f * band;
    const high = x - low - q * band;
    band += f * high;
    return { low, band, high };
  };
}

/** A sawtooth with its step smoothed (polyBLEP), at a phase and a phase step. */
function saw(phase: number, dt: number): number {
  const t = phase - Math.floor(phase);
  let v = 2 * t - 1;
  if (t < dt) {
    const u = t / dt;
    v -= u + u - u * u - 1;
  } else if (t > 1 - dt) {
    const u = (t - 1) / dt;
    v -= u * u + u + u + 1;
  }
  return v;
}

/** A pulse of a width, two smoothed saws apart. */
const pulse = (phase: number, dt: number, width: number) => 0.5 * (saw(phase, dt) - saw(phase + width, dt));

/** `seconds` of silence to fill, and its fade out over the last `tail` seconds so nothing ends on a click. */
function frames(seconds: number): Float32Array {
  return new Float32Array(Math.round(seconds * SEED_RATE));
}
function finish(out: Float32Array, peak = 0.89, tail = 0.01): Float32Array {
  const n = Math.round(tail * SEED_RATE);
  for (let i = 0; i < n && i < out.length; i++) out[out.length - 1 - i]! *= i / n;
  let max = 0;
  for (const v of out) max = Math.max(max, Math.abs(v));
  if (max > 0) for (let i = 0; i < out.length; i++) out[i]! *= peak / max;
  return out;
}

// --- drums ----------------------------------------------------------------------------------------------------------

export function kick(): Float32Array {
  const out = frames(0.6);
  let phase = 0;
  let pitch = 1;
  let amp = 1;
  let click = 1;
  const n = noise(7);
  const pf = fall(0.12);
  const af = fall(0.55);
  const cf = fall(0.006);
  for (let i = 0; i < out.length; i++) {
    phase += (45 + 120 * pitch) / SEED_RATE;
    out[i] = soft(1.6 * sine(phase) * amp) + 0.25 * n() * click;
    pitch *= pf;
    amp *= af;
    click *= cf;
  }
  return finish(out);
}

export function snare(): Float32Array {
  const out = frames(0.35);
  const n = noise(11);
  const f = svf();
  let p1 = 0;
  let p2 = 0;
  let tone = 1;
  let rattle = 1;
  const tf = fall(0.12);
  const rf = fall(0.28);
  for (let i = 0; i < out.length; i++) {
    p1 += 185 / SEED_RATE;
    p2 += 330 / SEED_RATE;
    const body = (0.6 * sine(p1) + 0.3 * sine(p2)) * tone;
    const hiss = f(n(), 2500, 1.2).band * rattle;
    out[i] = body + 0.8 * hiss;
    tone *= tf;
    rattle *= rf;
  }
  return finish(out);
}

function hat(seconds: number, seed: number): Float32Array {
  const out = frames(seconds);
  const n = noise(seed);
  const f = svf();
  let amp = 1;
  const af = fall(seconds);
  // six square partials, as a metal's inharmonic ring, under the noise
  const ratios = [2, 3, 4.16, 5.43, 6.79, 8.21];
  const phases = ratios.map(() => 0);
  for (let i = 0; i < out.length; i++) {
    let metal = 0;
    ratios.forEach((r, k) => {
      phases[k]! += (r * 205) / SEED_RATE;
      metal += phases[k]! - Math.floor(phases[k]!) < 0.5 ? 1 : -1;
    });
    const x = n() + 0.03 * metal;
    out[i] = f(x, 3000, 1.4).high * amp;
    amp *= af;
  }
  return finish(out);
}
export const closedHat = (): Float32Array => hat(0.08, 13);
export const openHat = (): Float32Array => hat(0.45, 17);

export function clap(): Float32Array {
  const out = frames(0.4);
  const n = noise(19);
  const f = svf();
  let tail = 0;
  const tf = fall(0.25);
  for (let i = 0; i < out.length; i++) {
    const t = i / SEED_RATE;
    // three bursts 10 ms apart, then the room
    const burst = t < 0.03 ? 1 - ((t * 100) % 1) : 0;
    if (t >= 0.02 && tail === 0) tail = 1;
    const env = Math.max(burst, tail * 0.7);
    out[i] = f(n(), 1200, 0.6).band * env;
    if (tail) tail *= tf;
  }
  return finish(out);
}

function tom(start: number, end: number, seconds: number): Float32Array {
  const out = frames(seconds);
  let phase = 0;
  let pitch = 1;
  let amp = 1;
  const pf = fall(seconds / 2);
  const af = fall(seconds);
  for (let i = 0; i < out.length; i++) {
    phase += (end + (start - end) * pitch) / SEED_RATE;
    out[i] = soft(1.2 * sine(phase)) * amp;
    pitch *= pf;
    amp *= af;
  }
  return finish(out);
}
export const lowTom = (): Float32Array => tom(130, 85, 0.5);
export const highTom = (): Float32Array => tom(220, 150, 0.4);

export function rim(): Float32Array {
  const out = frames(0.08);
  const n = noise(23);
  const f = svf();
  let p = 0;
  let amp = 1;
  const af = fall(0.05);
  for (let i = 0; i < out.length; i++) {
    p += 1700 / SEED_RATE;
    out[i] = (0.7 * sine(p) + 0.5 * f(n(), 3000, 0.5).band) * amp;
    amp *= af;
  }
  return finish(out);
}

export function cowbell(): Float32Array {
  const out = frames(0.4);
  const f = svf();
  let p1 = 0;
  let p2 = 0;
  let amp = 1;
  const af = fall(0.35);
  for (let i = 0; i < out.length; i++) {
    p1 += 540 / SEED_RATE;
    p2 += 800 / SEED_RATE;
    const x = pulse(p1, 540 / SEED_RATE, 0.5) + pulse(p2, 800 / SEED_RATE, 0.5);
    out[i] = f(x, 900, 0.5).band * amp;
    amp *= af;
  }
  return finish(out);
}

// --- pitched: every one at a key named in its title ------------------------------------------------------------------

/** An envelope's level at a frame: attack, then decay to a sustain, released at `release` frames from the end. */
function adsr(seconds: number, a: number, d: number, s: number, r: number): Float32Array {
  const n = Math.round(seconds * SEED_RATE);
  const out = new Float32Array(n);
  const A = Math.max(1, Math.round(a * SEED_RATE));
  const R = Math.max(1, Math.round(r * SEED_RATE));
  const df = fall(d);
  let level = 0;
  let decay = 1;
  for (let i = 0; i < n; i++) {
    if (i < A) level = i / A;
    else {
      decay *= df;
      level = s + (1 - s) * decay;
    }
    const left = n - i;
    out[i] = left < R ? (level * left) / R : level;
  }
  return out;
}

export function sawLead(key = 60): Float32Array {
  const seconds = 1.2;
  const out = frames(seconds);
  const env = adsr(seconds, 0.005, 0.3, 0.7, 0.15);
  const f = svf();
  const fq = hz(key);
  let a = 0;
  let b = 0.37;
  let cut = 1;
  const cf = fall(0.6);
  for (let i = 0; i < out.length; i++) {
    a += fq / SEED_RATE;
    b += (fq * 1.006) / SEED_RATE;
    const x = saw(a, fq / SEED_RATE) + saw(b, (fq * 1.006) / SEED_RATE);
    out[i] = f(x, 900 + 4000 * cut, 0.6).low * env[i]!;
    cut *= cf;
  }
  return finish(out);
}

export function squareLead(key = 72): Float32Array {
  const seconds = 1.2;
  const out = frames(seconds);
  const env = adsr(seconds, 0.01, 0.2, 0.8, 0.2);
  const f = svf();
  const fq = hz(key);
  let p = 0;
  let lfo = 0;
  for (let i = 0; i < out.length; i++) {
    lfo += 5.5 / SEED_RATE;
    const depth = i > 0.25 * SEED_RATE ? 0.006 : 0; // vibrato after a quarter second
    const step = (fq * (1 + depth * sine(lfo))) / SEED_RATE;
    p += step;
    out[i] = f(pulse(p, step, 0.35), 3500, 0.8).low * env[i]!;
  }
  return finish(out);
}

export function warmPad(key = 57): Float32Array {
  const seconds = 2.5;
  const out = frames(seconds);
  const env = adsr(seconds, 0.6, 1, 0.8, 0.8);
  const f = svf();
  const fq = hz(key);
  const detune = [0.994, 0.998, 1, 1.003, 1.007, 2.004];
  const phases = detune.map((_, k) => k / detune.length);
  let lfo = 0;
  for (let i = 0; i < out.length; i++) {
    let x = 0;
    detune.forEach((d, k) => {
      phases[k]! += (fq * d) / SEED_RATE;
      x += saw(phases[k]!, (fq * d) / SEED_RATE) * (k === 5 ? 0.4 : 1);
    });
    lfo += 0.3 / SEED_RATE;
    out[i] = f(x, 1200 + 500 * sine(lfo), 1).low * env[i]!;
  }
  return finish(out, 0.8);
}

export function glassPad(key = 69): Float32Array {
  const seconds = 2.5;
  const out = frames(seconds);
  const env = adsr(seconds, 0.4, 1.5, 0.6, 0.9);
  const fq = hz(key);
  let c = 0;
  let m = 0;
  let index = 1;
  const xf = fall(2);
  for (let i = 0; i < out.length; i++) {
    m += (fq * 3.5) / SEED_RATE;
    c += fq / SEED_RATE;
    const octave = sine(c * 2);
    out[i] = (sine(c + 0.25 * index * sine(m)) + 0.3 * octave) * env[i]!;
    index *= xf;
  }
  return finish(out, 0.8);
}

export function subBass(key = 33): Float32Array {
  const seconds = 0.9;
  const out = frames(seconds);
  const env = adsr(seconds, 0.004, 0.4, 0.85, 0.12);
  const fq = hz(key);
  let p = 0;
  for (let i = 0; i < out.length; i++) {
    p += fq / SEED_RATE;
    out[i] = soft(1.4 * (sine(p) + 0.2 * sine(2 * p))) * env[i]!;
  }
  return finish(out);
}

export function acidBass(key = 33): Float32Array {
  const seconds = 0.6;
  const out = frames(seconds);
  const env = adsr(seconds, 0.003, 0.25, 0.6, 0.06);
  const f = svf();
  const fq = hz(key);
  let p = 0;
  let cut = 1;
  const cf = fall(0.25);
  for (let i = 0; i < out.length; i++) {
    p += fq / SEED_RATE;
    out[i] = soft(2 * f(saw(p, fq / SEED_RATE), 250 + 2800 * cut, 0.15).low) * env[i]!;
    cut *= cf;
  }
  return finish(out);
}

// --- effects ---------------------------------------------------------------------------------------------------------

export function riser(): Float32Array {
  const seconds = 2;
  const out = frames(seconds);
  const n = noise(29);
  const f = svf();
  let p = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / out.length;
    p += (200 + 1800 * t * t) / SEED_RATE;
    out[i] = (0.6 * f(n(), 400 + 6000 * t, 0.5).band + 0.3 * sine(p)) * t;
  }
  return finish(out, 0.89, 0.005);
}

export function zap(): Float32Array {
  const out = frames(0.3);
  let p = 0;
  let pitch = 1;
  let amp = 1;
  const pf = fall(0.05);
  const af = fall(0.3);
  for (let i = 0; i < out.length; i++) {
    const step = (60 + 3000 * pitch) / SEED_RATE;
    p += step;
    out[i] = saw(p, step) * amp;
    pitch *= pf;
    amp *= af;
  }
  return finish(out);
}

export function impact(): Float32Array {
  const out = frames(1.5);
  const n = noise(31);
  const f = svf();
  let p = 0;
  let pitch = 1;
  let amp = 1;
  let crack = 1;
  const pf = fall(0.4);
  const af = fall(1.4);
  const cf = fall(0.25);
  for (let i = 0; i < out.length; i++) {
    p += (35 + 60 * pitch) / SEED_RATE;
    out[i] = soft(2 * sine(p) * amp) + 0.4 * f(n(), 1500, 0.8).low * crack;
    pitch *= pf;
    amp *= af;
    crack *= cf;
  }
  return finish(out);
}
