/**
 * cell-universe's seed (decision 049): recordings, scores and processors the app makes itself and offers to put in a
 * library, for a person to start from, for the tests to read, and for the tools built on them (an audition over a
 * bassline or chords). Each is an ordinary page of the format, its `source` the seed, its version and what brought it, so a page of the
 * seed is known as one and a later seed can tell what it would change. Pure: its files are the same bytes everywhere.
 */
import { writePage } from '../format/page';
import { embed } from '../format/library';
import type { YamlValue } from '../format/yaml';
import type { LibraryFile, Sha256 } from '../format/names';
import { encodeWav16 } from '../wav';
import { midiFacts, readMidi, writeMidi } from '../midi/smf';
import { STAND_IN } from '../events/processors';
import * as sound from './sound';
import { SEED_PPQ, SEED_SCORES } from './scores';
import { writePiece } from '@yggi/cells';
import { performanceFrontmatter } from '../perform/performance';
import { SEED_DEFAULTS, SEED_PITCHED, SEED_STRUCK, seedKit, type SeedInstrumentPage } from './instruments';
import { SEED_PIECES, pieceInstruments, pieceScore, pieceText, pieceTitle, seedPerformance } from './pieces';
import { pageHash } from '../format/names';
import type { BroughtPage } from '../devices/driver';

export { SEED_SCORES, SEED_PPQ } from './scores';
export { SEED_RATE } from './sound';

/** The seed's version: a page of it says `source: cell-universe seed 1`; a change to any of its files is a new one. */
export const SEED_VERSION = 25;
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

/**
 * A seed processor written in cells (decision 059): a piece that plays on its own over a stand-in `&in`, the seed's
 * chords, and in place of it over the score it is run over, or over the keys held; the Arpeggiator is an audition.
 */
export interface SeedCellsProcessor {
  readonly slug: string;
  readonly title: string;
  readonly tags: readonly string[];
  readonly text: string;
  readonly about: string;
}

