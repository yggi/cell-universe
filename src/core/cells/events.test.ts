// An event processor written in cells (decision 059): a piece over a stand-in &in, the score run through it in its place.
import { describe, expect, it } from 'vitest';
import { codeShifts, compileSource, pieceMidi, readPiece, writeMidi as writeCellsMidi } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { readMidi } from '../midi/smf';
import { readEntry } from '../format/library';
import { SEED_CELLS_PROCESSORS } from '../seed';
import { processorInput, processorPiece, runCellsProcessor, latchedText, withStageValues } from './events';
import { seedFilesOnce } from '../../../tools/seed-files';
import { controlsOf } from '@yggi/cells/edit';
import { freeKeyOf } from '../perform/face';

const STAND_IN = '&bar meter("4/4") step=120bpm laps=4\n&in step=1m [0,4,7] [5,9,12] [7,11,14] [0,4,7]\n';
const ARP = STAND_IN + '&arp over=&in step=16n 0 1 2 3\n&lead s=saw loop=C4\n&out map=sample [&arp * &lead * .3]';
const SEQ = STAND_IN + '&root over=&in step=&in 0\n&steps step=16n 0 0 12 0 3 ~ 7 0\n&bass s=saw loop=C4\n&out map=sample [(&root + &steps) * &bass * .3]';
const seedScore = async (path: string) => (await seedFilesOnce()).find((f) => f.path === path)!.data as Uint8Array;
const chords = async () => {
  const midi = await seedScore('scores/seed/chords-am-f-c-g.mid');
  const input = readMidi(midi);
  if ('problem' in input) throw new Error(input.problem);
  return { midi, input };
};

describe('an event processor written in cells (decision 059)', () => {
  it('is a piece of its own: it plays over its stand-in &in', () => {
    const r = compileSource(ARP, undefined, { resolve: resolverOf(EMPTY_LAYER) });
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const f = readMidi(writeCellsMidi(pieceMidi(r, codeShifts(r), r.off, 'x', { seconds: 2 }).smf));
    expect('notes' in f && f.notes.slice(0, 4).map((n) => n.key)).toEqual([60, 64, 67, 72]);
  });

  it('reads the score as &in in place of its own, its voices and card left out (cells’ import @ v0.35.1, its harmony and levels)', async () => {
    const p = processorPiece((await chords()).midi, ARP);
    if ('problem' in p) throw new Error(p.problem);
    expect(p.text).toContain('&in step=4n [-3,0,4]@4 [-7,-3,0]@4 [-5,0,4]@4 [-5,-1,2]@4');
    expect(p.text).not.toMatch(/chordsVoice|&chords /);
    expect(p.text).toContain('&inLevel map=amp step=4n 0.48@4 0.48@4 0.48@4 0.48@4');
    expect(p.text).toContain('# &in step=1m');
    expect(p.text).toContain('# &bar meter');
    expect(p.text.split('\n')[p.from + 2]).toBe('&arp over=&in step=16n 0 1 2 3');
  });

  it('an arpeggiator over the seed’s chords, on the score’s clock', async () => {
    const { midi, input } = await chords();
    const out = runCellsProcessor(midi, ARP, input);
    if ('problem' in out) throw new Error(out.problem);
    expect(out.notes.slice(0, 5).map((n) => n.key)).toEqual([57, 60, 64, 69, 57]);
    expect(out.notes[1]!.tick - out.notes[0]!.tick).toBe(input.ppq / 4);
    expect(out.ppq).toBe(input.ppq);
    // a bar a chord: the second bar's first note is F's root
    expect(out.notes.find((n) => n.tick === input.ppq * 4)!.key).toBe(53);
  });

  it('a transposing step sequencer: the root in force plus semitones a step', async () => {
    const { midi, input } = await chords();
    const out = runCellsProcessor(midi, SEQ, input);
    if ('problem' in out) throw new Error(out.problem);
    expect(out.notes.slice(0, 7).map((n) => n.key)).toEqual([57, 57, 69, 57, 60, 64, 57]);
  });

  it('says what is wrong: no &in nor &held, no &out, a mistake on its line', async () => {
    const { midi, input } = await chords();
    expect(runCellsProcessor(midi, '&out map=sample [&x]', input)).toMatchObject({ problem: expect.stringMatching(/neither &in .* nor &held/) });
    expect(runCellsProcessor(midi, STAND_IN, input)).toMatchObject({ problem: expect.stringMatching(/no &out/) });
    const wrong = runCellsProcessor(midi, STAND_IN + '&arp over=&nothing step=16n 0 1\n&lead s=saw loop=C4\n&out map=sample [&arp * &lead]', input);
    expect(JSON.stringify(wrong)).toMatch(/line 3: .*nothing/);
  });
});

