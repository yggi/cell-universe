// Cells for every score (decision 187): each seed MIDI score's cells player compiles over the seed's instruments and
// plays back every note it has, a part's notes on its own voices; the empty score and its click compile and tick.
import { describe, expect, it } from 'vitest';
import { codeShifts, compileSource, pieceMidi, writeMidi as writeCellsMidi } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { readMidi, type MidiFile } from '../midi/smf';
import { scorePartsOf } from '../midi/parts';
import { textPiece } from './score-text';
import { cellsBlockOf } from './block';
import { transportOf } from './perform';
import { beatsOf, cellsPlayerOf, emptyScoreText, withClick, withSwing } from './player';
import { seedFilesOnce } from '../../../tools/seed-files';

function played(text: string, seconds?: number): MidiFile {
  const r = compileSource(text, undefined, { resolve: resolverOf(EMPTY_LAYER) });
  expect(
    r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message),
    text,
  ).toEqual([]);
  const f = readMidi(writeCellsMidi(pieceMidi(r, codeShifts(r), r.off, 'x', seconds ? { seconds } : {}).smf));
  if ('problem' in f) throw new Error(f.problem);
  return f;
}

describe('a MIDI score has a cells player (decision 187)', () => {
  it('plays back every note of each seed score, on a voice of each part', async () => {
    // (the seed's pieces are cells' own, their text beside them: none needs a player, and one changes its tempo)
    const files = (await seedFilesOnce()).filter((f) => f.path.startsWith('scores/seed/') && f.path.endsWith('.mid') && !f.path.includes('/pieces/'));
    expect(files.length).toBeGreaterThan(5);
    const none: string[] = [];
    for (const f of files) {
      const midi = readMidi(f.data as Uint8Array);
      if ('problem' in midi) throw new Error(midi.problem);
      const player = cellsPlayerOf(midi, f.path);
      if ('why' in player) {
        none.push(`${f.path}: ${player.why}`);
        continue;
      }
      for (const p of scorePartsOf(midi)) expect(player.voices.get(p.id)?.length, `${f.path} ${p.label}`).toBeGreaterThan(0);
      expect(player.text, f.path).toMatch(/swing=8n:free\(/);
      const back = played(player.text);
      expect(back.notes.length, f.path).toBe(midi.notes.length);
      expect(played(withClick(player.text)).notes.length, `${f.path} clicked`).toBeGreaterThan(midi.notes.length);
      // (each part put on an instrument as the stage puts it, decision 154: its line written anew, every note still played)
      const parts = scorePartsOf(midi).map((p) => ({
        names: [...player.voices.get(p.id)!],
        on: p.drums ? { instrument: 'gm_kit', heads: [], drums: true, members: null, params: [] } : { instrument: 'zell_bass', heads: [], params: [] },
      }));
      const on = textPiece(player.text, parts);
      if ('problem' in on) throw new Error(`${f.path}: ${on.problem}`);
      expect(played(on.text).notes.length, f.path).toBe(midi.notes.length);
      // (a melodic part off: its notes left to the MIDI beside it; a kit of cells' takes no `off`, so a part of drums
      // off plays the score from its notes, a follow-up)
      const at = scorePartsOf(midi).findIndex((p) => !p.drums);
      if (at < 0) continue;
      const off = textPiece(
        player.text,
        parts.map((p, i) => (i === at ? { names: p.names } : p)),
      );
      if ('problem' in off) throw new Error(`${f.path}: ${off.problem}`);
      const id = scorePartsOf(midi)[at]!.id;
      expect(played(off.text).notes.length, f.path).toBe(midi.notes.filter((n) => `${n.track}:${n.channel}` !== id).length);
    }
    expect(none).toEqual([]);
  });

  it('refuses a score whose tempo changes, and one with no notes', async () => {
    const bwv = (await seedFilesOnce()).find((f) => f.path === 'scores/seed/pieces/bwv-847.mid')!;
    expect(cellsPlayerOf(readMidi(bwv.data as Uint8Array) as MidiFile, 'x')).toEqual({ why: 'its tempo changes as it plays' });
    expect(cellsPlayerOf({ ppq: 96, notes: [], tempos: [], meters: [], end: 0 } as unknown as MidiFile, 'x')).toEqual({ why: 'it has no notes' });
  });
});

describe('the empty score and its click (decision 187)', () => {
  it('compiles with nothing on it', () => expect(played(emptyScoreText(), 2).notes).toEqual([]));

  it('clicks on each beat of its meter, the downbeat louder', () => {
    const f = played(withClick(emptyScoreText('3/4', 120), '3/4'), 1.5);
    expect(f.notes.length).toBe(3);
    expect(f.notes[0]!.velocity).toBeGreaterThan(f.notes[1]!.velocity);
  });

  it('clicks on each of the seed’s pieces of cells', async () => {
    for (const f of (await seedFilesOnce()).filter((x) => x.path.startsWith('scores/seed/pieces/') && x.path.endsWith('.md'))) {
      const text = cellsBlockOf(f.data as string)!.text;
      const r = compileSource(withClick(text), undefined, { resolve: resolverOf(EMPTY_LAYER) });
      expect(
        r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message),
        f.path,
      ).toEqual([]);
    }
  });

  it('offers its tempo and swing to the transport', () => {
    expect(transportOf(emptyScoreText())).toEqual({ tempo: { lo: 40, hi: 240 }, swing: { lo: 0.5, hi: 0.75 } });
  });

  it('counts a compound meter in dotted quarters', () => {
    expect(beatsOf('6/8')).toEqual({ beats: 2, step: '4n.' });
    expect(beatsOf('7/8')).toEqual({ beats: 7, step: '8n' });
  });

  it('sets the swing within its range', () => {
    expect(withSwing(emptyScoreText(), 0.66)).toMatch(/swing=8n:free\(0\.66, 0\.5\.\.0\.75\)/);
    expect(withSwing(emptyScoreText(), 2)).toMatch(/free\(0\.75,/);
  });
});
