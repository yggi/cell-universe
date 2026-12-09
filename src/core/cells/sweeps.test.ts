import { compileSource, createPlayer, DEFAULT_WINDOW, writePiece } from '@yggi/cells';
import { withTake } from '@yggi/cells/edit';
import { resolverOf } from '@yggi/cells/library';
import { describe, expect, it } from 'vitest';
import { performanceFrontmatter, performanceOf, plainPerformance, type Sweep } from '../perform/performance';
import { SEED_PITCHED } from '../seed/instruments';
import { SEED_PPQ, SEED_SCORES } from '../seed/scores';
import { layerOf } from './cells';
import { performancePiece, type CellsPerformance, type CellsVoice } from './perform';
import { knobTakesOf, stepSeconds, sweepMoves, sweepsOf, sweptPiece } from './sweeps';

const filed = layerOf(
  SEED_PITCHED.map((i) => ({
    name: `instruments/seed/${i.slug}`,
    text: writePiece({ frontmatter: { id: i.id, kind: 'instrument', engine: 'cells' }, text: i.text, prose: i.about }),
  })),
);
const compile = { resolve: resolverOf(filed.layer) };
const bass = SEED_SCORES.find((s) => s.slug === 'bassline-root-fifth')!;
const voice = (more: Partial<CellsVoice> = {}): CellsVoice => ({ notes: bass.notes.map((n) => ({ ...n, track: 0 })), instrument: 'seed_saw_bass', drums: false, ...more });
const performance = (voices: CellsVoice[], micros = 500000): CellsPerformance => ({
  ppq: SEED_PPQ,
  micros,
  end: Math.max(...bass.notes.map((n) => n.tick + n.ticks)),
  title: 'Swept',
  voices,
  endless: true,
});
/** Up the range over two bars and down over two, at 30 Hz, at 120 bpm: cells' decision 126's sweep. */
const sweep = Array.from({ length: 8 * 30 }, (_, i) => ({ at: i / 30, value: Math.round((i < 120 ? i / 120 : (240 - i) / 120) * 1000) / 1000 }));
const heldAt = (moves: readonly { at: number; value: number }[], t: number) => moves.reduce((v, m) => (m.at <= t ? m.value : v), moves[0]!.value);