export const SEED_CELLS_PROCESSORS: readonly SeedCellsProcessor[] = [
  // (cells' own processors of events, docs/language/processors.md @ v0.39.0, played out on a voice of their own to be
  // heard on their page: a few general ones, each control a free(), decision 183's contract)
  {
    slug: 'arpeggiator',
    title: 'Arpeggiator',
    tags: ['arpeggiator', 'cells', 'audition'],
    text: `${STAND_IN}\n&arp over=&in gaps=free(1, 0..1, "latch gaps") step=4n*free(4, 1..8) legato=free(.5, .1..1) figure(free(0, 0..4, "up down updown played pick"), free(2, 1..4))\n&lead s=saw loop=C4\n&out map=sample [&arp * &inLevel * &lead]`,
    about:
      'The chord in force, one note at a time: its latch (`gaps` rests where nothing is held, `latch` plays the last chord on), its rate in notes a beat (1 to 8), its gate, its order (up, down, up and down, as played, or picked) and its octaves (1 to 4), each a control moved as it plays. Over the keys, a figure starts again at the key struck. cells’ Arpeggiator.',
  },
  {
    slug: 'sequencer',
    title: 'Sequencer',
    tags: ['step-sequencer', 'cells'],
    text: [
      STAND_IN.replace('step=120bpm', 'step=120bpm swing=16n:free(.5, .5..1)'),
      '&clock step=4n*free(4, 1..8) 0',
      '&root over=&in gaps hold step=&in 0',
      '&shift free(0, -48..24)',
      '&gate step=&clock free(.5!16)',
      '&chance step=&clock free(0!16)',
      '&ratchet step=&clock free(1!16)',
      '&velocity map=amp step=&clock free(1!16)',
      '&notes step=&clock legato=&gate chance=&chance free(~*&ratchet?!16)',
      '&lead s=saw loop=C4',
      '&out map=sample [(&root + &notes + &shift) * &velocity * &inLevel * &lead]',
    ].join('\n'),
    about:
      'Steps set where it is used, on a stage or on a device: each its note (semitones from C4, `~` a rest), velocity, gate, chance and strikes, a braid left free each, with nothing on them as it starts; its rate in steps a beat (1 to 8), its swing, and how far up or down it plays (-48 to 24 semitones). It is run by the transport, by the transport while a key is held, or by the keys, and moved by the key struck last (decision 203). cells’ Sequencer, as microcell’s devices play it.',
  },
  {
    slug: 'euclid',
    title: 'Euclid',
    tags: ['step-sequencer', 'cells'],
    text: [
      STAND_IN.replace('step=120bpm', 'step=120bpm swing=16n:free(.5, .5..1)'),
      '&root over=&in gaps hold step=&in 0',
      '&clock step=16n*free(1, 1..4) 0',
      '&rotation step=cycle(&hits) seed=free(1, 0..99) brown(16, free(.05, .01..1), 0..15)',
      '&hits step=&clock legato=free(.5, .1..1) euclid(free(5, 0..16), 16, &rotation)',
      '&accent map=amp free(1 .6)',
      '&lead s=saw loop=C4',
      '&out map=sample [(&root + &hits) * &(map=amp over=&accent hold step=&hits &hits.hit) * &inLevel * &lead]',
    ].join('\n'),
    about:
      'The root of the chord in force, k hits spread over 16 steps (`euclid`, 0 to 16), turned by a rotation that drifts at each lap (its seed and its mutation, the walk’s step), its first hit accented, its rate (1 to 4 sixteenths) and gate and swing. cells’ Euclid.',
  },
  {
    slug: 'chords',
    title: 'Chords',
    tags: ['autochord', 'cells'],
    text: `${STAND_IN}\n&key scale(even(7, 12, free(5, 0..6, "locrian phrygian aeolian dorian mixolydian ionian lydian")), free(C))\n&shape free([0,2,4,6])\n&chord over=&key on=&in step=&in lead each=free(0, 0..1, "lowest each") spread(invert(&shape, free(0, -3..3)), free(0, 0..2))\n&pad s=saw loop=C4\n&out map=sample [&chord * &inLevel * &pad]`,
    about:
      'The key’s chord on each note held: counted from the key’s degree nearest the lowest note (`on=&in`), its mode (locrian to lydian, ionian as it starts), its tonic, and its shape a braid left free (`[0,2,4,6]` a seventh, `[0,2,4]` a triad), turned through its inversions (-3 to 3) and spread open (0 to 2) by octaves of the key; its voices led, each tone the octave that moves least from the chord before (`lead`), a tone both chords hold sounding on over the keys, and a chord on the lowest note held or on each (`each`). cells’ Chords, in place of the autochord (whose pages still run here).',
  },
  {
    slug: 'transpose',
    title: 'Transpose',
    tags: ['transpose', 'cells'],
    text: [
      '&bar meter("4/4") step=120bpm laps=4',
      '&inBass step=1m -15 -19 -12 -17',
      '&inTune step=4n 9 12 16 12 5 9 12 9 7 12 16 12 7 11 14 11',
      '&inBassVoice s=saw loop=C4',
      '&inTuneVoice s=saw loop=C4',
      '&inNotes [&inBass * &inBassVoice * .25, &inTune * &inTuneVoice * .2]',
      '&shift hold step=1m free(0, -48..48)',
      '&out map=sample [&inNotes * &shift]',
    ].join('\n'),
    about:
      'Every note of a score moved by its `shift` (-48 to 48 semitones), each with its own start and length; the drums go past it. On its page it moves a stand-in bass and tune; run over a score, the score’s notes take their place. A play’s transposition is a stage of it, played as it plays (Now, Next, Once). cells’ Transpose.',
  },
  {
    slug: 'scale-lock',
    title: 'Scale lock',
    tags: ['scale', 'cells'],
    text: [
      '&bar meter("4/4") step=120bpm laps=4',
      '&inBass step=1m -15 -19 -12 -17',
      '&inTune step=4n 9 12 16 12 5 9 12 9 7 12 16 12 7 11 14 11',
      '&inBassVoice s=saw loop=C4',
      '&inTuneVoice s=saw loop=C4',
      '&inNotes [&inBass * &inBassVoice * .25, &inTune * &inTuneVoice * .2]',
      '&key scale(even(7, 12, free(2, 0..6, "locrian phrygian aeolian dorian mixolydian ionian lydian")), free(C))',
      '&out over=&key snap=free(0, 0..3, "nearest down up off") [&inNotes]',
    ].join('\n'),
    about:
      'Every note of a score moved onto a key, each with its own start and length: to the nearest degree (a tie going down), the one below, the one above, or left as it is (`snap`), the key’s mode (aeolian as it starts) and tonic controls; the drums go past it. On its page it locks a stand-in bass and tune; run over a score, the score’s notes take their place. cells’ Scale lock.',
  },
];

/**
 * The seed's processors of audio written in cells (decision 180): a piece over the live input it is played through,
 * `&in s=input(in)`, heard live on cells' shell with an audio input of this computer's played into it.
 */
