import { codeShifts, compileSource, pieceMidi, writeMidi } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { describe, expect, it } from 'vitest';
import { readMidi, writeMidi as writeSmf } from '../midi/smf';
import { SEED_PPQ, SEED_SCORES } from '../seed/scores';
import { instrumentOf, scoreThrough } from './through';

const resolve = resolverOf(EMPTY_LAYER);
const fileOf = (s: (typeof SEED_SCORES)[number]) => writeSmf({ ppq: SEED_PPQ, name: s.title, meter: { numerator: 4, denominator: 4 }, notes: s.notes, end: s.end });
/** The keys a piece plays, in order of time then key, as cells renders it to MIDI. */
const keysOf = (text: string, seconds: number) => {
  const r = compileSource(text, undefined, { resolve });
  const errors = r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message);
  if (errors.length) throw new Error(errors.join('; '));
  const f = readMidi(writeMidi(pieceMidi(r, codeShifts(r), r.off, 'x', { seconds }).smf));
  if ('problem' in f) throw new Error(f.problem);
  return f.notes;
};

describe('a score through a cells instrument (decision 052)', () => {
  for (const id of ['bass', 'pad', 'lead', 'keys']) {
    it(`plays each seed score's melodic keys as written through ${id}`, () => {
      for (const s of SEED_SCORES.filter((x) => !x.tags.includes('drums'))) {
        const r = scoreThrough(fileOf(s), id);
        if ('problem' in r) throw new Error(`${s.slug}: ${r.problem}`);
        expect(r.text).toContain(`from ${id}`);
        const want = [...new Set(s.notes.map((n) => n.key))].sort((a, b) => a - b);
        const got = [...new Set(keysOf(r.text, 8).map((n) => n.key))].sort((a, b) => a - b);
        expect(got, s.slug).toEqual(want);
      }
    });
  }
  it('plays drums on cells’ General MIDI kit, each on its own key', () => {
    for (const s of SEED_SCORES.filter((x) => x.tags.includes('drums'))) {
      const r = scoreThrough(fileOf(s), 'bass');
      if ('problem' in r) throw new Error(`${s.slug}: ${r.problem}`);
      expect(r.text).toMatch(/from gm_kit/);
      const want = [...new Set(s.notes.map((n) => n.key))].sort((a, b) => a - b);
      const got = [...new Set(keysOf(r.text, 4).map((n) => n.key))].sort((a, b) => a - b);
      expect(got, s.slug).toEqual(want);
    }
  });
  it('says why when the bytes are no MIDI file', () => {
    expect(scoreThrough(new Uint8Array([1, 2, 3]), 'bass')).toHaveProperty('problem');
  });
  it('reads the instrument a cells page takes', () => {
    expect(instrumentOf('---\nkind: instrument\nengine: cells\n---\n\n```cells\n&bassV from bass\n```\n')).toBe('bass');
  });
});
