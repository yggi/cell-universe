/**
 * The seed's pieces (decision 105): four of cells' examples (Zelluläre Aktivität, Bach's C minor prelude and fugue,
 * Cellular Brothers, Hypercell) as scores, their MIDI written by cells itself (`pieceMidi`, a track a voice) at the tag
 * this app pins, so they are what cells plays; and a performance of each on the seed's instruments, kept as decision
 * 069 keeps one, each part on the instrument its range or its drums ask for. They stand until cells writes the pieces as
 * a score and instruments of their own (yggi/cells#1076). Pure.
 */
import { codeShifts, compileSource, pieceMidi, readPiece, writeMidi } from '@yggi/cells';
import { EXAMPLES, resolverOf } from '@yggi/cells/library';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { readMidi, type MidiFile } from '../midi/smf';
import { scorePartsOf, type ScorePart } from '../midi/parts';
import { plainPerformance, type Performance } from '../perform/performance';

/** A piece of cells' examples: its key there, the seed's slug for it, what it is. */
export interface SeedPiece {
  readonly key: string;
  readonly slug: string;
  readonly about: string;
}

export const SEED_PIECES: readonly SeedPiece[] = [
  { key: 'zell', slug: 'zellulaere-aktivitaet', about: 'In the manner of Kraftwerk: Am, F, C, G, built layer by layer, and it ends.' },
  { key: 'bwv847', slug: 'bwv-847', about: 'Bach’s Prelude and Fugue in C minor from the first book of the Well-Tempered Clavier, for five synths.' },
  { key: 'brothers', slug: 'cellular-brothers', about: 'A big-beat piece: a break, an acid line, a siren and a riser, in E.' },
  { key: 'hypercell', slug: 'hypercell', about: 'Rave at 160 BPM: a hook on two saws, stabs, a pad, a roll and a riser, in C.' },
];

/** A piece's MIDI file as cells writes it, its title, and the tag of cells it is of. */
export function pieceScore(p: SeedPiece): { readonly bytes: Uint8Array; readonly title: string } {
  const example = (EXAMPLES as Readonly<Record<string, (typeof EXAMPLES)[keyof typeof EXAMPLES] | undefined>>)[p.key];
  if (!example) throw new Error(`cells has no example ${p.key}`);
  const file = readPiece(example.file);
  if ('problems' in file) throw new Error(`cells' ${p.key}: ${file.problems.map((x) => x.message).join('; ')}`);
  const r = compileSource(file.text, undefined, { resolve: resolverOf(EMPTY_LAYER) });
  if (!r.ok) throw new Error(`cells' ${p.key} doesn't compile`);
  const title = typeof file.frontmatter?.title === 'string' ? file.frontmatter.title : p.key;
  return { bytes: writeMidi(pieceMidi(r, codeShifts(r), r.off, title).smf), title };
}

/** Which instrument a part is first played on: drums on the kit; below E3 the bass, from C4 the lead or the piano by turns, between the pad. */
export function seedVoiceFor(part: ScorePart, nth: number, page: (slug: string) => string): string {
  if (part.drums) return page('seed-kit');
  const mid = (part.range[0] + part.range[1]) / 2;
  if (mid < 52) return page('saw-bass');
  if (mid >= 60) return page(nth % 2 ? 'fm-piano' : 'square-lead');
  return page('soft-pad');
}

/** A performance of a piece on the seed's instruments: every part on the one its range asks for. */
export function seedPerformance(file: MidiFile, page: (slug: string) => string): Performance {
  let high = 0;
  return plainPerformance(
    scorePartsOf(file).map((part) => {
      const mid = (part.range[0] + part.range[1]) / 2;
      const nth = !part.drums && mid >= 60 ? high++ : 0;
      return { part: part.id, to: seedVoiceFor(part, nth, page) };
    }),
  );
}

/** A piece's MIDI file as this app reads it, or the problem thrown. */
export function readPieceScore(bytes: Uint8Array): MidiFile {
  const f = readMidi(bytes);
  if ('problem' in f) throw new Error(f.problem);
  return f;
}