export const SEED_AUDIO_PROCESSORS: readonly SeedCellsProcessor[] = [
  {
    slug: 'tape-echo',
    title: 'Tape echo',
    tags: ['effect', 'echo', 'cells'],
    text: [
      '&lapNote label="A loop of tape as long as a beat: what the input plays is recorded, read back a lap later, and recorded over less than wholly, so it comes round again, quieter and darker each lap." about=&tape',
      '&in s=input(in) label="the input"',
      '&feed [&in]',
      '&time step=free(150bpm, 40..600) 0 label="time: a repeat a beat at this tempo"',
      '&tape write=&feed length=&time erase=free(.5, .1..1) tone=4500 drive=.3 hiss=.002 label="the tape: erase, how much of each lap is wiped"',
      '&back read=&tape at=&time wander=.0005 wanderhz=.7 label="the head, a lap behind"',
      // (a voice of its own on the same input: a level on &in is &in's wherever it is read, the tape's too)
      '&direct s=input(in) label="the input again, as it is heard"',
      '&dry [&direct * free(1, 0..1)]',
      '&out map=sample [&dry, &back * free(.5, 0..1)]',
    ].join('\n'),
    about:
      'A tape echo over what an audio input plays, written in cells: a loop of tape a beat long (`time`, 40 to 600 bpm), its head a lap behind the write head, each lap wiped by `erase` (.1 leaves many repeats, 1 one), darkened and saturated as tape is, and the echo mixed under the input (`out`). The input itself is `dry`: 0 where the echo is an effect several parts share, so it brings back the echo alone. All four move as it plays.',
  },
  {
    slug: 'reverb',
    title: 'Reverb',
    tags: ['effect', 'reverb', 'cells'],
    text: [
      '&tone free(6000, 500..18000) label="tone: how bright the room is"',
      '&in s=input(in) room=free(.5, 0..1) lpf=&tone label="the input into the room"',
      // (cells' room lets its input through: the same sound taken off again leaves the room alone, `dry` the input as it is heard)
      '&less s=input(in) lpf=&tone label="what the room let through, taken off again"',
      '&direct s=input(in) label="the input, as it is heard"',
      '&dry [&direct * free(1, 0..1)]',
      '&out map=sample [&in, &less * -1, &dry]',
    ].join('\n'),
    about:
      'A reverb over what an audio input plays, written in cells: cells’ room (some 3 s long), how much of it (`in`) and how bright (`tone`, 500 to 18000 Hz), under the input. The input itself is `dry`: 0 where the reverb is an effect several parts share, so it brings back the room alone. All three move as it plays.',
  },
  {
    slug: 'filter',
    title: 'Filter',
    tags: ['effect', 'filter', 'cells'],
    text: [
      '&in s=input(in) hpf=free(20, 20..2000) hpq=free(.7, .5..12) lpf=free(18000, 80..18000) lpq=free(.7, .5..20) ftype=24db drive=free(0, 0..1) label="the input through a low cut and a high cut, in series: a band between them"',
      '&out map=sample [&in * free(1, 0..2)]',
    ].join('\n'),
    about:
      'A filter over what an audio input plays, written in cells: a high-pass (`hpf`, the low cut, 20 to 2000 Hz) and a low-pass (`lpf`, the high cut, 80 to 18000 Hz) in series, 24 dB an octave each, each with its resonance (`hpq`, `lpq`), a drive before them and the output level after. Both open as it starts; a low cut, a high cut or a band between them as they are turned, all moving as it plays.',
  },
  {
    slug: 'compressor',
    title: 'Compressor',
    tags: ['effect', 'dynamics', 'cells'],
    text: [
      '&in s=input(in) compressor=free(-24, -60..0) compressorRatio=free(4, 1..20) compressorKnee=free(6, 0..40) compressorAttack=free(.01, 0..0.3) compressorRelease=free(.25, .02..1) label="the input through a compressor"',
      '&out map=sample [&in * free(1, 0..4)]',
    ].join('\n'),
    about:
      'A compressor over what an audio input plays, written in cells: what passes its threshold (`compressor`, -60 to 0 dB) let through at its ratio (1:1 to 20:1), over a soft knee (0 to 40 dB), clamping down in its attack (0 to 300 ms) and letting go in its release (20 ms to 1 s), then brought up again by the output level (up to four times). All six move as it plays.',
  },
];

