import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { codeShifts, compileSource, pieceAudio } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { fft } from '@yggi/cell-ui/dsp';
import { describe, expect, it } from 'vitest';
import { withPages } from '../../cells/cells';
import { performancePiece } from '../../cells/perform';
import { byReason, conversionKey } from '../converter';
import { converterOf } from '../index';
import { CIRCUIT_CELLS, circuitCells } from './cells';
import * as curve from './curves';
import { initialPatch, LFO_WAVES, macroAt, MACRO_DESTINATIONS, OSC_WAVES, PATCH_FIELDS, SYNC_RATES, withField } from './fields';
import { patchSysex, readPatchSysex } from './patch';

/** Twelve patches of Web Tracks' own pack, one after another (namirsab/circuit-tracks-tools webapp/pack/patches/patch_0, 4, 8, 10, 23, 28, 48, 64, 72, 80, 96, 120 @ f064cee, MIT). */
const FILE = new Uint8Array(readFileSync(join(import.meta.dirname, '../../../../fixtures/circuit/web-tracks-patches.syx')));
const PATCHES = Array.from({ length: FILE.length / 350 }, (_, i) => {
  const p = readPatchSysex(FILE.slice(i * 350, (i + 1) * 350));
  if ('problem' in p) throw new Error(p.problem);
  return p;
});
const RATE = 48000;

/** The initial patch with fields set by their ids. */
const made = (set: Readonly<Record<string, number>> = {}) =>
  Object.entries(set).reduce((b, [id, v]) => {
    const f = PATCH_FIELDS.find((x) => x.id === id);
    if (!f) throw new Error(`no field ${id}`);
    return withField(b, f, v);
  }, initialPatch());
const slot = (n: number, source: number, depth: number, destination: number, second = 0) => ({
  [`mod${n}.source1`]: source,
  [`mod${n}.source2`]: second,
  [`mod${n}.depth`]: depth,
  [`mod${n}.destination`]: destination,
});

/** A patch rendered with one key held 0.9 s, a second in all, and what cells said. */
function heard(body: Uint8Array, key = 60, for_?: number) {
  const { text } = circuitCells(body, for_ === undefined ? {} : { key: for_ });
  const piece = performancePiece({
    ppq: 480,
    micros: 500000,
    end: 960,
    title: 'x',
    voices: [{ notes: [{ track: 0, channel: 0, key, velocity: 100, tick: 0, ticks: 864 }], instrument: 'patch', drums: false }],
  });
  if ('problem' in piece) throw new Error(piece.problem);
  const page = { name: 'instruments/patch', text: `---\nid: patch\nsource: circuit\n---\n\n\`\`\`cells\n${text}\n\`\`\`\n` };
  const r = compileSource(piece.text, undefined, { resolve: resolverOf(withPages(undefined, [page])) });
  const a = pieceAudio(r, codeShifts(r), { seconds: 1, sampleRate: RATE });
  return { wave: a.mix[0]!, said: [...r.diagnostics, ...a.diagnostics].map((d) => d.message) };
}
const rms = (x: Float32Array) => 10 * Math.log10(x.reduce((s, v) => s + v * v, 0) / x.length + 1e-12);
/** The power at every bin of a 4,096-sample window from 0.1 s, windowed by Hann. */
function power(x: Float32Array): Float64Array {
  const re = Float64Array.from({ length: 4096 }, (_, i) => x[4800 + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / 4096)));
  const im = new Float64Array(4096);
  fft(re, im);
  return Float64Array.from({ length: 2048 }, (_, k) => re[k]! ** 2 + im[k]! ** 2);
}
const centroid = (p: Float64Array) => p.reduce((s, v, k) => s + v * k * (RATE / 4096), 0) / p.reduce((s, v) => s + v, 0);
const octaves = (p: Float64Array) =>
  Array.from(
    { length: 9 },
    (_, o) => 10 * Math.log10(p.slice(Math.round((40 * 2 ** o * 4096) / RATE), Math.round((40 * 2 ** (o + 1) * 4096) / RATE)).reduce((s, v) => s + v, 1e-9)),
  );
/** A tone's Hz by its rising zero crossings, over the window given in seconds. */
function hz(x: Float32Array, from: number, to: number): number {
  const at: number[] = [];
  for (let i = Math.round(from * RATE) + 1; i < to * RATE; i++) if (x[i - 1]! < 0 && x[i]! >= 0) at.push(i - x[i]! / (x[i]! - x[i - 1]!));
  return ((at.length - 1) * RATE) / (at.at(-1)! - at[0]!);
}
const cents = (a: number, b: number) => 1200 * Math.log2(a / b);

