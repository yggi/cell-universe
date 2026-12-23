import { describe, expect, it } from 'vitest';
import { runCellsProcessor } from '../cells/events';
import { sequenceOf, STEPS_MOST, withSequence } from '../cells/sequence';
import { EMPTY_SEQUENCER_CORE } from '../devices/microcell';
import { readMidi, writeMidi, type MidiFile } from '../midi/smf';
import { SEED_PPQ, SEED_SCORES } from '../seed/scores';
import { scoreBars, snipParts, scoreSteps, type ScoreSteps } from './score-steps';
import { CEIL, FLOOR } from './steps';

type Written = Parameters<typeof writeMidi>[0]['notes'][number];
const file = (notes: readonly Written[], end?: number): MidiFile => {
  const f = readMidi(writeMidi({ ppq: SEED_PPQ, notes, ...(end ? { end } : {}) }));
  if ('problem' in f) throw new Error(f.problem);
  return f;
};
const seed = (slug: string) => SEED_SCORES.find((s) => s.slug === slug)!;
const steps = (f: MidiFile): ScoreSteps => {
  const got = scoreSteps(f, STEPS_MOST);
  if ('problem' in got) throw new Error(got.problem);
  return got;
};
const B = SEED_PPQ;
const note = (beat: number, beats: number, key: number, velocity = 100, channel = 0): Written => ({ tick: beat * B, ticks: beats * B, key, velocity, channel });

/** What the sequencer of cells plays with these steps, C4 held for as long as they last. */
function played(got: ScoreSteps): MidiFile {
  const empty = sequenceOf(EMPTY_SEQUENCER_CORE);
  if ('problem' in empty) throw new Error(empty.problem);
  const of = (label: string) => empty.params.find((p) => p.label === label)!.name;
  const text = withSequence(EMPTY_SEQUENCER_CORE, { steps: got.steps, params: { [of('rate')]: got.rate, [of('transpose')]: got.transpose } });
  const held = [note(0, got.steps.length / got.rate, 60, 127)];
  const input = file(held);
  const out = runCellsProcessor(writeMidi({ ppq: B, notes: held }), text.replace('&keys map', '&out map').replace(/^&keys from.*\n/, ''), input);
  if ('problem' in out) throw new Error(out.problem);
  return out;
}

