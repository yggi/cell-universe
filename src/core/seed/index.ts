/**
 * cell-universe's seed (decision 049): recordings, scores and processors the app makes itself and offers to put in a
 * library, for a person to start from, for the tests to read, and for the tools built on them (an audition over a
 * bassline or chords). Each is an ordinary page of the format, its `source` the seed and its version, so a page of the
 * seed is known as one and a later seed can tell what it would change. Pure: its files are the same bytes everywhere.
 */
import { writePage } from '../format/page';
import { embed, linkTo } from '../format/library';
import type { YamlValue } from '../format/yaml';
import type { LibraryFile, Sha256 } from '../format/names';
import { encodeWav16 } from '../wav';
import { midiFacts, readMidi, writeMidi } from '../midi/smf';
import { ARPEGGIATOR, STAND_IN, STEP_SEQUENCER, type EventEngine } from '../events/processors';
import * as sound from './sound';
import { SEED_PPQ, SEED_SCORES } from './scores';
import { writePiece } from '@yggi/cells';
import { performanceFrontmatter } from '../perform/performance';
import { SEED_PITCHED, seedKit, type SeedInstrumentPage } from './instruments';
import { SEED_PIECES, cellsInstrumentPages, pieceInstruments, pieceScore, pieceText, pieceTitle, seedPerformance } from './pieces';
import { pageHash } from '../format/names';
import type { BroughtPage } from '../devices/driver';

export { SEED_SCORES, SEED_PPQ } from './scores';
export { SEED_RATE } from './sound';

/** The seed's version: a page of it says `source: cell-universe seed 1`; a change to any of its files is a new one. */
export const SEED_VERSION = 9;
export const SEED_SOURCE = `cell-universe seed ${SEED_VERSION}`;
/** Whether a page came from a seed, any version. */
export const isSeed = (p: { readonly meta: Readonly<Record<string, YamlValue>> }): boolean => typeof p.meta.source === 'string' && p.meta.source.startsWith('cell-universe seed ');

/** A seed recording: its folder under `recordings/seed/`, its file's name, title, tags, a line on it, and how it is made. */
export interface SeedRecording {
  readonly folder: 'drums' | 'leads' | 'pads' | 'basses' | 'fx';
  readonly slug: string;
  readonly title: string;
  readonly tags: readonly string[];
  readonly about: string;
  readonly make: () => Float32Array;
}

