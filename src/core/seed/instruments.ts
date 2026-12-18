/**
 * The seed's instruments of cells (decision 105): each a cells fragment, its block the instrument itself, its head the
 * voice, its optional parameters its knobs (cells' decision 067: a signature is a panel), each a share from 0 to 1 at a
 * default where it sounds as meant, most of them moved live (cells' decision 123), and a `range=` where each sounds good. Built for performances: a part plays on any of them absolute (`loop=C4` on the copy a
 * performance takes), each keeps its own register as its `loop=` (its key 0), and each knob changes its sound at its two
 * ends. The kit is a collection of the seed's drum recordings on General MIDI's keys, by their hashes (decision 071).
 * Written as text here and read by cells; nothing here parses it. Pure.
 */
import { readPiece } from '@yggi/cells';
import { SEED_FILES } from '@yggi/cells/library';

/** A seed instrument: its page's slug, its fragment's id, its title and tags, what it is, and its cells text. */
export interface SeedInstrumentPage {
  readonly slug: string;
  readonly id: string;
  readonly title: string;
  readonly tags: readonly string[];
  readonly about: string;
  /** The seed score its audition plays by default. */
  readonly plays: string;
  readonly text: string;
}

const lines = (...l: string[]) => l.join('\n');
/** Where the seed's instruments sit in cells' style space: its centre, for every style (cells' decision 089 asks a place). */
const POINT = '&(map=style sync=.5 harm=.5 bite=.5 mood=.5)';

export const SEED_PITCHED: readonly SeedInstrumentPage[] = [
  {
    slug: 'saw-bass',
    id: 'seed_saw_bass',
    title: 'Saw bass',
    tags: ['audition', 'bass'],
    plays: 'bassline-root-fifth',
    about:
      'A saw through a resonant low-pass that closes on every note. Its knobs: `cutoff` (where the filter opens to, 60 Hz to 3 kHz) and `res` (its resonance). It sits at C2 and sounds from E1 to G3.',
    text: lines(
      `&bass from (&cutoff, &res) style=${POINT}`,
      '&bass s=saw loop=C2 range=E1..G3 lpf=60..3000 * &cutoff * &contour lpq=1..18 * &res env=&(map=adsr .004 .25 .6 .08)',
      '&contour map=adsr .003 .3 .35 .08',
      '&cutoff .4',
      '&res .3',
    ),
  },
  {
    slug: 'square-lead',
    id: 'seed_square_lead',
    title: 'Square lead',
    tags: ['audition', 'lead'],
    plays: 'melody-a-minor',
    about:
      'A square wave through a low-pass, with an echo. Its knobs: `cutoff` (300 Hz to 8 kHz) and `echo` (how much goes to the echo, three sixteenths at 120 BPM). It sits at C4 and sounds from C3 to C7.',
    text: lines(
      `&lead from (&cutoff, &echo) style=${POINT}`,
      '&lead s=square loop=C4 range=C3..C7 lpf=300..8000 * &cutoff lpq=2 env=&(map=adsr .01 .2 .6 .2) delay=0..0.6 * &echo delaytime=.375 delayfeedback=.4',
      '&cutoff .6',
      '&echo .3',
    ),
  },
  {
    slug: 'soft-pad',
    id: 'seed_soft_pad',
    title: 'Soft pad',
    tags: ['audition', 'pad'],
    plays: 'chords-am-f-c-g',
    about:
      'A saw with a slow swell through a low-pass, in a room. Its knobs: `cutoff` (200 Hz to 5 kHz) and `attack` (10 ms to 2 s, which a load moves). It sits at C3 and sounds from C2 to C6.',
    text: lines(
      `&pad from (&cutoff, &attack) style=${POINT}`,
      '&pad s=saw loop=C3 range=C2..C6 lpf=200..5000 * &cutoff env=&swell room=.4',
      '&swell map=adsr attack=.01..2 * &attack decay=.5 sustain=.8 release=.8',
      '&cutoff .5',
      '&attack .3',
    ),
  },
  {
    slug: 'fm-piano',
    id: 'seed_fm_piano',
    title: 'FM piano',
    tags: ['audition', 'keys'],
    plays: 'arpeggio-broken-chords',
    about:
      'A sine with a frequency-modulated strike that dies away, as a piano’s does. Its knobs: `tone` (how bright, a low-pass from 600 Hz to 9 kHz) and `decay` (300 ms to 3 s, which a load moves). It sits at C4 and sounds from A0 to C8.',
    text: lines(
      `&piano from (&tone, &decay) style=${POINT}`,
      '&piano s=sine loop=C4 range=A0..C8 fm=&hammer index=3 lpf=600..9000 * &tone env=&strike',
      '&hammer s=sine ratio=1',
      '&strike map=adsr attack=.002 decay=.3..3 * &decay sustain=0 release=.3',
      '&tone .5',
      '&decay .5',
    ),
  },
];

/** The kit's members: a seed drum recording's slug on General MIDI's key, by the short name cells' import writes for it. */
export const SEED_KIT_MEMBERS: readonly { readonly name: string; readonly note: number; readonly recording: string }[] = [
  { name: 'bd', note: 36, recording: 'kick' },
  { name: 'rim', note: 37, recording: 'rim' },
  { name: 'sd', note: 38, recording: 'snare' },
  { name: 'cp', note: 39, recording: 'clap' },
  { name: 'lt', note: 41, recording: 'low-tom' },
  { name: 'hh', note: 42, recording: 'closed-hat' },
  { name: 'oh', note: 46, recording: 'open-hat' },
  { name: 'ht', note: 48, recording: 'high-tom' },
  { name: 'cb', note: 56, recording: 'cowbell' },
];