describe('a score of one part as a sequence’s steps', () => {
  for (const slug of ['bassline-root-fifth', 'bassline-octaves', 'melody-a-minor', 'melody-pentatonic-riff'])
    it(`${slug}: played by cells’ sequencer over C4, it is the score`, () => {
      const s = seed(slug);
      const score = file(s.notes, s.end);
      const got = steps(score);
      expect(got.steps.length).toBeLessThanOrEqual(STEPS_MOST);
      for (const x of got.steps) for (const n of x.notes) expect(n >= FLOOR && n <= CEIL).toBe(true);
      const beats = got.steps.length / got.rate;
      const out = played(got);
      const say = (f: MidiFile) => f.notes.map((n) => [Math.round((n.tick / f.ppq) * 100) / 100, n.key] as const).filter(([at]) => at < beats);
      expect(say(out)).toEqual(say(score));
      const level = (f: MidiFile) => f.notes.filter((n) => n.tick / f.ppq < beats).map((n) => n.velocity);
      level(out).forEach((v, i) => expect(Math.abs(v - level(score)[i]!)).toBeLessThanOrEqual(1));
    });
  it('takes the coarsest grid its notes start on, and as many whole bars as fit', () => {
    expect(steps(file(seed('bassline-root-fifth').notes, seed('bassline-root-fifth').end))).toMatchObject({ rate: 2, transpose: -24, left: [] });
    const octaves = steps(file(seed('bassline-octaves').notes, seed('bassline-octaves').end));
    expect([octaves.rate, octaves.steps.length, octaves.left]).toEqual([4, 32, ['only its first 2 bars of 4']]);
    expect(steps(file([0, 1 / 3, 2 / 3, 1].map((at) => note(at, 0.3, 60)))).rate).toBe(3);
    expect(steps(file([note(0, 2, 60), note(2, 2, 67)])).steps.map((s) => [s.notes[0] ?? null, s.gate])).toEqual([
      [0, 2],
      [null, 0.5],
      [7, 2],
      [null, 0.5],
    ]);
  });
  it('takes a chord as one step, as loud and as long as its loudest and longest note, up to six notes', () => {
    const got = steps(file([note(0, 2, 60, 80), note(0, 1, 64, 100), note(0, 2, 67, 90), note(2, 0.5, 65), ...[60, 62, 64, 66, 68, 70, 72].map((k) => note(3, 1, k))]));
    expect(got.steps.map((s) => [s.notes, s.gate])).toEqual([
      [[0, 4, 7], 2],
      [[], 0.5],
      [[5], 0.5],
      [[0, 2, 4, 6, 8, 10], 1],
    ]);
    expect(got.steps[0]!.velocity).toBe(0.62);
    expect(got.left).toEqual(['1 note above six others on its step left out', '1 chord held as long as its longest note']);
  });
  it('the seed’s chords: played by cells’ sequencer, they are the score', () => {
    const s = seed('chords-am-f-c-g');
    const score = file(s.notes, s.end);
    const got = steps(score);
    const beats = got.steps.length / got.rate;
    const say = (f: MidiFile) =>
      f.notes
        .flatMap((n) => (n.tick / f.ppq < beats ? [[Math.round((n.tick / f.ppq) * 100) / 100, n.key, Math.round((n.ticks / f.ppq) * 20) / 20]] : []))
        .sort((a, b) => a[0]! - b[0]! || a[1]! - b[1]!);
    expect(got.steps.some((x) => x.notes.length > 2 && x.gate > 1)).toBe(true);
    expect(say(played(got))).toEqual(say(score));
  });
  it('a part of the seed’s band, two bars from the third: played by cells’ sequencer, it is those bars', () => {
    const s = seed('band-a-minor');
    const score = file(s.notes, s.end);
    const parts = snipParts(score);
    expect(parts.length).toBeGreaterThan(1);
    expect(new Set(parts.map((p) => p.label)).size).toBe(parts.length);
    expect(score.notes.some((n) => n.channel === 9) && parts.every((p) => !p.id.endsWith(':9'))).toBe(true);
    expect(scoreBars(score)).toBeGreaterThanOrEqual(4);
    for (const part of parts) {
      const got = scoreSteps(score, STEPS_MOST, { part: part.id, from: 2, bars: 2 });
      if ('problem' in got) throw new Error(`${part.label}: ${got.problem}`);
      expect(got.steps.length / got.rate).toBe(8);
      const round = (x: number) => Math.round(x * 100) / 100;
      const want = score.notes.filter((n) => `${n.track}:${n.channel}` === part.id && n.tick >= 8 * B && n.tick < 16 * B).map((n) => [round(n.tick / B - 8), n.key]);
      const by = (a: number[], b: number[]) => a[0]! - b[0]! || a[1]! - b[1]!;
      expect(
        played(got)
          .notes.map((n) => [round(n.tick / B), n.key])
          .filter(([at]) => at! < 8)
          .sort(by),
      ).toEqual(want.sort(by));
    }
  });
  it('a snip starts at its bar: what holds on from before is said, what runs past its end stops there', () => {
    const f = file([note(0, 1, 60), note(3, 2, 62), note(6, 4, 64), note(12, 1, 65)]);
    expect(scoreBars(f)).toBe(4);
    const got = scoreSteps(f, 32, { from: 1, bars: 1 });
    expect(got).toMatchObject({ rate: 1, left: ['1 note held on from the bar before left out'] });
    if ('problem' in got) return;
    expect(got.steps.map((x) => [x.notes[0] ?? null, x.gate])).toEqual([
      [null, 0.5],
      [null, 0.5],
      [4, 2],
      [null, 0.5],
    ]);
    expect(scoreSteps(f, 32, { from: 2, bars: 1 })).toEqual({ problem: 'nothing starts in the bars taken' });
  });
  it('says what it leaves out, and what can’t be steps at all', () => {
    expect(steps(file([note(0, 1, 60), note(0, 1, 64), note(1, 1, 62), note(2.2, 1, 65)])).left).toEqual(['1 note moved to the nearest step']);
    expect(scoreSteps(file([]), 32)).toEqual({ problem: 'it has no notes' });
    expect(scoreSteps(file([note(0, 1, 36, 100, 9)]), 32)).toEqual({ problem: expect.stringContaining('drum') });
    expect(scoreSteps(file([note(0, 1, 60), note(1, 1, 60, 100, 2)]), 32)).toEqual({ problem: expect.stringContaining('2 parts') });
    expect(scoreSteps(file([note(40, 1, 60)]), 32)).toEqual({ problem: expect.stringContaining('rests') });
  });
});