export const SEED_RECORDINGS: readonly SeedRecording[] = [
  { folder: 'drums', slug: 'kick', title: 'Kick', tags: ['drum', 'kick'], about: 'A sine dropping from 165 Hz to 45 Hz with a click, half a second.', make: sound.kick },
  { folder: 'drums', slug: 'snare', title: 'Snare', tags: ['drum', 'snare'], about: 'Two tones at 185 Hz and 330 Hz under noise band-passed at 2.5 kHz.', make: sound.snare },
  {
    folder: 'drums',
    slug: 'closed-hat',
    title: 'Closed hat',
    tags: ['drum', 'hat'],
    about: 'Noise and six inharmonic squares, high-passed at 3 kHz, 80 ms.',
    make: sound.closedHat,
  },
  { folder: 'drums', slug: 'open-hat', title: 'Open hat', tags: ['drum', 'hat'], about: 'The closed hat’s metal, let ring for 450 ms.', make: sound.openHat },
  { folder: 'drums', slug: 'clap', title: 'Clap', tags: ['drum', 'clap'], about: 'Three bursts of noise 10 ms apart around 1.2 kHz, then the room.', make: sound.clap },
  { folder: 'drums', slug: 'low-tom', title: 'Low tom', tags: ['drum', 'tom'], about: 'A sine falling from 130 Hz to 85 Hz.', make: sound.lowTom },
  { folder: 'drums', slug: 'high-tom', title: 'High tom', tags: ['drum', 'tom'], about: 'A sine falling from 220 Hz to 150 Hz.', make: sound.highTom },
  { folder: 'drums', slug: 'rim', title: 'Rim', tags: ['drum', 'rim'], about: 'A 1.7 kHz click with a little noise, 80 ms.', make: sound.rim },
  { folder: 'drums', slug: 'cowbell', title: 'Cowbell', tags: ['drum', 'cowbell'], about: 'Two squares at 540 Hz and 800 Hz, band-passed.', make: sound.cowbell },
  {
    folder: 'leads',
    slug: 'saw-lead-c4',
    title: 'Saw lead (C4)',
    tags: ['lead'],
    about: 'Two detuned saws through a low-pass closing from 4.9 kHz, at C4.',
    make: () => sound.sawLead(60),
  },
  { folder: 'leads', slug: 'square-lead-c5', title: 'Square lead (C5)', tags: ['lead'], about: 'A 35% pulse with a late vibrato, at C5.', make: () => sound.squareLead(72) },
  {
    folder: 'pads',
    slug: 'warm-pad-a3',
    title: 'Warm pad (A3)',
    tags: ['pad'],
    about: 'Six detuned saws, an octave among them, through a slowly swaying low-pass, at A3.',
    make: () => sound.warmPad(57),
  },
  {
    folder: 'pads',
    slug: 'glass-pad-a4',
    title: 'Glass pad (A4)',
    tags: ['pad'],
    about: 'A sine bent by another at 3.5 times its pitch, the bend fading, its octave above, at A4.',
    make: () => sound.glassPad(69),
  },
  { folder: 'basses', slug: 'sub-bass-a1', title: 'Sub bass (A1)', tags: ['bass'], about: 'A sine and its octave, gently clipped, at A1.', make: () => sound.subBass(33) },
  {
    folder: 'basses',
    slug: 'acid-bass-a1',
    title: 'Acid bass (A1)',
    tags: ['bass'],
    about: 'A saw through a resonant low-pass snapping shut, driven, at A1.',
    make: () => sound.acidBass(33),
  },
  { folder: 'fx', slug: 'riser', title: 'Riser', tags: ['fx'], about: 'Noise and a sine sweeping up over two seconds.', make: sound.riser },
  { folder: 'fx', slug: 'zap', title: 'Zap', tags: ['fx'], about: 'A saw falling from 3 kHz in a few milliseconds.', make: sound.zap },
  { folder: 'fx', slug: 'impact', title: 'Impact', tags: ['fx'], about: 'A deep falling boom with a crack of noise.', make: sound.impact },
];

/** A seed processor: its file's name, title, tags, engine and parameters. */
export interface SeedProcessor {
  readonly slug: string;
  readonly title: string;
  readonly tags: readonly string[];
  readonly engine: EventEngine;
  readonly parameters: { readonly [name: string]: YamlValue };
  readonly about: string;
}

export const SEED_PROCESSORS: readonly SeedProcessor[] = [
  {
    slug: 'arpeggiator-up',
    title: 'Arpeggio',
    tags: ['arpeggiator', 'audition'],
    engine: ARPEGGIATOR,
    parameters: { mode: 'up', rate: '1/16', octaves: 2, gate: 0.5 },
    about: 'The chords held, one note at a time in sixteenths, up over two octaves.',
  },
  {
    slug: 'arpeggiator-up-down-triplets',
    title: 'Arpeggiator, up and down in triplets',
    tags: ['arpeggiator'],
    engine: ARPEGGIATOR,
    parameters: { mode: 'updown', rate: '1/8t', octaves: 1, gate: 0.8 },
    about: 'The chords held, up and down again in eighth triplets, over one octave.',
  },
  {
    slug: 'arpeggiator-random',
    title: 'Arpeggiator, random',
    tags: ['arpeggiator'],
    engine: ARPEGGIATOR,
    parameters: { mode: 'random', rate: '1/16', octaves: 2, gate: 0.35, seed: 7 },
    about: 'The chords held, in a seeded random order over two octaves: the same order every time.',
  },
  {
    slug: 'step-sequencer-acid',
    title: 'Sequence',
    tags: ['step-sequencer', 'audition'],
    engine: STEP_SEQUENCER,
    parameters: { steps: [0, 0, 12, 0, 3, null, 7, 0, 0, 12, null, 10, 0, 7, 12, 3], rate: '1/16', octave: -2, gate: 0.5, accents: [1, 3, 9, 15], velocity: 90 },
    about: 'Sixteen sixteenths, a line in the manner of an acid bass, two octaves under the lowest note held: the chords transpose it.',
  },
  {
    slug: 'step-sequencer-pulse',
    title: 'Step sequencer, an octave pulse',
    tags: ['step-sequencer'],
    engine: STEP_SEQUENCER,
    parameters: { steps: [0, 12, 0, 12, 0, 12, 7, 12], rate: '1/8', octave: -1, gate: 0.6, latch: true },
    about: 'Eighths jumping an octave over the lowest note held, latched so it plays on between chords.',
  },
];

