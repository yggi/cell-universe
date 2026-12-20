// The engines as cells pieces (decision 066): each seed processor over each seed score plays what the retired engine
// played, note for note and tick for tick, but where `DIFFERS` says why not; a case listed there that comes to agree
// fails, so the list stays what is true.
import { describe, expect, it } from 'vitest';
import { codeShifts, compileSource, pieceMidi, writeMidi as writeCellsMidi } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { runCellsProcessor } from '../cells/events';
import { readMidi, type MidiFile } from '../midi/smf';
import { RETIRED_PAGES } from './retired-pages.fixture';
import {
  ARPEGGIATOR,
  EVENT_ENGINES,
  STEP_SEQUENCER,
  TRANSPOSE,
  cellsProcessorPage,
  cellsRate,
  engineCells,
  eventEngineOf,
  keepsDrums,
  overNotes,
  parametersOf,
} from './processors';
import type { YamlValue } from '../format/yaml';
import { RETIRED_ARPEGGIATOR, RETIRED_STEP_SEQUENCER, runRetired } from './retired';
import { seedFilesOnce } from '../../../tools/seed-files';

const at = (f: MidiFile) => f.notes.map((n) => `${n.key}@${n.tick}`);

/** The seed's pairs whose translation plays otherwise, and why. */
const DIFFERS: Readonly<Record<string, string>> = {
  // a note 0.6 of a sixteenth long: the engine heard the gap after it at an eighth triplet; cells' import, on its grid, none
  'arpeggiator-up-down-triplets × arpeggio-up': 'the import’s grid',
  // stabs that start after the bar line, latched: the engine plays nothing before the first; cells, the last one's, round the lap
  'step-sequencer-pulse × chords-stabs': 'a latch before the first chord',
};

describe('an engine is a cells piece written from its parameters (decision 066)', () => {
  it('writes a rate as cells taps it', () => {
    expect(['1/4', '1/8', '1/8t', '1/16', '1/16t', '1/32', 'fast'].map(cellsRate)).toEqual(['4n', '8n', '8t', '16n', '16t', '32n', '16n']);
  });

  it('plays on its own over the stand-in, with every parameter at its default', () => {
    // (the seed's pages of them up to seed 16: the autochord runs here, decision 183)
    for (const engine of EVENT_ENGINES.filter((e) => e.piece)) {
      const r = compileSource(engineCells(engine, {})!, undefined, { resolve: resolverOf(EMPTY_LAYER) });
      expect(
        r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message),
        engine.id,
      ).toEqual([]);
      const f = readMidi(writeCellsMidi(pieceMidi(r, codeShifts(r), r.off, 'x', { seconds: 2 }).smf));
      expect('notes' in f && f.notes.length, engine.id).toBeGreaterThan(0);
    }
  });

  it('says its order, octaves, gate, velocity and seed in cells’ words', () => {
    const arp = (parameters: Record<string, unknown>) => engineCells(ARPEGGIATOR, { parameters: parameters as never })!.split('\n');
    expect(arp({ mode: 'updown', rate: '1/8t', octaves: 2, gate: 0.8 })).toContain('&arp over=&in gaps step=8t legato=0.8 updown(2)');
    expect(arp({ mode: 'random', seed: 7 })).toContain('&arp over=&in gaps step=16n legato=0.5 seed=7 pick(1)');
    expect(arp({ velocity: 0 }).at(-1)).toBe('&out map=sample [&arp * &inLevel * &lead]');
    // (latched: its harmony read without gaps, the chord before a rest kept, cells' decision 120)
    expect(arp({ latch: true })).toContain('&arp over=&in step=16n legato=0.5 up(1)');
    expect(arp({ velocity: 127 }).at(-1)).toBe('&out map=sample [&arp * 1 * &lead]');
    const seq = engineCells(STEP_SEQUENCER, { parameters: { steps: [0, null, 7], octave: -1, accents: [1], velocity: 90, latch: true } })!.split('\n');
    expect(seq).toContain('&root over=&in hold step=&in 0');
    expect(seq).toContain('&steps step=16n legato=0.5 -12 ~ -5');
    expect(seq).toContain('&accent map=amp step=16n 1 0.502 0.502');
  });

  it('plays the seed’s scores as the retired engine did', async () => {
    const files = await seedFilesOnce();
    const scores = files.filter(
      (f) => f.path.startsWith('scores/seed/') && f.path.endsWith('.mid') && !f.path.includes('drums') && !f.path.includes('band') && !f.path.includes('/pieces/'),
    );
    expect(scores.length).toBeGreaterThan(4);
    const seen: string[] = [];
    // (the seed's pages of them up to seed 16: the autochord runs here, decision 183)
    for (const p of RETIRED_PAGES) {
      if (p.parameters.mode === 'random') continue; // (cells draws its own order from the seed: the same each time, not the engine's)
      const engine = eventEngineOf(p.engine.id)!;
      const values = parametersOf(engine, { parameters: p.parameters as never });
      for (const s of scores) {
        const input = readMidi(s.data as Uint8Array);
        if ('problem' in input) throw new Error(input.problem);
        const was = runRetired(input, engine === ARPEGGIATOR ? RETIRED_ARPEGGIATOR : RETIRED_STEP_SEQUENCER, values);
        const now = runCellsProcessor(s.data as Uint8Array, engineCells(engine, { parameters: p.parameters as never })!, input);
        if ('problem' in now) throw new Error(`${p.slug}: ${now.problem}`);
        const pair = `${p.slug} × ${s.path.replace(/^scores\/seed\/|\.mid$/g, '')}`;
        if (DIFFERS[pair]) seen.push(pair);
        if (DIFFERS[pair]) expect(at(now), `${pair}: ${DIFFERS[pair]}`).not.toEqual(at(was));
        else expect(at(now), pair).toEqual(at(was));
      }
    }
    expect(seen.sort()).toEqual(Object.keys(DIFFERS).sort());
  });
});