describe('a take’s knob moves kept as sweeps (decision 120, #159)', () => {
  it('reads the grid in seconds at the tempo: a 64th of a whole note, or steps a second', () => {
    expect(stepSeconds('64n', 500000)).toBeCloseTo(2 / 64, 12);
    expect(stepSeconds('64n', 1000000)).toBeCloseTo(4 / 64, 12);
    expect(stepSeconds('32', 500000)).toBe(1 / 32);
    expect(stepSeconds('fast', 500000)).toBeNull();
  });

  it('groups a take’s moves by voice and knob, in seconds, turns and loads alike', () => {
    const takes = knobTakesOf(
      {
        text: '',
        rate: 48000,
        chunk: 512,
        moves: [
          { frame: 48000, cell: 'v1Voice_cutoff', knob: 'cutoff', value: 0.2, voicing: 2 },
          { frame: 24000, load: 'x', knob: 'cutoff', value: 0.4, voicing: 2 },
          { frame: 12000, load: 'y' },
          { frame: 36000, cell: 'v2Voice_cutoff', knob: 'cutoff', value: 0.9, voicing: 5 },
        ],
      },
      (v) => (v === 2 ? 0 : undefined),
    );
    expect(takes).toEqual([
      {
        voice: 0,
        knob: 'cutoff',
        moves: [
          { at: 0.5, value: 0.4 },
          { at: 1, value: 0.2 },
        ],
      },
    ]);
  });

  it('writes a 4-bar sweep at 30 Hz as cells’ line, within 1 % of the range of the moves as held', () => {
    const p = performance([voice({ knobs: { cutoff: 0 } })]);
    const { sweeps, problems } = sweepsOf(p, [{ voice: 0, knob: 'cutoff', moves: sweep }], 8, compile);
    expect(problems).toEqual([]);
    const w = sweeps.get(0)!.cutoff!;
    expect(w.step).toBe('64n');
    expect(w.values).toHaveLength(4 * 64);
    const s = stepSeconds(w.step, p.micros)!;
    let worst = 0;
    for (let ms = 0; ms < 8000; ms++) worst = Math.max(worst, Math.abs(w.values[Math.floor(ms / 1000 / s)]! - heldAt(sweep, ms / 1000)));
    expect(worst).toBeLessThan(0.01);
  });

  it('plays a sweep kept as the take wrote it: the same line in the same text', () => {
    const p = performance([voice({ knobs: { cutoff: 0 } })]);
    const piece = performancePiece(p);
    if ('problem' in piece) throw new Error(piece.problem);
    const { sweeps } = sweepsOf(p, [{ voice: 0, knob: 'cutoff', moves: sweep }], 8, compile);
    const written = withTake(piece.text, compileSource(piece.text, undefined, compile), { knobs: new Map([['v1Voice_cutoff', sweep]]) }, { seconds: 8, compile });
    const played = sweptPiece(performance([voice({ knobs: { cutoff: 0 }, sweeps: sweeps.get(0)! })]), compile);
    if ('problem' in played) throw new Error(played.problem);
    expect(played.problems).toEqual([]);
    // (the take's line is cut to the lap it loops in, a step past its last move left out)
    expect(played.text).toBe(written.text.replace(/0\.008@65\n/, '0.008\n'));
    expect(played.text).toMatch(/from seed_saw_bass\(cutoff=&\w+\)\n&\w+ hold step=64n /);
    expect(compileSource(played.text, undefined, compile).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('cuts a sweep to whole laps, so it comes round with the loop: a short take held to one lap, a longer one to its laps', () => {
    const p = performance([voice({ knobs: { cutoff: 0 } })]);
    const length = (seconds: number) => sweepsOf(p, [{ voice: 0, knob: 'cutoff', moves: [{ at: 0.5, value: 0.7 }] }], seconds, compile).sweeps.get(0)!.cutoff!.values.length;
    expect(length(3)).toBe(256);
    expect(length(17.5)).toBe(512);
  });

  it('is heard: the bass brighter where its cutoff has swept up than the same notes at its start’s cutoff', () => {
    const p = performance([voice({ knobs: { cutoff: 0 } })]);
    const { sweeps } = sweepsOf(p, [{ voice: 0, knob: 'cutoff', moves: sweep }], 8, compile);
    const bright = (v: CellsVoice) => {
      const played = sweptPiece({ ...performance([v]), endless: false }, compile);
      if ('problem' in played) throw new Error(played.problem);
      const player = createPlayer({ sampleRate: 48000, window: DEFAULT_WINDOW, compile });
      expect(player.load(played.text).ok).toBe(true);
      const x = new Float32Array(4 * 48000);
      while (player.position < x.length) {
        const at = player.position;
        x.set(player.render(512).mix[0].subarray(0, Math.min(512, x.length - at)), at);
      }
      // (the bar the sweep is highest in: its fourth second)
      let d = 0;
      let l = 0;
      for (let i = Math.round(x.length * 0.75) + 1; i < x.length; i++) ((d += Math.abs(x[i]! - x[i - 1]!)), (l += Math.abs(x[i]!)));
      return d / l;
    };
    expect(bright(voice({ knobs: { cutoff: 0 }, sweeps: sweeps.get(0)! }))).toBeGreaterThan(bright(voice({ knobs: { cutoff: 0 } })) * 1.5);
  });

  it('gives a knob swept but not set an argument at its sweep’s first value, so cells has a knob to give the line', () => {
    const w: Sweep = { step: '64n', values: [0.3, 0.3, 0.7] };
    const piece = performancePiece(performance([voice({ sweeps: { cutoff: w } })]));
    if ('problem' in piece) throw new Error(piece.problem);
    expect(piece.text).toContain('from seed_saw_bass(cutoff=0.3)');
    const played = sweptPiece(performance([voice({ sweeps: { cutoff: w } })]), compile);
    if ('problem' in played) throw new Error(played.problem);
    expect(played.problems).toEqual([]);
    expect(played.text).toMatch(/cutoff=&\w+/);
  });

  it('keeps a sweep in musical time: at half the tempo its steps last twice as long', () => {
    const w: Sweep = { step: '64n', values: [0.1, 0.1, 0.5, 0.5, 0.9] };
    expect(sweepMoves(w, 500000)).toEqual([
      { at: 0, value: 0.1 },
      { at: 2 / 32, value: 0.5 },
      { at: 4 / 32, value: 0.9 },
    ]);
    expect(sweepMoves(w, 1000000).map((m) => m.at)).toEqual([0, 4 / 32, 8 / 32]);
  });

  it('leaves a piece with no sweep as performancePiece writes it', () => {
    const p = performance([voice({ knobs: { cutoff: 0.5 } })]);
    const a = performancePiece(p);
    const b = sweptPiece(p, compile);
    if ('problem' in a || 'problem' in b) throw new Error('no piece');
    expect(b.text).toBe(a.text);
  });

  it('keeps sweeps on a performance’s page, shares at three places, and passes by what isn’t one', () => {
    const p = { ...plainPerformance([{ part: '0:0', to: 'instruments/bass', sweeps: { cutoff: { step: '64n', values: [0.12345, 1.5, 0] } } }]) };
    const meta = performanceFrontmatter('T', '2026-12-09', 'scores/s', p);
    expect(performanceOf(meta).voicings[0]!.sweeps).toEqual({ cutoff: { step: '64n', values: [0.123, 1, 0] } });
    const bad = performanceOf({
      parameters: {
        voices: [
          {
            part: '0:0',
            to: 'x',
            sweeps: { cutoff: { step: 'soon', values: [0.1] }, res: { step: '64n', values: [] }, drive: { step: '64n', values: ['a'] }, 'no way': { step: '64n', values: [0.1] } },
          },
        ],
      },
    });
    expect(bad.voicings[0]!.sweeps).toBeUndefined();
  });
});
