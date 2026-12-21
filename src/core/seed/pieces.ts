/**
 * The seed's pieces (decision 105): three of cells' examples (Zelluläre Aktivität, the ensemble, Bach's C minor prelude
 * and fugue) as scores, their MIDI written by cells itself (`pieceMidi`, a track a voice) at the tag this app pins, so
 * they are what cells plays; and a performance of each, kept as decision 069 keeps one: each part on the seed's default
 * instrument for what the instrument of cells its voice takes plays (#272, in place of decision 140's copies), the parts
 * of a piece written on no instrument (Bach's) on the seed's by their range. The rest of cells' examples come with cells'
 * repository (decision 040). Pure.
 */
import { codeShifts, compileSource, pieceMidi, readPiece, references, writeMidi } from '@yggi/cells';
import { EXAMPLES, SEED_FILES, resolverOf } from '@yggi/cells/library';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { readMidi, type MidiFile } from '../midi/smf';
import { partVoice, scorePartsOf, type ScorePart } from '../midi/parts';
import { plainPerformance, type Performance } from '../perform/performance';

/** A piece of cells' examples: its key there, the seed's slug for it, what it is. */
export interface SeedPiece {
  readonly key: string;
  readonly slug: string;
  readonly about: string;
}

export const SEED_PIECES: readonly SeedPiece[] = [
  { key: 'zell', slug: 'zellulaere-aktivitaet', about: 'In the manner of Kraftwerk: Am, F, C, G, built layer by layer, and it ends.' },
  { key: 'ensemble', slug: 'ensemble', about: 'cells’ ensemble: a kit, a bass, two-voiced keys and a lead, each an instrument of its own.' },
  { key: 'bwv847', slug: 'bwv-847', about: 'Bach’s Prelude and Fugue in C minor from the first book of the Well-Tempered Clavier, for five synths.' },
];

/**
 * The default instrument each instrument of cells the kept pieces take is played on (#272): by what it plays, so every
 * part of them is on one of the seed's own, named plainly.
 */
export const DEFAULT_FOR: Readonly<Record<string, string>> = {
  zell_bass: 'saw-bass',
  zell_arp: 'stab',
  zell_lead: 'square-lead',
  drumkit: 'drum-kit',
  ensemble_kit: 'drum-kit',
  ensemble_bass: 'saw-bass',
  ensemble_keys: 'fm-piano',
  ensemble_lead: 'square-lead',
};

/** A piece of cells' examples' text, as cells reads it. */
export const pieceText = (key: string): string => {
  const example = (EXAMPLES as Readonly<Record<string, (typeof EXAMPLES)[keyof typeof EXAMPLES] | undefined>>)[key];
  if (!example) throw new Error(`cells has no example ${key}`);
  const file = readPiece(example.file);
  if ('problems' in file) throw new Error(`cells' ${key}: ${file.problems.map((x) => x.message).join('; ')}`);
  return file.text;
};

/** The instruments of cells a piece's voices take, by the voice's name (`bass`, `bd`): the id it is taken from (`zell_bass`). */
export function pieceInstruments(key: string): ReadonlyMap<string, string> {
  const out = new Map<string, string>();
  for (const r of references(pieceText(key))) if (cellsInstrumentFile(r.id)) for (const n of r.names ?? []) out.set(n.replace(/^&/, ''), r.id);
  return out;
}

/** A seed file of cells' that is an instrument, by its id: its path there, or undefined. */
function cellsInstrumentFile(id: string): string | undefined {
  return Object.keys(SEED_FILES).find((p) => p.startsWith('instruments/') && new RegExp(`^id: ${id}$`, 'm').test(SEED_FILES[p]!));
}

/** A piece of cells' examples' title, as its frontmatter gives it; its key where it gives none. */
export function pieceTitle(p: SeedPiece): string {
  const example = (EXAMPLES as Readonly<Record<string, (typeof EXAMPLES)[keyof typeof EXAMPLES] | undefined>>)[p.key]!;
  const file = readPiece(example.file);
  return !('problems' in file) && typeof file.frontmatter?.title === 'string' ? file.frontmatter.title : p.key;
}

/** A piece's MIDI file as cells writes it, its title, and the tag of cells it is of. */
export function pieceScore(p: SeedPiece): { readonly bytes: Uint8Array; readonly title: string } {
  const example = (EXAMPLES as Readonly<Record<string, (typeof EXAMPLES)[keyof typeof EXAMPLES] | undefined>>)[p.key]!;
  const file = readPiece(example.file);
  if ('problems' in file) throw new Error(`cells' ${p.key}: ${file.problems.map((x) => x.message).join('; ')}`);
  const r = compileSource(pieceText(p.key), undefined, { resolve: resolverOf(EMPTY_LAYER) });
  if (!r.ok) throw new Error(`cells' ${p.key} doesn't compile`);
  const title = typeof file.frontmatter?.title === 'string' ? file.frontmatter.title : p.key;
  return { bytes: writeMidi(pieceMidi(r, codeShifts(r), r.off, title).smf), title };
}

/** Which instrument a part is first played on: drums on the kit; below E3 the bass, from C4 the lead or the piano by turns, between the pad. */
export function seedVoiceFor(part: ScorePart, nth: number, page: (slug: string) => string): string {
  if (part.drums) return page('drum-kit');
  const mid = (part.range[0] + part.range[1]) / 2;
  if (mid < 52) return page('saw-bass');
  if (mid >= 60) return page(nth % 2 ? 'fm-piano' : 'square-lead');
  return page('soft-pad');
}

/**
 * A performance of a piece on the seed's instruments: every part on the default for the instrument of cells its voice takes
 * (`taken`, by the voice's name, the first of its label: `hookV_hookA` is `hookV`'s, `bd(A1) sd` the kit's), else on the
 * seed's own one its range asks for.
 */
export function seedPerformance(file: MidiFile, page: (slug: string) => string, taken: ReadonlyMap<string, string> = new Map()): Performance {
  let high = 0;
  // (looping, as cells loops a piece: the Loop toggle lets it end after its lap, decision 190)
  const voicings = scorePartsOf(file).map((part) => {
    const of = taken.get(partVoice(part));
    if (of && DEFAULT_FOR[of]) return { part: part.id, to: page(DEFAULT_FOR[of]) };
    const mid = (part.range[0] + part.range[1]) / 2;
    const nth = !part.drums && mid >= 60 ? high++ : 0;
    return { part: part.id, to: seedVoiceFor(part, nth, page) };
  });
  return { ...plainPerformance(voicings), loop: true };
}

/** A piece's MIDI file as this app reads it, or the problem thrown. */
export function readPieceScore(bytes: Uint8Array): MidiFile {
  const f = readMidi(bytes);
  if ('problem' in f) throw new Error(f.problem);
  return f;
}