describe('an engine’s page written in cells (decision 066)', () => {
  it('is a processor of engine cells beside it, its piece the engine’s with the page’s parameters, its source the page', async () => {
    const { readEntry } = await import('../format/library');
    const made = cellsProcessorPage(
      { name: 'processors/seed/arpeggiator-up', title: 'Arpeggio', tags: ['arpeggiator', 'audition'], meta: { parameters: { mode: 'down', octaves: 2 } } },
      ARPEGGIATOR,
      { taken: (n) => n === 'processors/seed/arpeggio-in-cells', added: '2026-12-07' },
    );
    expect(made.name).toBe('processors/seed/arpeggio-in-cells-2');
    const read = readEntry(made.name, made.file.data as string);
    expect('page' in read && read.page).toMatchObject({
      kind: 'processor',
      title: 'Arpeggio, in cells',
      tags: ['arpeggiator', 'cells'],
      engine: 'cells',
      stream: 'events',
      source: { page: 'processors/seed/arpeggiator-up' },
      cells: { role: 'piece' },
    });
    expect(made.file.data as string).toContain('&arp over=&in gaps step=16n legato=0.5 down(2)');
  });
});

describe('the transposition, a stage like any other (decision 186)', () => {
  it('moves each note within MIDI’s keys, and keeps drums unless set to move them', () => {
    const notes = [
      { track: 0, channel: 0, key: 60, velocity: 90, tick: 0, ticks: 10 },
      { track: 0, channel: 0, key: 125, velocity: 90, tick: 10, ticks: 10 },
    ];
    const up = (v: Record<string, YamlValue>) => overNotes(() => TRANSPOSE.live!(parametersOf(TRANSPOSE, {}, v)), notes).map((n) => n.key);
    expect(up({ semitones: 7 })).toEqual([67, 127]);
    expect(up({ semitones: -12 })).toEqual([48, 113]);
    expect(keepsDrums(TRANSPOSE, parametersOf(TRANSPOSE, {}))).toBe(true);
    expect(keepsDrums(TRANSPOSE, parametersOf(TRANSPOSE, {}, { drums: 'move' }))).toBe(false);
    expect(keepsDrums(ARPEGGIATOR, {})).toBe(false);
    // (a stage's values where it is used over its page's parameters)
    expect(parametersOf(ARPEGGIATOR, { parameters: { octaves: 2, mode: 'down' } }, { octaves: 3 })).toMatchObject({ octaves: 3, mode: 'down' });
  });
});
