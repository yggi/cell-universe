import { createHash } from 'node:crypto';
import { compileSource, createPlayer } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { describe, expect, it } from 'vitest';
import { FORMAT, isItem, readLibrary } from '../format/library';
import { notesOfPart, partVoice, scorePartsOf } from '../midi/parts';
import { readMidi } from '../midi/smf';
import { performanceOf } from '../perform/performance';
import { withPages } from '../cells/cells';
import { drumMembersOf, headFor, headsOf, performancePiece, type CellsVoice } from '../cells/perform';
import { instrumentOf, instrumentText } from '../cells/through';
import { SEED_PIECES } from './pieces';
import { seedFiles } from './index';

const sha256 = async (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const peak = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe('the seed’s pieces, performed as the app writes them (decision 140)', async () => {
  const files = await seedFiles(sha256);
  const texts: Record<string, string> = { 'universe.md': `---\nformat: ${FORMAT}\ntitle: Seed\n---\n` };
  for (const f of files) if (typeof f.data === 'string') texts[f.path] = f.data;
  const library = readLibrary(
    texts,
    files.map((f) => f.path),
  );

  for (const p of SEED_PIECES.filter((x) => x.key !== 'bwv847'))
    it(`${p.key} compiles with no problem and sounds, every voice on the instrument the piece takes for it`, () => {
      const midi = readMidi(files.find((f) => f.path === `scores/seed/pieces/${p.slug}.mid`)!.data as Uint8Array);
      if ('problem' in midi) throw new Error(midi.problem);
      const parts = scorePartsOf(midi);
      const { voicings } = performanceOf(library.pages.get(`processors/seed/${p.slug}-performed`)!.meta);
      const pages: { name: string; text: string }[] = [];
      const voices: CellsVoice[] = voicings.map((v) => {
        const part = parts.find((x) => x.id === v.part)!;
        const page = library.pages.get(v.to)!;
        const text = texts[`${v.to}.md`]!;
        if (!pages.some((x) => x.name === v.to)) pages.push({ name: v.to, text });
        const own = instrumentText(text)!;
        const drums = isItem(page) && page.tags.includes('drums');
        const members = drums ? drumMembersOf(own) : null;
        const head = drums ? undefined : headFor(headsOf(own), partVoice(part));
        return { notes: notesOfPart(midi.notes, part), instrument: instrumentOf(text)!, drums, ...(members ? { members } : {}), ...(head ? { head } : {}) };
      });
      const piece = performancePiece({ ppq: midi.ppq, micros: midi.tempos[0]?.micros ?? 500000, end: midi.end, title: p.slug, voices });
      if ('problem' in piece) throw new Error(piece.problem);
      const resolve = resolverOf(withPages(undefined, pages));
      const r = compileSource(piece.text, undefined, { resolve });
      expect(r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message)).toEqual([]);
      const player = createPlayer({ sampleRate: 24000, compile: { resolve } });
      expect(player.load(piece.text).ok).toBe(true);
      // (its first 20 s: every piece has begun sounding by then)
      let loud = 0;
      for (let s = 0; s < 20 && loud < 0.01; s++) loud = Math.max(loud, peak(player.render(24000).mix[0]));
      expect(loud).toBeGreaterThan(0.01);
    });
});
