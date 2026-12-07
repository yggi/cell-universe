/**
 * The seed's scores (decision 049): melodies, basslines, drum patterns, arpeggios and chords, all in A minor over one
 * progression (Am F C G, a bar each) at 120 BPM, so any two play together; written as notes here and as MIDI files by
 * `writeMidi`. Pure.
 */
import type { MidiNote } from '../midi/smf';

export const SEED_PPQ = 96;
const BAR = SEED_PPQ * 4;
const E = SEED_PPQ / 2; // an eighth
const S = SEED_PPQ / 4; // a sixteenth

type Note = Pick<MidiNote, 'channel' | 'key' | 'velocity' | 'tick' | 'ticks'>;

/** A seed score: its file's name, its title, what it is (its tags), and its notes. */
export interface SeedScore {
  readonly slug: string;
  readonly title: string;
  readonly tags: readonly string[];
  readonly about: string;
  readonly notes: readonly Note[];
  /** Its length in ticks: whole bars. */
  readonly end: number;
}

const n = (tick: number, ticks: number, key: number, velocity = 96, channel = 0): Note => ({ tick, ticks, key, velocity, channel });

/** The progression's roots, a bar each: A, F, C, G (in the octave of A1). */
const ROOTS = [33, 29, 36, 31];
/** Its chords, voiced close around middle C. */
const CHORDS = [
  [57, 60, 64], // Am
  [53, 57, 60], // F
  [55, 60, 64], // C
  [55, 59, 62], // G
];

/** A pattern in a bar, repeated over bars: each a list of [tick in the bar, length, key offset or key, velocity]. */
const bars = (count: number, each: (bar: number) => Note[]): Note[] => Array.from({ length: count }, (_, b) => each(b).map((x) => ({ ...x, tick: x.tick + b * BAR }))).flat();

// General MIDI's drum keys, on channel 10 (9 from 0).
const KICK = 36;
const SNARE = 38;
const CLAP = 39;
const CLOSED = 42;
const OPEN = 46;
const RIM = 37;
const d = (tick: number, key: number, velocity = 100): Note => n(tick, S, key, velocity, 9);