describe('a processor over the keys held, run over a score (#272)', () => {
  it('reads the score’s harmony as its &held, its own stand-in and clock giving way', async () => {
    const { midi, input } = await chords();
    const keys = '&bar meter("4/4") step=120bpm\n&held ~\n&arp over=&held step=16n 0 1 2 3\n&lead s=saw loop=C4\n&out map=sample [&arp * &lead * .3]';
    const p = processorPiece(midi, keys);
    if ('problem' in p) throw new Error(p.problem);
    expect(p.text).toContain('&held step=4n [-3,0,4]@4');
    expect(p.text).toContain('# &held ~');
    expect(p.text).toContain('# &bar meter');
    const out = runCellsProcessor(midi, keys, input);
    if ('problem' in out) throw new Error(out.problem);
    expect(out.notes.slice(0, 5).map((n) => n.key)).toEqual([57, 60, 64, 69, 57]);
  });

  it('an arpeggio of the keys held through cells’ `held_arp` (the seed’s up to seed 16) plays over its chords', async () => {
    const { midi, input } = await chords();
    const out = runCellsProcessor(midi, '&bar meter("4/4") step=120bpm\n&held ~\n&arp from held_arp &held\n&lead s=saw loop=C4\n&out map=sample [&arp * &lead * .25]', input);
    if ('problem' in out) throw new Error(out.problem);
    expect(out.notes.length).toBeGreaterThan(16);
    expect(out.notes[0]!.key).toBe(57);
  });
});

describe('the seed’s processors in cells (decision 059)', () => {
  it('are pages of engine cells, a piece each, running over the seed’s chords: cells’ Arpeggiator, Sequencer, Euclid, Chords, Transpose and Scale lock', async () => {
    const files = await seedFilesOnce();
    const { midi, input } = await chords();
    const played: number[][] = [];
    for (const p of SEED_CELLS_PROCESSORS) {
      const file = files.find((f) => f.path === `processors/seed/${p.slug}.md`)!;
      const read = readEntry(`processors/seed/${p.slug}`, file.data as string);
      expect('page' in read && read.page).toMatchObject({ kind: 'processor', engine: 'cells', stream: 'events', cells: { role: 'piece' } });
      const piece = readPiece(file.data as string);
      if ('problems' in piece) throw new Error(piece.problems.join('; '));
      const out = runCellsProcessor(midi, piece.text, input);
      if ('problem' in out) throw new Error(out.problem);
      played.push(out.notes.slice(0, 6).map((n) => n.key));
    }
    expect(played).toEqual([
      // (cells' own: the arpeggiator up two octaves, the sequencer two octaves under the root, A minor's seventh on A,
      // the chords themselves moved by nothing as it starts)
      [57, 60, 64, 69, 72, 76],
      [33, 33, 45, 33, 36, 40],
      // (the Euclid's hits on the root, the Scale lock's chords on C minor: A to A flat, E to E flat)
      [57, 57, 57, 57, 57, 53],
      [57, 60, 64, 67, 57, 60],
      [57, 60, 64, 53, 57, 60],
      [56, 60, 63, 53, 56, 60],
    ]);
  });
  it('voices cells’ Chords by its controls: turned once over A minor it is C E G A, spread once it opens (cells#1247, #1272)', async () => {
    const { midi, input } = await chords();
    const text = SEED_CELLS_PROCESSORS.find((p) => p.slug === 'chords')!.text;
    const keys = controlsOf(compileSource(text), text).map((c, _, all) => freeKeyOf(c, all));
    expect(keys).toEqual(expect.arrayContaining(['chord voicing', 'chord voicing 2']));
    const first = (values: Record<string, number>) => {
      const out = runCellsProcessor(midi, withStageValues(text, values), input);
      if ('problem' in out) throw new Error(out.problem);
      return out.notes
        .filter((n) => n.tick === out.notes[0]!.tick)
        .map((n) => n.key)
        .sort((a, b) => a - b);
    };
    expect(first({})).toEqual([57, 60, 64, 67]);
    expect(first({ 'chord voicing': 1 })).toEqual([60, 64, 67, 69]);
    expect(first({ 'chord voicing 2': 1 })).not.toEqual([57, 60, 64, 67]);
  });
});