/**
 * A seed instrument (decision 052): one of cells' library (`id`), a page of `kind: instrument` and `engine: cells` whose
 * cells block is a seed score played through it, as cells imports the score and writes the `from` line; heard as any
 * cells piece is, and offered where a score is auditioned.
 */
export { SEED_DEFAULTS, SEED_PITCHED, SEED_STRUCK, SEED_KIT_MEMBERS, seedKit, type SeedInstrumentPage } from './instruments';
export { DEFAULT_FOR, SEED_PIECES } from './pieces';

/** The seed's instruments of cells, its default set (decision 105, #272): the pitched four, the kit of its drums (named by their hashes), the rest, and the struck ones. */
export const SEED_INSTRUMENTS: readonly Pick<SeedInstrumentPage, 'slug' | 'id' | 'title' | 'tags'>[] = [...SEED_PITCHED, seedKit(() => ''), ...SEED_DEFAULTS, ...SEED_STRUCK];

const SEED_TIME = '2026-12-06T00:00:00Z';

/** What brings each part of the seed, named in its pages' `source` beside the seed's version (#272): no crate gathers them. */
type Bringer = 'the samples engine' | 'this computer’s auditions' | 'the cells engine';
const common = (title: string, tags: readonly string[], by: Bringer) => ({ title, tags: [...tags], added: SEED_TIME, source: `${SEED_SOURCE}, brought by ${by}` });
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
      ...common(r.title, r.tags, 'the samples engine'),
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
      ...common(s.title, s.tags, 'this computer’s auditions'),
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

/** What splits notes into parts and what makes them one again (decision 193), a page each to start from. */
export const SEED_GROUPS: readonly {
  readonly slug: string;
  readonly title: string;
  readonly tags: readonly string[];
  readonly about: string;
  readonly page: Readonly<Record<string, YamlValue>>;
}[] = [
  {
    slug: 'arpeggio-above',
    title: 'Low notes held, arpeggio above',
    tags: ['arrange', 'split', 'arpeggio'],
    about: 'The notes split at middle C: those below held as they are played, those from it up through the Arpeggiator, and both merged into one part again.',
    page: {
      engine: 'arrange',
      parameters: { by: 'range', at: [60] },
      parts: [{}, { events: ['[[processors/seed/arpeggiator]]'] }],
      join: { engine: 'merge', values: { same: 'once', atOnce: 'all' } },
    },
  },
  {
    slug: 'one-at-a-time',
    title: 'One note at a time',
    tags: ['merge', 'mono'],
    about: 'Only the newest note sounds: each ends as the next is struck, and of those struck together the highest is kept, as on an instrument that plays one note at a time.',
    page: { engine: 'merge', parameters: { atOnce: 'newest' } },
  },
];

/** What splits sound into parts and mixes them again (decision 193), a page each to start from. */
export const SEED_SOUND_GROUPS: typeof SEED_GROUPS = [
  {
    slug: 'echo-on-the-highs',
    title: 'Echo on the highs',
    tags: ['effect', 'crossover', 'bands', 'echo'],
    about: 'The sound split at 1 kHz: what is below passes as it is, what is above goes through the Tape echo, and both are mixed again, so the echo leaves the bass clear.',
    page: {
      engine: 'crossover',
      parameters: { by: 'frequency', at: [1000] },
      parts: [{}, { audio: ['[[processors/seed/tape-echo]]'] }],
      join: { engine: 'mixer' },
    },
  },
  {
    slug: 'parallel-compression',
    title: 'Parallel compression',
    tags: ['effect', 'mixer', 'parallel', 'dynamics'],
    about: 'The sound as it is, mixed with a copy of itself through the Compressor at a third of the level: what is quiet comes forward, and what is loud keeps its attack.',
    page: { engine: 'mixer', parts: [{}, { level: 0.33, audio: ['[[processors/seed/compressor]]'] }] },
  },
];