describe('a Circuit patch written as an instrument of cells (decision 226, #279)', () => {
  it('says what became of every field, each once', () => {
    for (const body of [initialPatch(), ...PATCHES.map((p) => p.body)]) {
      const c = circuitCells(body);
      const all = [...c.kept, ...c.approximated.map((u) => u.field), ...c.dropped.map((u) => u.field)];
      expect(all.length).toBe(PATCH_FIELDS.length);
      expect(new Set(all)).toEqual(new Set(PATCH_FIELDS.map((f) => f.id)));
    }
  });

  it('plays the initial patch in tune, within 5 cents of C4, and no quieter than −30 dBFS', () => {
    const { wave, said } = heard(made({ 'osc1.Wave': 0 }));
    expect(said).toEqual([]);
    expect(Math.abs(cents(hz(wave, 0.1, 0.5), 261.63))).toBeLessThan(5);
    expect(rms(heard(initialPatch()).wave.subarray(0, RATE / 2))).toBeGreaterThan(-30);
  });

  it('plays twelve patches of Web Tracks’ with nothing refused and none silent', () => {
    for (const p of PATCHES) {
      const { wave, said } = heard(p.body, 48);
      expect(said, p.name).toEqual([]);
      expect(rms(wave), p.name).toBeGreaterThan(-60);
      expect(wave.every(Number.isFinite), p.name).toBe(true);
    }
  });

  it('plays what each part of the engine moves with nothing refused, and no louder than full scale', () => {
    const low = { 'filter.Frequency': 60 };
    const cases: Record<string, Record<string, number>> = {
      'an envelope down': { 'filter.Frequency': 100, 'filter.Env 2 → freq': 20 },
      'oscillator 1 past the filter': { ...low, 'filter.Routing': 1, 'mixer.Osc 2': 100 },
      'both past the filter': { ...low, 'filter.Routing': 2, 'mixer.Noise': 80 },
      driven: { ...low, 'filter.Drive': 90 },
      'driven, its filter open': { 'filter.Drive': 90 },
      crushed: { 'fx.Distortion': 90, 'fx.Dist type': 5 },
      'a chorus': { 'fx.Chorus': 90 },
      // (past 20 kHz where nothing held them: a filter there isn't steady)
      'an envelope and two LFOs on the cutoff': { 'filter.Frequency': 110, 'filter.Resonance': 60, 'filter.Env 2 → freq': 120, ...slot(1, 7, 127, 12), ...slot(2, 9, 110, 12) },
      'two pitches moved at once': { ...slot(1, 7, 80, 0), ...slot(2, 12, 30, 0) },
      'a level moved': { ...slot(1, 6, 20, 7), ...slot(2, 12, 110, 8) },
      'the resonance moved': { ...low, ...slot(1, 7, 127, 13) },
      'a level drawn each turn': { ...low, ...slot(1, 7, 120, 12), 'lfo1.Waveform': 4 },
      'an LFO on the clock': { ...low, ...slot(1, 7, 100, 12), 'lfo1.Rate sync': 7 },
      'a glide': { 'voice.Portamento': 60, 'voice.Polyphony': 0 },
      'eight copies': { 'osc1.Density': 127, 'osc1.Detune': 60 },
      'a sync': { 'osc1.V-sync': 40 },
      'a pulse': { 'osc1.Wave': 12, 'osc1.PW index': 64 },
    };
    for (const [what, set] of Object.entries(cases)) {
      const { wave, said } = heard(made(set));
      expect(said, what).toEqual([]);
      expect(rms(wave), what).toBeGreaterThan(-45);
      expect(
        wave.reduce((m, v) => Math.max(m, Math.abs(v)), 0),
        what,
      ).toBeLessThan(1);
    }
    // (nothing in its mix: silent, and still an instrument)
    expect(heard(made({ 'mixer.Osc 1': 0 })).said).toEqual([]);
  });

  it('opens its filter: the centroid at 120 at least twice that at 10', () => {
    const at = (v: number) => centroid(power(heard(made({ 'filter.Frequency': v })).wave));
    expect(at(120) / at(10)).toBeGreaterThanOrEqual(2);
  });

  it('follows the keys where it is made for one key, and says it doesn’t where it is made for all', () => {
    const body = made({ 'filter.Frequency': 50 });
    expect(circuitCells(body).dropped.map((u) => u.field)).toContain('filter.Tracking');
    const own = circuitCells(body, { key: 72 });
    expect(own.dropped.map((u) => u.field)).not.toContain('filter.Tracking');
    const cutoff = (text: string) => Number(/lpf=([\d.]+)/.exec(text)![1]);
    expect(cutoff(own.text) / cutoff(circuitCells(body, { key: 60 }).text)).toBeCloseTo(2, 2);
    expect(rms(heard(body, 84, 84).wave)).toBeGreaterThan(rms(heard(body, 84).wave) + 3);
  });

  it('moves a pitch an octave either way at full depth, down as well as up', () => {
    // (a slow square: up for its first half, then down)
    const sweep = heard(made({ 'osc1.Wave': 0, 'lfo1.Waveform': 3, 'lfo1.Rate': 70, ...slot(1, 7, 127, 1) })).wave;
    const half = 0.5 / curve.lfoHz(70);
    expect(cents(hz(sweep, 0.05, half - 0.05), 261.63)).toBeCloseTo(1200, -1);
    expect(cents(hz(sweep, half + 0.05, 2 * half - 0.05), 261.63)).toBeCloseTo(-1200, -1);
  });

  it('turns with the macros where they stand: most of them 2 dB or more in some octave', () => {
    let turned = 0;
    const two = [PATCHES[2]!, PATCHES[6]!];
    for (const { body } of two)
      for (let m = 1; m <= 8; m++) {
        const at = (v: number) => {
          const b = body.slice();
          b[macroAt(m)] = v;
          return octaves(power(heard(b, 48).wave));
        };
        const [a, b] = [at(0), at(127)];
        const top = Math.max(...a, ...b);
        if (a.some((x, i) => Math.max(x, b[i]!) > top - 50 && Math.abs(x - b[i]!) >= 2)) turned++;
      }
    // (macro 1 turns the index of waves that have none)
    expect(turned).toBeGreaterThanOrEqual(12);
  }, 30_000);

  it('adds a macro to any field it can turn', () => {
    for (let d = 1; d < MACRO_DESTINATIONS.length; d++) {
      const c = circuitCells(made({ 'macro1.position': 127, 'macro1.a.destination': d, 'macro1.a.depth': 90 }));
      expect(
        c.approximated.map((u) => u.field),
        MACRO_DESTINATIONS[d],
      ).toContain('macro1.a.destination');
    }
  });

  it('names what it leaves out, by reason', () => {
    const c = circuitCells(made({ 'mixer.Ring mod': 50, 'fx.EQ bass': 90, 'osc1.Wave': 21 }));
    expect(byReason(c.dropped)).toEqual(
      expect.arrayContaining([
        { why: 'no EQ is played', fields: ['fx.EQ bass freq', 'fx.EQ bass'] },
        { why: `${OSC_WAVES[21]}’s shape isn’t published: a saw stands in`, fields: ['osc1.Wave', 'osc1.Interpolate', 'osc1.PW index'] },
      ]),
    );
    expect(c.dropped.map((u) => u.field)).toContain('mixer.Ring mod');
    expect(LFO_WAVES.length).toBe(38);
  });
});