const SINGLE: readonly SeedScore[] = [
  {
    slug: 'melody-a-minor',
    title: 'Melody',
    tags: ['melody', 'audition'],
    about: 'A melody in A minor over Am F C G, four bars, around A4.',
    end: 4 * BAR,
    notes: [
      ...[
        [0, SEED_PPQ, 69],
        [SEED_PPQ, SEED_PPQ, 72],
        [2 * SEED_PPQ, 2 * SEED_PPQ, 76],
      ].map(([t, l, k]) => n(t!, l!, k!)),
      ...[
        [0, E, 74],
        [E, E, 72],
        [SEED_PPQ, SEED_PPQ, 69],
        [2 * SEED_PPQ, 2 * SEED_PPQ, 72],
      ].map(([t, l, k]) => n(BAR + t!, l!, k!)),
      ...[
        [0, SEED_PPQ, 67],
        [SEED_PPQ, SEED_PPQ, 72],
        [2 * SEED_PPQ, SEED_PPQ, 76],
        [3 * SEED_PPQ, SEED_PPQ, 79],
      ].map(([t, l, k]) => n(2 * BAR + t!, l!, k!)),
      ...[
        [0, E, 74],
        [E, E, 71],
        [SEED_PPQ, SEED_PPQ, 74],
        [2 * SEED_PPQ, 2 * SEED_PPQ, 67],
      ].map(([t, l, k]) => n(3 * BAR + t!, l!, k!)),
    ],
  },
  {
    slug: 'melody-pentatonic-riff',
    title: 'Melody, a pentatonic riff',
    tags: ['melody'],
    about: 'A riff on A minor’s pentatonic scale in eighths and sixteenths, two bars played twice.',
    end: 4 * BAR,
    notes: bars(4, (b) =>
      (b % 2 === 0
        ? [
            [0, E, 69],
            [E, S, 72],
            [E + S, S, 74],
            [SEED_PPQ, E, 76],
            [SEED_PPQ + E, E, 74],
            [2 * SEED_PPQ, SEED_PPQ, 72],
            [3 * SEED_PPQ, E, 69],
          ]
        : [
            [0, E, 67],
            [E, E, 69],
            [SEED_PPQ, SEED_PPQ, 72],
            [2 * SEED_PPQ + E, E, 74],
            [3 * SEED_PPQ, SEED_PPQ, 69],
          ]
      ).map(([t, l, k]) => n(t!, l!, k!, 90)),
    ),
  },
  {
    slug: 'bassline-root-fifth',
    title: 'Bassline',
    tags: ['bassline', 'audition'],
    about: 'Eighths on each chord’s root, its octave and its fifth, under Am F C G.',
    end: 4 * BAR,
    notes: bars(4, (b) => [0, 0, 12, 0, 7, 0, 12, 7].map((o, i) => n(i * E, E * 0.8, ROOTS[b]! + o, i % 2 ? 80 : 104))),
  },
  {
    slug: 'bassline-octaves',
    title: 'Bassline, octaves in sixteenths',
    tags: ['bassline'],
    about: 'Sixteenths jumping an octave on each chord’s root, a rest on every fourth, under Am F C G.',
    end: 4 * BAR,
    notes: bars(4, (b) =>
      Array.from({ length: 16 }, (_, i) => i)
        .filter((i) => i % 4 !== 3)
        .map((i) => n(i * S, S * 0.7, ROOTS[b]! + (i % 2 ? 12 : 0), i % 4 === 0 ? 110 : 85)),
    ),
  },
  {
    slug: 'drums-four-on-the-floor',
    title: 'Drums, four on the floor',
    tags: ['drums'],
    about: 'A kick on every beat, a clap on two and four, closed hats on the off-beats, an open one at the end; General MIDI’s keys on channel 10.',
    end: 2 * BAR,
    notes: bars(2, (b) => [
      ...[0, 1, 2, 3].map((q) => d(q * SEED_PPQ, KICK, 110)),
      ...[1, 3].map((q) => d(q * SEED_PPQ, CLAP, 100)),
      ...[0, 1, 2, 3].map((q) => d(q * SEED_PPQ + E, b === 1 && q === 3 ? OPEN : CLOSED, 80)),
    ]),
  },
  {
    slug: 'drums-breakbeat',
    title: 'Drums, a breakbeat',
    tags: ['drums'],
    about: 'A syncopated kick, the snare on two and four with a ghost note, hats in eighths; General MIDI’s keys on channel 10.',
    end: 2 * BAR,
    notes: bars(2, (b) => [
      d(0, KICK, 115),
      d(E + S, KICK, 90),
      d(2 * SEED_PPQ + E, KICK, 105),
      ...(b === 1 ? [d(3 * SEED_PPQ + E + S, KICK, 90)] : []),
      d(SEED_PPQ, SNARE, 110),
      d(3 * SEED_PPQ, SNARE, 110),
      d(2 * SEED_PPQ + S, SNARE, 45),
      ...Array.from({ length: 8 }, (_, i) => d(i * E, CLOSED, i % 2 ? 60 : 85)),
    ]),
  },
  {
    slug: 'drums-half-time',
    title: 'Drums, half time',
    tags: ['drums'],
    about: 'A kick on one, the snare on three, a rim click, hats in eighths: a slow feel at the same tempo; General MIDI’s keys on channel 10.',
    end: 2 * BAR,
    notes: bars(2, () => [
      d(0, KICK, 115),
      d(SEED_PPQ + E, KICK, 85),
      d(2 * SEED_PPQ, SNARE, 115),
      d(3 * SEED_PPQ + E, RIM, 70),
      ...Array.from({ length: 8 }, (_, i) => d(i * E, CLOSED, i % 2 ? 55 : 80)),
    ]),
  },
  {
    slug: 'arpeggio-up',
    title: 'Arpeggio, up two octaves',
    tags: ['arpeggio'],
    about: 'Each chord of Am F C G in sixteenths, up over two octaves, as an arpeggiator would play it, written out.',
    end: 4 * BAR,
    notes: bars(4, (b) => {
      const tones = [...CHORDS[b]!, ...CHORDS[b]!.map((k) => k + 12)];
      return Array.from({ length: 16 }, (_, i) => n(i * S, S * 0.6, tones[i % tones.length]!, i % 4 === 0 ? 100 : 80));
    }),
  },
  {
    slug: 'arpeggio-broken-chords',
    title: 'Arpeggio, broken chords',
    tags: ['arpeggio'],
    about: 'Root, fifth, octave and tenth of each chord in eighths, a broken-chord accompaniment, over Am F C G.',
    end: 4 * BAR,
    notes: bars(4, (b) => {
      const r = [57, 53, 48, 55][b]!;
      const third = b === 0 ? 3 : 4;
      return [r, r + 7, r + 12, r + 12 + third, r + 12, r + 7, r + third, r + 7].map((k, i) => n(i * E, E * 0.9, k, i === 0 ? 100 : 78));
    }),
  },
  {
    slug: 'chords-am-f-c-g',
    title: 'Chords',
    tags: ['chords', 'audition'],
    about: 'Am F C G, a bar each, held: what the arpeggiator and the step sequencer are heard over.',
    end: 4 * BAR,
    notes: bars(4, (b) => CHORDS[b]!.map((k) => n(0, BAR, k, 88))),
  },
  {
    slug: 'chords-stabs',
    title: 'Chords, off-beat stabs',
    tags: ['chords'],
    about: 'Am7 F C G as short stabs on the off-beats, a seventh added to each.',
    end: 4 * BAR,
    notes: bars(4, (b) => {
      const chord = [...CHORDS[b]!, CHORDS[b]![0]! + 10];
      return [0, 1, 2, 3].flatMap((q) => chord.map((k) => n(q * SEED_PPQ + E, S, k, q === 3 ? 70 : 92)));
    }),
  },
];

const of = (slug: string, channel: number): Note[] => SINGLE.find((x) => x.slug === slug)!.notes.map((x) => ({ ...x, channel: x.channel === 9 ? 9 : channel }));
const twice = (notes: readonly Note[], length: number): Note[] => [...notes, ...notes.map((x) => ({ ...x, tick: x.tick + length }))];

/**
 * The seed's one score of several parts (decision 069): the melody on channel 1, the bassline on 2, the chords on 3 and
 * the breakbeat's drums on 10, four bars, so a performance has parts to put each on a target of its own.
 */
const BAND: SeedScore = {
  slug: 'band-a-minor',
  title: 'Band, four parts',
  tags: ['band'],
  about: 'The melody on channel 1, the bassline on 2, the chords on 3 and a breakbeat on 10, together: performed, each part where it sounds.',
  end: 4 * BAR,
  notes: [...of('melody-a-minor', 0), ...of('bassline-root-fifth', 1), ...of('chords-am-f-c-g', 2), ...twice(of('drums-breakbeat', 9), 2 * BAR)]
    .filter((x) => x.tick < 4 * BAR)
    .sort((a, b) => a.tick - b.tick || a.channel - b.channel || a.key - b.key),
};

export const SEED_SCORES: readonly SeedScore[] = [...SINGLE, BAND];