/**
 * A seed processor written in cells (decision 059): a piece that plays on its own over a stand-in `&in`, the seed's
 * chords, and in place of it over the score it is run over. Not auditions: the engines' pages above are.
 */
export interface SeedCellsProcessor {
  readonly slug: string;
  readonly title: string;
  readonly tags: readonly string[];
  readonly text: string;
  readonly about: string;
}

export const SEED_CELLS_PROCESSORS: readonly SeedCellsProcessor[] = [
  {
    slug: 'arpeggio-in-cells',
    title: 'Arpeggio, in cells',
    tags: ['arpeggiator', 'cells'],
    text: `${STAND_IN}\n&arp over=&in gaps step=16n up(2)\n&lead s=saw loop=C4\n&out map=sample [&arp * &inLevel * &lead]`,
    about:
      'The chord in force, up over two octaves in sixteenths, written in cells: `up(2)` counts however many notes the chord has from where it was struck, `gaps` rests where nothing is held, and `&inLevel` is how loud each chord was played.',
  },
  {
    slug: 'sequence-in-cells',
    title: 'Sequence, in cells',
    tags: ['step-sequencer', 'cells'],
    text: `${STAND_IN}\n&root over=&in gaps hold step=&in 0\n&steps step=16n legato=.5 -24 -24 -12 -24 -21 ~ -17 -24 -24 -12 ~ -14 -24 -17 -12 -21\n&accent map=amp step=16n 1 .5 .5 .5 1 .5 .5 .5 .5 1 .5 .5 .5 .5 .5 1\n&bass s=saw loop=C4\n&out map=sample [(&root + &steps) * &accent * &bass]`,
    about: 'Sixteen sixteenths over the root of the chord in force, two octaves down and accented, written in cells: the chords transpose it, and it rests where nothing is held.',
  },
  {
    slug: 'pattern-in-cells',
    title: 'Pattern over each chord, in cells',
    tags: ['arpeggiator', 'cells'],
    text: `${STAND_IN}\n&pattern over=&in gaps step=16n%&in legato=.6 0 2 1 2 3 2 1 2\n&lead s=saw loop=C4\n&out map=sample [&pattern * &inLevel * &lead]`,
    about: 'A pattern of the chord’s tones, written out, begun again from its first step wherever a chord is struck (`step=16n%&in`), however long the chord before lasted.',
  },
];

/**
 * The seed's processors over the keys a player holds (decision 133): a piece of cells whose first `from` is the fragment
 * the keys go through, over `&held`, which a setup's patch crosses a device into, on to an instrument of cells.
 */
export const SEED_KEYS_PROCESSORS: readonly SeedCellsProcessor[] = [
  {
    slug: 'keys-arpeggio',
    title: 'Arpeggio of the keys held',
    tags: ['arpeggiator', 'cells'],
    text: '&bar meter("4/4") step=120bpm\n&held ~\n&arp from held_arp &held\n&lead s=saw loop=C4\n&out map=sample [&arp * &lead * .25]',
    about:
      'The keys held, up in the order struck, a sixteenth each, through cells’ `held_arp`: cross a keyboard into it and it into an instrument in a setup’s patch, and the instrument plays the arpeggio while the app runs on the setup.',
  },
];

