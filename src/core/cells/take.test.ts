import { createPlayer, DEFAULT_WINDOW, writePiece } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { describe, expect, it } from 'vitest';
import { SEED_PITCHED } from '../seed/instruments';
import { SEED_PPQ, SEED_SCORES } from '../seed/scores';
import { layerOf } from './cells';
import { knobCellOf, performancePiece, tempoOf } from './perform';
import { differenceDb, LIVE_CHUNK, movesTold, replayTake, type TakeMove } from './take';

const filed = layerOf(
  SEED_PITCHED.map((i) => ({
    name: `instruments/seed/${i.slug}`,
    text: writePiece({ frontmatter: { id: i.id, kind: 'instrument', engine: 'cells' }, text: i.text, prose: i.about }),
  })),
);
const resolve = resolverOf(filed.layer);
const s = SEED_SCORES.find((x) => x.slug === 'bassline-root-fifth')!;
const pieceWith = (knobs: Record<string, number>) => {
  const r = performancePiece({
    ppq: SEED_PPQ,
    micros: 500000,
    end: s.end,
    title: 'x',
    voices: [{ notes: s.notes.map((n) => ({ ...n, track: 0 })), instrument: 'seed_saw_bass', drums: false, knobs }],
    endless: true,
  });
  if ('problem' in r) throw new Error(r.problem);
  return r.text;
};

describe('a take played live, replayed headless (#156, decision 116)', () => {
  it('replays the moves made block by block, as the shell makes them, sample for sample', () => {
    const rate = 48000;
    const text = pieceWith({ cutoff: 0.2 });
    // the live side, as cells' shell runs it: blocks of 512, each move "now", between blocks
    const live = createPlayer({ sampleRate: rate, window: DEFAULT_WINDOW, compile: { resolve } });
    expect(live.load(text).ok).toBe(true);
    const frames = rate * 6;
    const heard = [new Float32Array(frames), new Float32Array(frames)];
    const moves: TakeMove[] = [];
    const cell = knobCellOf('v1', 'cutoff');
    const tempo = tempoOf(text, { resolve })!;
    expect(tempo).toEqual({ free: 0, lo: 72, hi: 180 });
    while (live.position < frames) {
      const at = live.position;
      const block = at / LIVE_CHUNK;
      if (block % 40 === 7) {
        const value = ((block * 37) % 100) / 100;
        expect(live.knob(cell, value)).toBe(true);
        moves.push({ frame: at, cell, value, knob: 'cutoff', voicing: 0 });
      }
      if (block === 150) {
        // the tempo moved with no compile (cells' decision 127), and held on through the load below
        expect(live.set(tempo.free, 150)).toBe(true);
        moves.push({ frame: at, free: tempo.free, value: 150, tempo: true });
      }
      if (block === 211) {
        // a knob a load moves: the piece written anew, heard from the second the player says
        const next = pieceWith({ cutoff: 0.9, res: 0.7 });
        const l = live.load(next);
        expect(l.ok).toBe(true);
        moves.push({ frame: Math.round(l.at! * rate), load: next, knob: 'res', value: 0.7, voicing: 0 });
      }
      const got = live.render(LIVE_CHUNK);
      heard[0]!.set(got.mix[0].subarray(0, Math.min(LIVE_CHUNK, frames - at)), at);
      heard[1]!.set((got.mix[1] ?? got.mix[0]).subarray(0, Math.min(LIVE_CHUNK, frames - at)), at);
    }
    expect(moves.length).toBeGreaterThan(8);
    const take = { text, rate, chunk: LIVE_CHUNK, moves };
    const r = replayTake(take, frames, { compile: { resolve } });
    expect(r.problems).toEqual([]);
    expect(differenceDb(heard, r.channels)).toBe(-Infinity);
    // and it differs from a take with no moves, by far more than the bound
    const still = replayTake({ ...take, moves: [] }, frames, { compile: { resolve } });
    expect(differenceDb(heard, still.channels)).toBeGreaterThan(-20);
    expect(movesTold(take, () => 'Bass')[0]).toMatch(/^0\.075 s: Bass cutoff to \d+ %$/);
    expect(movesTold(take, () => 'Bass')).toContain('1.600 s: the tempo to 150 BPM');
    expect(movesTold(take, () => 'Bass').find((l) => l.includes('loaded'))).toMatch(/res to 70 % \(loaded on its beat\)$/);
  }, 60_000);

  it('measures a difference against the reference’s peak', () => {
    const a = new Float32Array([0, 0.5, -1, 0.25]);
    const b = new Float32Array([0, 0.5, -1, 0.251]);
    expect(differenceDb([a], [a])).toBe(-Infinity);
    expect(differenceDb([b], [a])).toBeCloseTo(-60, 3);
  });
});
