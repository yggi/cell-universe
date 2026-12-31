import { describe, expect, it } from 'vitest';
import { driverFor, driverOf } from '../devices';
import { readEntry, type DevicePage, type LibraryPage } from '../format/library';
import { noteName } from '../midi/describe';
import { graphOf, listenPath } from '../setups/setup';
import {
  centsOff,
  findingsOf,
  humOf,
  hzOf,
  keyOf,
  keysOf,
  measureNote,
  planProblem,
  runMs,
  silenceOf,
  SOUNDCHECK_DEFAULTS,
  SOUNDCHECK_KEYS,
  summaryOf,
  targetsOf,
  toneDb,
  trackOfPath,
} from './index';

const RATE = 48_000;

/** A deterministic noise, so a test reads the same every run. */
function noise(frames: number, amplitude: number, seed = 1): Float32Array {
  const out = new Float32Array(frames);
  let x = seed;
  for (let i = 0; i < frames; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    out[i] = amplitude * ((x / 0x7fffffff) * 2 - 1);
  }
  return out;
}
const sine = (hz: number, amplitude: number, frames: number) => Float32Array.from({ length: frames }, (_, i) => amplitude * Math.sin((2 * Math.PI * hz * i) / RATE));
const plus = (a: Float32Array, b: Float32Array) => a.map((v, i) => v + (b[i] ?? 0));
const ms = (n: number) => Math.round((n / 1000) * RATE);
const amp = (db: number) => 10 ** (db / 20);

describe('a soundcheck’s targets (decision 097)', () => {
  it('are settings by key, falling back to their defaults, a window never upside down', () => {
    expect(targetsOf(() => undefined)).toEqual(SOUNDCHECK_DEFAULTS);
    const kept: Record<string, unknown> = { [SOUNDCHECK_KEYS.cents]: 5, [SOUNDCHECK_KEYS.floor]: 'loud' };
    expect(targetsOf((k) => kept[k])).toEqual({ ...SOUNDCHECK_DEFAULTS, cents: 5 });
    const flipped: Record<string, unknown> = { [SOUNDCHECK_KEYS.peakLow]: -3, [SOUNDCHECK_KEYS.peakHigh]: -20 };
    expect(targetsOf((k) => flipped[k])).toEqual(SOUNDCHECK_DEFAULTS);
  });
});