describe('the curves a Circuit patch is read by', () => {
  it('pass through what Novation documents of the MiniNova', () => {
    expect(curve.attackSeconds(64)).toBeCloseTo(0.25, 3);
    expect(curve.attackSeconds(127)).toBeCloseTo(20, 1);
    expect(curve.decaySeconds(64)).toBeCloseTo(0.15, 3);
    expect(curve.releaseSeconds(64)).toBeCloseTo(0.36, 3);
    expect(curve.attackSeconds(0)).toBe(0.001);
    expect(curve.glideSeconds(115)).toBe(1);
    expect(curve.syncRatio(16)).toBe(2);
    expect(curve.levelGain(64)).toBe(1);
  });
  it('give every synced rate its length, each longer than the one before', () => {
    expect(curve.SYNC_BEATS.length).toBe(SYNC_RATES.length - 1);
    expect(curve.SYNC_BEATS[SYNC_RATES.indexOf('1/4') - 1]).toBe(1);
    expect(curve.SYNC_BEATS[SYNC_RATES.indexOf('16 bt') - 1]).toBe(16);
    curve.SYNC_BEATS.forEach((b, i) => i && expect(b).toBeGreaterThan(curve.SYNC_BEATS[i - 1]!));
  });
});

describe('a converter and its renditions’ key', () => {
  const page = { kind: 'instrument' as const, engine: 'circuit', format: 'syx', attachment: 'a.syx' };
  it('is the engine’s, for a file in the format it reads', () => {
    expect(converterOf(page)).toBe(CIRCUIT_CELLS);
    expect(converterOf({ ...page, format: 'wav' })).toBeUndefined();
    expect(converterOf({ kind: 'instrument', engine: 'circuit', format: 'syx' })).toBeUndefined();
    expect(converterOf({ ...page, engine: 'logue' })).toBeUndefined();
  });
  it('reads a patch’s file, and says why it can’t read another', () => {
    expect(CIRCUIT_CELLS.convert(patchSysex(initialPatch()))).toEqual(circuitCells(initialPatch()));
    expect(CIRCUIT_CELLS.convert(new Uint8Array(3))).toHaveProperty('problem');
  });
  it('tells apart the source, the version and the key it is made for', () => {
    const keys = [
      conversionKey(CIRCUIT_CELLS, 'a'),
      conversionKey(CIRCUIT_CELLS, 'b'),
      conversionKey(CIRCUIT_CELLS, 'a', { key: 60 }),
      conversionKey({ ...CIRCUIT_CELLS, version: 99 }, 'a'),
    ];
    expect(new Set(keys).size).toBe(4);
  });
});