/**
 * A seed instrument (decision 052): one of cells' library (`id`), a page of `kind: instrument` and `engine: cells` whose
 * cells block is a seed score played through it, as cells imports the score and writes the `from` line; heard as any
 * cells piece is, and offered where a score is auditioned.
 */
export { SEED_PITCHED, SEED_KIT_MEMBERS, seedKit, type SeedInstrumentPage } from './instruments';
export { SEED_PIECES, cellsInstrumentPages } from './pieces';

/** The seed's instruments of cells (decision 105): the pitched four, then the kit (its members named by the hashes of the seed's drums). */
export const SEED_INSTRUMENTS: readonly Pick<SeedInstrumentPage, 'slug' | 'id' | 'title' | 'tags'>[] = [...SEED_PITCHED, seedKit(() => ''), ...cellsInstrumentPages()];

const SEED_TIME = '2026-12-06T00:00:00Z';

const common = (title: string, tags: readonly string[]) => ({ title, tags: [...tags], added: SEED_TIME, source: SEED_SOURCE });
const instrumentPage = (slug: string) => `instruments/seed/${slug}`;

/** A seed page as a page brought to a library (#272): its name, title, a line on it, and its files, the same bytes everywhere. */
const brought = (name: string, title: string, about: string, files: (sha256: Sha256) => Promise<readonly LibraryFile[]> | readonly LibraryFile[]): BroughtPage => ({
  name,
  title,
  about,
  files: async ({ sha256 }) => files(sha256),
});

/** A recording's WAV (44.1 kHz, 16-bit, mono) and its length in frames, made once each. */
const wavs = new Map<string, { readonly bytes: Uint8Array; readonly frames: number }>();
const wavMade = (r: SeedRecording) => {
  const key = `${r.folder}/${r.slug}`;
  let made = wavs.get(key);
  if (!made) {
    const samples = r.make();
    wavs.set(key, (made = { bytes: encodeWav16(samples, sound.SEED_RATE).bytes, frames: samples.length }));
  }
  return made;
};
const wavOf = (r: SeedRecording): Uint8Array => wavMade(r).bytes;

/** The seed's recordings, each its WAV and its page: what this computer's sampler brings (#272). */
export const SEED_RECORDING_PAGES: readonly BroughtPage[] = SEED_RECORDINGS.map((r) => {
  const dir = `recordings/seed/${r.folder}`;
  return brought(`${dir}/${r.slug}`, r.title, r.about, async (sha256) => {
    const { bytes, frames } = wavMade(r);
    const frontmatter: { [key: string]: YamlValue } = {
      kind: 'recording',
      format: 'wav',
      ...common(r.title, r.tags),
      attachment: `${r.slug}.wav`,
      hash: await pageHash(sha256, bytes),
      rate: sound.SEED_RATE,
      channels: 1,
      bits: 16,
      frames,
    };
    return [
      { path: `${dir}/${r.slug}.wav`, data: bytes },
      {
        path: `${dir}/${r.slug}.md`,
        data: writePage({ frontmatter, body: `${embed(r.title, `${r.slug}.wav`)}\n\n${r.about} Made by cell-universe’s seed, free to use (CC0).\n` }),
      },
    ];
  });
});

/** The seed's MIDI scores, each its file and its page: what auditions play (#272). */
export const SEED_SCORE_PAGES: readonly BroughtPage[] = SEED_SCORES.map((s) =>
  brought(`scores/seed/${s.slug}`, s.title, s.about, async (sha256) => {
    const bytes = writeMidi({ ppq: SEED_PPQ, name: s.title, meter: { numerator: 4, denominator: 4 }, notes: s.notes, end: s.end });
    const read = readMidi(bytes);
    if ('problem' in read) throw new Error(`the seed's ${s.slug}: ${read.problem}`);
    const frontmatter: { [key: string]: YamlValue } = {
      kind: 'score',
      ...common(s.title, s.tags),
      format: 'midi',
      attachment: `${s.slug}.mid`,
      hash: await pageHash(sha256, bytes),
      ...midiFacts(read),
    };
    return [
      { path: `scores/seed/${s.slug}.mid`, data: bytes },
      { path: `scores/seed/${s.slug}.md`, data: writePage({ frontmatter, body: `\n${s.about} Made by cell-universe’s seed, free to use (CC0).\n` }) },
    ];
  }),
);