/** The kit: each member a voice playing its recording as recorded (`root=` its own pitch), named by the recording's hash. */
export function seedKit(hashOf: (recording: string) => string): SeedInstrumentPage {
  return {
    slug: 'seed-kit',
    id: 'seed_kit',
    title: 'Sample kit',
    tags: ['audition', 'drums'],
    plays: 'drums-breakbeat',
    about: `The seed’s ${SEED_KIT_MEMBERS.length} drum recordings on General MIDI’s keys, each played as recorded; a drum it lacks is taken from cells’ General MIDI kit.`,
    text: lines(`* from style=${POINT}`, ...SEED_KIT_MEMBERS.map((m) => `&${m.name} note=${m.note} s=sound(${hashOf(m.recording)}) oneshot=1`)),
  };
}

/** One of cells' instruments at the tag this app pins, by its id: its text and the first line of its prose. */
function ofCells(id: string): { readonly text: string; readonly about: string } {
  const path = Object.keys(SEED_FILES).find((p) => p.startsWith('instruments/') && new RegExp(`^id: ${id}$`, 'm').test(SEED_FILES[p]!));
  if (!path) throw new Error(`cells has no instrument ${id}`);
  const file = readPiece(SEED_FILES[path]!);
  if ('problems' in file) throw new Error(`cells' ${id}: ${file.problems.map((x) => x.message).join('; ')}`);
  const about = (SEED_FILES[path]!.split('```').slice(2).join('```').trim().split('\n')[0] ?? '').trim();
  return { text: file.text, about };
}

/**
 * The rest of the default set (#272), so every part of the seed's pieces plays on one of the seed's own, named plainly:
 * a drum kit, an acid bass, a stab and the riser and siren, each a copy of cells' own at the tag this app pins (lifted
 * from yggi/cells fragments/instruments/ at that tag, read here, never retyped), and a sub bass written here.
 */
const lifted = (slug: string, of: string, title: string, tags: readonly string[], plays: string): SeedInstrumentPage => {
  const c = ofCells(of);
  return { slug, id: `seed_${of}`, title, tags, plays, about: `${c.about} A copy of cells’ \`${of}\` at the tag this app pins.`, text: c.text };
};

export const SEED_DEFAULTS: readonly SeedInstrumentPage[] = [
  lifted('drum-kit', 'drumkit', 'Drum kit', ['drums'], 'drums-breakbeat'),
  lifted('acid-bass', 'acidbass', 'Acid bass', ['bass'], 'bassline-octaves'),
  {
    slug: 'sub-bass',
    id: 'seed_sub_bass',
    title: 'Sub bass',
    tags: ['bass'],
    plays: 'bassline-root-fifth',
    about:
      'A sine, round and low, under a low-pass. Its knobs: `tone` (where the low-pass opens to, 80 Hz to 1.2 kHz) and `body` (how long each note rings, 100 ms to 1 s, which a load moves). It sits at C2 and sounds from C1 to C3.',
    text: lines(
      `&sub from (&tone, &body) style=${POINT}`,
      '&sub s=sine loop=C2 range=C1..C3 lpf=80..1200 * &tone env=&(map=adsr attack=.005 decay=.1..1 * &body sustain=.6 release=.1)',
      '&tone .4',
      '&body .5',
    ),
  },
  lifted('stab', 'synthstab', 'Stab', ['keys'], 'chords-stabs'),
  lifted('fx', 'synthfx', 'FX', ['fx'], 'melody-a-minor'),
];

/** Exciters from `lo` to `hi` semitones about a resonator's `loop=`, its braid: every key of its range a tine or bar of its own. */
const exciters = (lo: number, hi: number): string => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).join(' ');

/**
 * The seed's struck instruments: resonators (cells' `body=`, sounding in cells' own render since v0.37.1), each a set of
 * exciters one a semitone across its range, a note striking the one at its pitch, all on one board that carries each to
 * the others. They have no knobs: what a resonator is (`ring=`, `hard=`) is read as the piece is built and can't be
 * turned, and a filter or a room on it isn't heard (yggi/cells#1185). Each exciter costs the render: 25 to 37 of them
 * take 10 to 16 % of a core at 48 kHz where they were measured.
 */
export const SEED_STRUCK: readonly SeedInstrumentPage[] = [
  {
    slug: 'kalimba',
    id: 'seed_kalimba',
    title: 'Kalimba',
    tags: ['keys'],
    plays: 'melody-a-minor',
    about:
      'Steel tines on a wooden box, plucked: a tine a semitone from C4 to C6, each ringing three seconds, the box carrying each to the others, which answer faintly. A resonator of cells (`body=tine`). It sits at C4 and sounds from C4 to C6.',
    text: lines(`&kalimba from style=${POINT}`, `&kalimba body=tine loop=C4 range=C4..C6 ring=3 hard=.3 board=box coupling=.04 ${exciters(0, 24)}`),
  },
  {
    slug: 'marimba',
    id: 'seed_marimba',
    title: 'Marimba',
    tags: ['keys'],
    plays: 'arpeggio-broken-chords',
    about:
      'Wooden bars struck with soft mallets: a bar a semitone from C3 to C6, each ringing a second and a half over a box. A resonator of cells (`body=bar`). It sits at C4 and sounds from C3 to C6.',
    text: lines(`&marimba from style=${POINT}`, `&marimba body=bar loop=C4 range=C3..C6 ring=1.5 hard=.2 board=box coupling=.02 ${exciters(-12, 24)}`),
  },
];
