/**
 * The colour a recording's sound casts (decision 084): along its time, each column the hue of the pitch it holds (by
 * the hub's pitch-colour contract, through cell-ui), as saturated as the pitch is clear and the column loud, so a note
 * casts its shade and noise or silence stays grey. Measured a few columns at a time, so a long view never holds the
 * page: `step` measures the next ones and says whether any are left.
 */
import { estimatePitch, maxChroma, midiOf, oklchRgb, pitchHue } from '@yggi/cell-ui/dsp';

/** One column: its pitch's hue (degrees), its saturation 0 to 1, and its span's lowest and highest sample. */
export interface HueColumn {
  readonly hue: number;
  readonly sat: number;
  readonly lo: number;
  readonly hi: number;
}

const WINDOW = 2048;

/** The most vivid chroma at each whole degree, for a lightness: worked out once a lightness. */
const vivid = new Map<number, Float32Array>();

/**
 * A hue (degrees, the hub's pitch-colour v2: an OKLCH hue) as a CSS colour at `light` (OKLCH, 0 to 1), its chroma `sat`
 * (0 to 1) of the most vivid sRGB shows there: a grey at 0, as light whatever the hue.
 */
export function hueColour(hue: number, sat: number, light = 0.62): string {
  let t = vivid.get(light);
  if (!t) {
    t = new Float32Array(360);
    for (let h = 0; h < 360; h++) t[h] = maxChroma(light, h);
    vivid.set(light, t);
  }
  const h = ((Math.round(hue) % 360) + 360) % 360;
  const [r, g, b] = oklchRgb(light, t[h]! * Math.min(1, Math.max(0, sat)), h);
  return `rgb(${r} ${g} ${b})`;
}

export class HueJob {
  readonly columns: (HueColumn | undefined)[];
  private next = 0;
  private loudest = 0;
  constructor(
    private readonly mono: Float32Array,
    private readonly rate: number,
    /** Frames of the view. */
    private readonly from: number,
    private readonly to: number,
    count: number,
  ) {
    this.columns = new Array(Math.max(1, Math.floor(count))).fill(undefined);
    // the loudest sample of the view, read in strides, sets how loud a column must be to be coloured fully
    const s = Math.max(1, Math.floor((to - from) / 20000));
    for (let i = Math.max(0, from); i < Math.min(mono.length, to); i += s) this.loudest = Math.max(this.loudest, Math.abs(mono[i]!));
  }

  /** Measures up to `n` more columns; true while some are left. */
  step(n: number): boolean {
    const { mono, rate, from, to } = this;
    const count = this.columns.length;
    const width = (to - from) / count;
    for (let k = 0; k < n && this.next < count; k++, this.next++) {
      const c = this.next;
      const a = Math.max(0, Math.floor(from + c * width));
      const b = Math.min(mono.length, Math.max(a + 1, Math.floor(from + (c + 1) * width)));
      if (a >= mono.length) {
        this.columns[c] = { hue: 0, sat: 0, lo: 0, hi: 0 };
        continue;
      }
      let lo = 0;
      let hi = 0;
      let e = 0;
      const stride = Math.max(1, Math.floor((b - a) / 4096));
      let seen = 0;
      for (let i = a; i < b; i += stride) {
        const v = mono[i]!;
        if (v < lo) lo = v;
        if (v > hi) hi = v;
        e += v * v;
        seen++;
      }
      const rms = Math.sqrt(e / Math.max(1, seen));
      // the window centred on the column, the pitch's clarity read with no floor
      const mid = Math.floor((a + b) / 2);
      const w0 = Math.max(0, Math.min(mono.length - WINDOW, mid - WINDOW / 2));
      const p = mono.length >= WINDOW && rms > 1e-4 ? estimatePitch(mono.subarray(w0, w0 + WINDOW), rate, { minHz: 40, maxHz: 2000, minClarity: 0 }) : undefined;
      const clear = p ? Math.min(1, Math.max(0, (p.clarity - 0.6) / 0.35)) : 0;
      const loud = this.loudest > 0 ? Math.min(1, Math.max(0, 1 + (20 * Math.log10(Math.max(rms, 1e-9) / this.loudest)) / 40)) : 0;
      this.columns[c] = { hue: p ? pitchHue(midiOf(p.hz)) : 0, sat: clear * loud, lo, hi };
    }
    return this.next < count;
  }
}

/** The columns of a recording's shade (decision 103): enough to tint a waveform drawn across a page. */
export const SHADE_COLUMNS = 64;

/**
 * A recording's shade along its time, for a waveform drawn small (decision 103): `columns` columns of its pitch's hue and
 * how strongly it casts it, two bytes each (hue as 0–255 of the turn, saturation 0–255), measured as the waveform's
 * colour is (`HueJob`), so a note casts its shade and noise or silence stays grey.
 */
export function shadeOf(mono: Float32Array, rate: number, columns = SHADE_COLUMNS): Uint8Array {
  const job = new HueJob(mono, rate, 0, mono.length, columns);
  job.step(columns);
  const out = new Uint8Array(columns * 2);
  job.columns.forEach((c, i) => {
    out[i * 2] = Math.round(((c?.hue ?? 0) / 360) * 255) & 255;
    out[i * 2 + 1] = Math.round((c?.sat ?? 0) * 255);
  });
  return out;
}