describe('what a processor plays over', () => {
  it('reads a score through its stand-in &in, the keys held through &held, or neither', () => {
    expect(processorInput(ARP)).toBe('score');
    for (const p of SEED_CELLS_PROCESSORS) expect(processorInput(p.text), p.slug).toBe(p.slug === 'transpose' || p.slug === 'scale-lock' ? 'notes' : 'score');
    expect(processorInput('&held ~\n&arp over=&held step=16n 0 1\n&lead s=saw loop=C4\n&out map=sample [&arp * &lead]')).toBe('keys');
    expect(processorInput('&lead s=saw loop=C4')).toBeUndefined();
    expect(processorInput(TRANSPOSE)).toBe('notes');
  });
});

// (cells' Transpose, docs/language/processors.md @ v0.39.0: a pitch held on a score's notes' mix, its stand-in's lines `&in…`)
const TRANSPOSE = [
  '&bar meter("4/4") step=120bpm laps=4',
  '&inBass step=1m -15 -19 -12 -17',
  '&inBassVoice s=saw loop=C4',
  '&inNotes [&inBass * &inBassVoice * .25]',
  '&shift hold step=1m free(5, -48..48)',
  '&out map=sample [&inNotes * &shift]',
].join('\n');

describe('a processor over a score’s notes (cells#1220)', () => {
  it('moves every pitched note of a score, each with its own start and length, and leaves its drums out', async () => {
    const { midi, input } = await chords();
    const out = runCellsProcessor(midi, TRANSPOSE, input);
    if ('problem' in out) throw new Error(out.problem);
    expect(out.notes.map((n) => [n.key - 5, n.tick, n.ticks])).toEqual(input.notes.map((n) => [n.key, n.tick, n.ticks]));
    const band = await seedScore('scores/seed/band-a-minor.mid');
    const file = readMidi(band);
    if ('problem' in file) throw new Error(file.problem);
    const moved = runCellsProcessor(band, TRANSPOSE, file);
    if ('problem' in moved) throw new Error(moved.problem);
    expect(moved.notes.length).toBe(file.notes.filter((n) => n.channel !== 9).length);
    const made = processorPiece(band, TRANSPOSE);
    expect('text' in made && made.text).toMatch(/^&inNotes \[/m);
    expect('text' in made && made.text).not.toMatch(/note=\d+ /);
  });
});

describe('a processor’s values where it is used (decision 186)', () => {
  it('are written into its free()s by name, a choice by its word, the rest kept', () => {
    const arp = SEED_CELLS_PROCESSORS.find((p) => p.slug === 'arpeggiator')!.text;
    const set = withStageValues(arp, { 'arp choice': 'latch', 'arp choice 2': 'down', 'arp legato': 0.8 });
    expect(set).toContain('gaps=free(0, 0..1, "latch gaps")');
    expect(set).toContain('figure(free(1, 0..4, "up down updown played pick"), free(2, 1..4))');
    expect(set).toContain('legato=free(0.8, 0.1..1)');
    expect(withStageValues(arp, undefined)).toBe(arp);
    expect(latchedText(arp)).toBe(false);
    expect(latchedText(set)).toBe(true);
  });
});