describe('a note measured', () => {
  it('reads a sine’s level by Goertzel, and a tuned note to the cent', () => {
    expect(toneDb(sine(1000, 0.5, ms(200)), RATE, 1000)).toBeCloseTo(-6.02, 1);
    expect(toneDb(sine(1000, 0.5, ms(200)), RATE, 1300)).toBeLessThan(-60);
    expect(hzOf(69)).toBe(440);
    expect(centsOff(hzOf(60) * 2 ** (15 / 1200), 60)).toBeCloseTo(15, 6);
  });

  it('hears a note over a quiet floor, its peak, loudness and pitch, and its detuning in cents', () => {
    const before = noise(ms(400), amp(-80));
    const off = hzOf(57) * 2 ** (20 / 1200); // A3, 20 cents sharp
    const m = measureNote({ key: 57, before, during: sine(off, amp(-12), ms(1500)), rate: RATE });
    expect(m.heard).toBe(true);
    expect(m.peakDb).toBeCloseTo(-12, 0);
    expect(m.floorDb).toBeLessThan(-80);
    expect(m.cents).toBeCloseTo(20, 0);
    expect(m.hum).toBeUndefined();
    expect(findingsOf(m, SOUNDCHECK_DEFAULTS).map((f) => f.kind)).toEqual(['out-of-tune']);
    expect(findingsOf(m, { ...SOUNDCHECK_DEFAULTS, cents: 25 })).toEqual([]);
  });

  it('takes a note’s fundamental, not its octave, where the octave is loud', () => {
    const tone = plus(sine(hzOf(45), 0.2, ms(1000)), sine(hzOf(57), 0.3, ms(1000)));
    const m = measureNote({ key: 45, before: new Float32Array(ms(400)), during: tone, rate: RATE });
    expect(Math.abs(m.cents!)).toBeLessThan(2);
  });

  it('looks for no pitch on a drum, and says silence, clipping, quiet and hot', () => {
    const before = noise(ms(400), amp(-85));
    expect(measureNote({ key: 36, before, during: sine(100, 0.3, ms(500)), rate: RATE, pitched: false }).cents).toBeUndefined();
    const silent = measureNote({ key: 60, before, during: noise(ms(500), amp(-85), 7), rate: RATE });
    expect(silent.heard).toBe(false);
    expect(findingsOf(silent, SOUNDCHECK_DEFAULTS).map((f) => [f.kind, f.verdict])).toEqual([['silent', 'warn']]);
    const clipped = sine(hzOf(60), 1.4, ms(500)).map((v) => Math.max(-1, Math.min(1, v)));
    expect(findingsOf(measureNote({ key: 60, before, during: clipped, rate: RATE }), SOUNDCHECK_DEFAULTS)[0]!.kind).toBe('clipping');
    expect(findingsOf(measureNote({ key: 60, before, during: sine(hzOf(60), amp(-30), ms(500)), rate: RATE }), SOUNDCHECK_DEFAULTS)[0]!.kind).toBe('quiet');
    expect(findingsOf(measureNote({ key: 60, before, during: sine(hzOf(60), amp(-3), ms(500)), rate: RATE }), SOUNDCHECK_DEFAULTS)[0]!.kind).toBe('hot');
  });

  it('finds mains hum in the silence, 50 or 60 Hz, and none in plain noise', () => {
    const floor = noise(ms(400), amp(-80));
    const hum50 = plus(plus(floor, sine(50, amp(-60), ms(400))), sine(150, amp(-66), ms(400)));
    const h = humOf(hum50, RATE)!;
    expect(h.hz).toBe(50);
    expect(h.levelDb).toBeCloseTo(-60, 0);
    expect(h.db).toBeGreaterThan(20);
    expect(humOf(plus(floor, sine(120, amp(-62), ms(400))), RATE)!.hz).toBe(60);
    const plain = humOf(floor, RATE);
    expect(plain === undefined || plain.db < SOUNDCHECK_DEFAULTS.hum).toBe(true);
    expect(humOf(new Float32Array(ms(400)), RATE)).toBeUndefined();
    // a hum quieter than the floor's target still says itself, as hum alone
    const low = plus(plus(noise(ms(400), amp(-95)), sine(50, amp(-75), ms(400))), sine(150, amp(-80), ms(400)));
    const m = measureNote({ key: 60, before: low, during: plus(sine(hzOf(60), amp(-12), ms(800)), noise(ms(800), amp(-80))), rate: RATE });
    expect(findingsOf(m, SOUNDCHECK_DEFAULTS).map((f) => f.kind)).toEqual(['hum']);
  });

  it('tells a noisy floor and a DC offset', () => {
    const m = measureNote({ key: 60, before: noise(ms(400), amp(-50)), during: sine(hzOf(60), amp(-12), ms(500)).map((v) => v + 0.02), rate: RATE });
    expect(findingsOf(m, SOUNDCHECK_DEFAULTS).map((f) => f.kind)).toEqual(['noisy', 'dc']);
  });
});