/** The seed's processors: the event engines' pages, those written in cells over a score, and those over the keys held. */
export const SEED_PROCESSOR_PAGES: readonly BroughtPage[] = [
  ...SEED_PROCESSORS.map((p) =>
    brought(`processors/seed/${p.slug}`, p.title, p.about, () => {
      const frontmatter: { [key: string]: YamlValue } = { kind: 'processor', ...common(p.title, p.tags), engine: p.engine.id, stream: 'events', parameters: p.parameters };
      return [{ path: `processors/seed/${p.slug}.md`, data: writePage({ frontmatter, body: `\n${p.about} Made by cell-universe’s seed, free to use (CC0).\n` }) }];
    }),
  ),
  ...SEED_CELLS_PROCESSORS.map((p) =>
    brought(`processors/seed/${p.slug}`, p.title, p.about, () => {
      const frontmatter = { kind: 'processor', ...common(p.title, p.tags), engine: 'cells', stream: 'events' };
      const prose = `${p.about} Its piece plays on its own over the seed’s chords as \`&in\`; run over a score, the score takes their place. Made by cell-universe’s seed, free to use (CC0).\n`;
      return [{ path: `processors/seed/${p.slug}.md`, data: writePiece({ frontmatter, text: p.text, prose }) }];
    }),
  ),
  ...SEED_KEYS_PROCESSORS.map((p) =>
    brought(`processors/seed/${p.slug}`, p.title, p.about, () => {
      const frontmatter = { kind: 'processor', ...common(p.title, p.tags), engine: 'cells', stream: 'events' };
      return [{ path: `processors/seed/${p.slug}.md`, data: writePiece({ frontmatter, text: p.text, prose: `${p.about} Made by cell-universe’s seed, free to use (CC0).\n` }) }];
    }),
  ),
];

/** The seed's instruments of cells: the pitched four, the kit of the seed's drums, and the copies of cells' its pieces take. */
export const SEED_INSTRUMENT_PAGES: readonly BroughtPage[] = [
  ...[...SEED_PITCHED, seedKit(() => '')].map((i) =>
    brought(instrumentPage(i.slug), i.title, i.about, async (sha256) => {
      // (the kit names each drum by its recording's hash)
      const hashes = new Map<string, string>();
      if (i.slug === 'seed-kit') for (const r of SEED_RECORDINGS.filter((x) => x.folder === 'drums')) hashes.set(r.slug, await pageHash(sha256, wavOf(r)));
      const made = i.slug === 'seed-kit' ? seedKit((r) => hashes.get(r)!) : i;
      const frontmatter = { id: made.id, kind: 'instrument', ...common(made.title, made.tags), engine: 'cells' };
      const prose = `${made.about} An instrument of cells: its block is the instrument, its optional parameters its knobs, each a share from 0 to 1, set beside it where a score is performed on it. Made by cell-universe’s seed, free to use (CC0).\n`;
      return [{ path: `${instrumentPage(made.slug)}.md`, data: writePiece({ frontmatter, text: made.text, prose }) }];
    }),
  ),
  ...cellsInstrumentPages().map((i) =>
    brought(instrumentPage(i.slug), i.title, i.about, () => {
      const frontmatter = { id: i.id, kind: 'instrument', ...common(i.title, i.tags), engine: 'cells' };
      const prose = `${i.about}\n\nA copy of cells’ \`${i.of}\` at the tag this app pins, as cells writes it, so a seed piece’s performance plays each part on the instrument the piece takes for it. From yggi/cells’ seed.\n`;
      return [{ path: `${instrumentPage(i.slug)}.md`, data: writePiece({ frontmatter, text: i.text, prose }) }];
    }),
  ),
];

