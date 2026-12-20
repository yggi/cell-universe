// An engine's page as cells' own processor writes it (decision 188): what the engine played, note for note.
import { describe, expect, it } from 'vitest';
import { compileSource } from '@yggi/cells';
import { controlsOf } from '@yggi/cells/edit';
import { readMidi } from '../midi/smf';
import { runCellsProcessor } from '../cells/events';
import { cellsOfEngine, engineCells } from './processors';
import { RETIRED_PAGES } from './retired-pages.fixture';
import { seedFilesOnce } from '../../../tools/seed-files';

const scores = ['scores/seed/chords-am-f-c-g.mid', 'scores/seed/band-a-minor.mid'];

describe('an engine’s page as cells’ own processor (decision 188)', () => {
  it('plays what the engine’s piece played over the seed’s scores, each seed page of the arpeggiator and the step sequencer, every parameter a control', async () => {
    const files = await seedFilesOnce();
    const pages = RETIRED_PAGES;
    expect(pages.length).toBe(5);
    for (const p of pages) {
      const text = cellsOfEngine(p.engine, { ...Object.fromEntries(p.engine.parameters.map((x) => [x.name, x.default])), ...p.parameters } as never)!;
      const r = compileSource(text);
      expect(r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message)).toEqual([]);
      expect(controlsOf(r, text).length).toBe(5);
      const old = engineCells(p.engine, { parameters: p.parameters as never })!;
      for (const path of scores) {
        const midi = files.find((f) => f.path === path)!.data as Uint8Array;
        const input = readMidi(midi);
        if ('problem' in input) throw new Error(input.problem);
        const a = runCellsProcessor(midi, old, input);
        const b = runCellsProcessor(midi, text, input);
        if ('problem' in a || 'problem' in b) throw new Error(`${p.slug}: ${'problem' in a ? a.problem : ''} ${'problem' in b ? b.problem : ''}`);
        const notes = (f: typeof a) => ('notes' in f ? f.notes.map((n) => `${n.key}@${n.tick}+${n.ticks}v${n.velocity}`) : []);
        expect(notes(b), `${p.slug} over ${path}`).toEqual(notes(a));
      }
    }
  });
});