describe('a run’s summary', () => {
  const before = noise(ms(400), amp(-85));
  const note = (key: number, db: number, cents = 0) => measureNote({ key, before, during: sine(hzOf(key) * 2 ** (cents / 1200), amp(db), ms(800)), rate: RATE });

  it('says how far to move the gain so the loudest note peaks mid-window, and nothing within it', () => {
    const quiet = summaryOf([note(48, -30), note(60, -26)], SOUNDCHECK_DEFAULTS);
    expect(quiet.heard).toBe(2);
    expect(quiet.gainDb).toBeCloseTo(14, 0);
    expect(quiet.says[0]).toMatchObject({ kind: 'quiet', verdict: 'look' });
    expect(summaryOf([note(48, -14), note(60, -9)], SOUNDCHECK_DEFAULTS).gainDb).toBe(0);
    expect(summaryOf([note(48, -2)], SOUNDCHECK_DEFAULTS).gainDb).toBeCloseTo(-10, 0);
  });

  it('tells a tuning off on average from a few notes off, and the notes not heard first', () => {
    const sharp = summaryOf([note(48, -12, 18), note(60, -12, 22), note(72, -12, 20)], SOUNDCHECK_DEFAULTS);
    expect(sharp.cents!.mean).toBeCloseTo(20, 0);
    expect(sharp.says.map((s) => s.kind)).toEqual(['out-of-tune']);
    expect(sharp.says[0]!.says).toContain('on average');
    const silent = measureNote({ key: 62, before, during: noise(ms(500), amp(-85), 3), rate: RATE });
    const mixed = summaryOf([note(60, -12), silent, note(64, -12, 30)], SOUNDCHECK_DEFAULTS);
    expect(mixed.says.map((s) => s.kind)).toEqual(['silent', 'out-of-tune']);
    expect(mixed.says[0]!.says).toBe('1 of 3 notes not heard: D4.');
    expect(summaryOf([silent], SOUNDCHECK_DEFAULTS).says[0]!.kind).toBe('silent');
  });
});

describe('the notes of a run', () => {
  it('names keys and reads names back', () => {
    expect(noteName(60)).toBe('C4');
    expect(noteName(61)).toBe('C#4');
    expect(keyOf('C4')).toBe(60);
    expect(keyOf('f#2')).toBe(42);
    expect(keyOf('Bb3')).toBe(58);
    expect(keyOf('36')).toBe(36);
    expect(keyOf('H2')).toBeUndefined();
    expect(keyOf('200')).toBeUndefined();
  });

  it('measures a silence clear of its ends, unless it is too short to spare them', () => {
    expect(silenceOf(19_200, RATE)).toEqual({ from: 2400, to: 16_800 });
    expect(silenceOf(4000, RATE)).toEqual({ from: 0, to: 4000 });
  });

  it('plays a range every so many semitones, within its bounds', () => {
    expect(keysOf(48, 60, 4)).toEqual([48, 52, 56, 60]);
    expect(keysOf(60, 48, 12)).toEqual([48, 60]);
    const plan = { keys: keysOf(36, 84), velocity: 100, holdMs: 1000, tailMs: 500 };
    expect(runMs(plan)).toBe(49 * 2100);
    expect(planProblem(plan)).toBeUndefined();
    expect(planProblem({ ...plan, keys: [] })).toBe('No notes to play.');
    expect(planProblem({ ...plan, holdMs: 20 })).toContain('50 to 10000');
    expect(planProblem({ ...plan, keys: keysOf(0, 127), holdMs: 5000 })).toContain('at most 10 minutes');
  });

  it('is heard on the L6max’s track its route enters, and whole where a device is its own interface', () => {
    const page = (name: string, text: string) => (readEntry(name, text) as { page: LibraryPage }).page as DevicePage;
    const ct = page('devices/ct', '---\nkind: device\ntitle: ct\ndriver: circuit-tracks\nport: Circuit Tracks\n---\n');
    const mixer = page('devices/l6max', '---\nkind: device\ntitle: L6max\ndriver: zoom-livetrak-l6max\nport: L6max Mixer Control Port\naudio: ZOOM L6max\n---\n');
    const pages = new Map([ct, mixer].map((d) => [d.name, d]));
    const { wires, nodes } = graphOf(
      { devices: ['devices/ct', 'devices/l6max'], routes: [{ from: 'devices/ct', to: 'devices/l6max', signal: 'audio', in: 'input-6' }] },
      (n) => pages.get(n),
      driverFor,
    );
    const cable = wires.find((w) => w.via === 'cable')!;
    const path = listenPath(wires, cable, nodes)!;
    expect(path.map((w) => w.to)).toEqual(['devices/l6max', 'computer']);
    const tracks = driverOf('zoom-livetrak-l6max')!.recordTracks!(14)!;
    expect(trackOfPath(path, tracks)).toMatchObject({ name: 'Input 6', channels: [6, 7] });
    expect(trackOfPath(path, undefined)).toBeUndefined();
    expect(trackOfPath([path[1]!], tracks)).toBeUndefined();
  });
});