/** The seed's pieces of cells: each a score (its MIDI as cells writes it, its text below) and its performance on the seed's instruments. */
export const SEED_PIECE_PAGES: readonly BroughtPage[] = SEED_PIECES.flatMap((p) => {
  const at = `scores/seed/pieces/${p.slug}`;
  const made = () => {
    const { bytes, title } = pieceScore(p);
    const read = readMidi(bytes);
    if ('problem' in read) throw new Error(`the seed's ${p.slug}: ${read.problem}`);
    return { bytes, title, read };
  };
  return [
    brought(at, pieceTitle(p), p.about, async (sha256) => {
      const { bytes, title, read } = made();
      const frontmatter: { [key: string]: YamlValue } = {
        kind: 'score',
        ...common(title, ['piece', 'cells']),
        format: 'midi',
        attachment: `${p.slug}.mid`,
        hash: await pageHash(sha256, bytes),
        ...midiFacts(read),
      };
      return [
        { path: `${at}.mid`, data: bytes },
        {
          path: `${at}.md`,
          data: writePage({
            frontmatter,
            body: `\n${p.about} cells’ example \`${p.key}\` at the tag this app pins: its text below, which a performance on instruments of cells plays live (decision 154), and its MIDI as cells writes it (\`pieceMidi\`, a track a voice), so each voice is a part to perform on any instrument. Made by cell-universe’s seed from cells’ examples.\n\n\`\`\`cells\n${pieceText(p.key)}\n\`\`\`\n`,
          }),
        },
      ];
    }),
    brought(`processors/seed/${p.slug}-performed`, `${pieceTitle(p)}, on the seed’s instruments`, p.about, () => {
      const { title, read } = made();
      const performed = `${title}, on the seed’s instruments`;
      return [
        {
          path: `processors/seed/${p.slug}-performed.md`,
          data: writePage({
            frontmatter: performanceFrontmatter(performed, SEED_TIME, at, seedPerformance(read, instrumentPage, pieceInstruments(p.key))),
            body: `\nHow [[${at}]] is performed on the seed’s instruments: each part on a copy of the instrument of cells the piece takes for it, or, where it takes none, on the one its range or its drums ask for, every knob at its default. Made by cell-universe’s seed.\n`,
          }),
        },
      ];
    }),
  ];
});

/** Every page the seed brings, in its order: what this computer's engines and its auditions bring together (#272). */
export const SEED_PAGES: readonly BroughtPage[] = [...SEED_RECORDING_PAGES, ...SEED_SCORE_PAGES, ...SEED_PROCESSOR_PAGES, ...SEED_INSTRUMENT_PAGES, ...SEED_PIECE_PAGES];

/** Every file of the seed: each brought page's files, in the seed's order, and the crate that holds them. */
export async function seedFiles(sha256: Sha256): Promise<LibraryFile[]> {
  const out: LibraryFile[] = [];
  for (const p of SEED_PAGES) out.push(...(await p.files({ sha256, taken: SEED_TIME })));
  const items = out.filter((f) => f.path.endsWith('.md')).map((f) => linkTo(f.path.replace(/\.md$/, '')));
  out.push({
    path: 'crates/seed.md',
    data: writePage({
      frontmatter: { kind: 'crate', title: 'The seed', added: SEED_TIME, source: SEED_SOURCE, members: items },
      body: `\nWhat cell-universe’s seed brought: drums, leads, pads, basses and effects; melodies, basslines, drums, arpeggios and chords in A minor at 120 BPM; arpeggiators and step sequencers, three of them written in cells; four instruments of cells with knobs and a kit of the drums; six of cells’ pieces as scores, each with a performance on the instruments of cells the piece takes. A page tagged \`audition\` is offered where a sound is auditioned.\n`,
    }),
  });
  return out;
}

/** The seed's files a library lacks, by path: what adding the seed writes; nothing of the person's is overwritten. */
export async function seedToAdd(sha256: Sha256, has: (path: string) => boolean): Promise<LibraryFile[]> {
  return (await seedFiles(sha256)).filter((f) => !has(f.path));
}