/** The seed's processors, written in cells but for those that split and merge: of events (over a score or the keys held) and of audio. The autochord's page left with seed 18: cells' Chords plays from the keys (cells#1234). */
export const SEED_PROCESSOR_PAGES: readonly BroughtPage[] = [
  ...SEED_CELLS_PROCESSORS.map((p) =>
    brought(`processors/seed/${p.slug}`, p.title, p.about, () => {
      const frontmatter = { kind: 'processor', ...common(p.title, p.tags, 'the cells engine'), engine: 'cells', stream: 'events' };
      const prose = `${p.about} Its piece plays on its own over a stand-in of its own; run over a score, the score takes its place. Made by cell-universe’s seed, free to use (CC0).\n`;
      return [{ path: `processors/seed/${p.slug}.md`, data: writePiece({ frontmatter, text: p.text, prose }) }];
    }),
  ),
  ...SEED_GROUPS.map((p) =>
    brought(`processors/seed/${p.slug}`, p.title, p.about, () => {
      const frontmatter = { kind: 'processor', ...common(p.title, p.tags, 'the cells engine'), stream: 'events', ...p.page };
      return [{ path: `processors/seed/${p.slug}.md`, data: writePage({ frontmatter, body: `\n${p.about} Made by cell-universe’s seed, free to use (CC0).\n` }) }];
    }),
  ),
  ...SEED_SOUND_GROUPS.map((p) =>
    brought(`processors/seed/${p.slug}`, p.title, p.about, () => {
      const frontmatter = { kind: 'processor', ...common(p.title, p.tags, 'the cells engine'), stream: 'audio', ...p.page };
      return [{ path: `processors/seed/${p.slug}.md`, data: writePage({ frontmatter, body: `\n${p.about} Made by cell-universe’s seed, free to use (CC0).\n` }) }];
    }),
  ),
  ...SEED_AUDIO_PROCESSORS.map((p) =>
    brought(`processors/seed/${p.slug}`, p.title, p.about, () => {
      const frontmatter = { kind: 'processor', ...common(p.title, p.tags, 'the cells engine'), engine: 'cells', stream: 'audio' };
      const prose = `${p.about} Its piece plays over \`&in\`, the live input: play a device or a microphone through it from its page. Made by cell-universe’s seed, free to use (CC0).\n`;
      return [{ path: `processors/seed/${p.slug}.md`, data: writePiece({ frontmatter, text: p.text, prose }) }];
    }),
  ),
];

/** The seed's instruments of cells, its default set (#272): the pitched four, the kit of its drums, the rest, each named for what it plays, and the struck ones. */
export const SEED_INSTRUMENT_PAGES: readonly BroughtPage[] = [...SEED_PITCHED, seedKit(() => ''), ...SEED_DEFAULTS, ...SEED_STRUCK].map((i) =>
  brought(instrumentPage(i.slug), i.title, i.about, async (sha256) => {
    // (the kit names each drum by its recording's hash)
    const hashes = new Map<string, string>();
    if (i.slug === 'seed-kit') for (const r of SEED_RECORDINGS.filter((x) => x.folder === 'drums')) hashes.set(r.slug, await pageHash(sha256, wavOf(r)));
    const made = i.slug === 'seed-kit' ? seedKit((r) => hashes.get(r)!) : i;
    const frontmatter = { id: made.id, kind: 'instrument', ...common(made.title, made.tags, 'the cells engine'), engine: 'cells' };
    const prose = `${made.about} An instrument of cells: its block is the instrument, its optional parameters its knobs, each a share from 0 to 1, set beside it where a score is performed on it. Made by cell-universe’s seed, free to use (CC0).\n`;
    return [{ path: `${instrumentPage(made.slug)}.md`, data: writePiece({ frontmatter, text: made.text, prose }) }];
  }),
);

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
        ...common(title, ['piece', 'cells'], 'the cells engine'),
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
            body: `\nHow [[${at}]] is performed on the seed’s instruments: each part on the default instrument that plays what the instrument of cells the piece takes for it plays, or, where it takes none, on the one its range or its drums ask for, every knob at its default. Made by cell-universe’s seed.\n`,
          }),
        },
      ];
    }),
  ];
});

/** Every page the seed brings, in its order: what this computer's engines and its auditions bring together (#272). */
export const SEED_PAGES: readonly BroughtPage[] = [...SEED_RECORDING_PAGES, ...SEED_SCORE_PAGES, ...SEED_PROCESSOR_PAGES, ...SEED_INSTRUMENT_PAGES, ...SEED_PIECE_PAGES];

/** Every file of the seed: each brought page's files, in the seed's order; no crate gathers them, each page's `source` names what brought it (#272). */
export async function seedFiles(sha256: Sha256): Promise<LibraryFile[]> {
  const out: LibraryFile[] = [];
  for (const p of SEED_PAGES) out.push(...(await p.files({ sha256, taken: SEED_TIME })));
  return out;
}

/** The seed's files a library lacks, by path: what adding the seed writes; nothing of the person's is overwritten. */
export async function seedToAdd(sha256: Sha256, has: (path: string) => boolean): Promise<LibraryFile[]> {
  return (await seedFiles(sha256)).filter((f) => !has(f.path));
}
