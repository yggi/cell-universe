/**
 * Event processors of cell-universe's own (decisions 049 and 183): an arpeggiator, a transposing step sequencer and an
 * autochord, each an engine a processor page names (`engine: arpeggiator`, `stream: events`) with its parameters in the
 * page's `parameters` map. One contract, `EventProcessor`: its parameters as data, and how it runs: as a cells piece
 * (`piece`, timed by cells), or here, note for note (`live`, a key in and its notes out at once), over the keys held
 * and over a score alike (`overNotes`).
 * Since cells v0.35.1 each is a cells piece written from its parameters (decision 066): a processor over a stand-in
 * `&in` (decision 059), run over a score as any processor written in cells is (`../cells/events.ts`), so an engine's page
 * and a page of `engine: cells` play alike, and a page may be turned into the piece it plays. Each engine's parameters
 * are declared as data (a name, a default, what it may be), the schema a control surface is drawn from. Pure.
 */
import { writePiece } from '@yggi/cells';
import type { YamlValue } from '../format/yaml';
import { freeName, slug, type LibraryFile } from '../format/names';
import type { MidiNote } from '../midi/smf';

/** A page's wiki link (the library's `linkTo`, written here so the library may read the engines without a cycle). */
const linkTo = (page: string): string => `[[${page}]]`;

/** A parameter of an event engine: its name, its default, and what it may be (choices, or a range of numbers). */
export interface EventParameter {
  readonly name: string;
  readonly label: string;
  readonly about: string;
  readonly default: YamlValue;
  readonly choices?: readonly string[];
  readonly min?: number;
  readonly max?: number;
}

/** A note as a processor takes and gives it (decision 183): a MIDI key, its velocity (1–127), struck or let go. */
export interface ProcessedNote {
  readonly note: number;
  readonly velocity: number;
  readonly on: boolean;
}

/** A processor running here (decision 183): each note taken gives the notes it plays now; a key let go lets go what it struck. */
export interface LiveProcessor {
  take(n: ProcessedNote): ProcessedNote[];
}

/**
 * An event processor (decisions 049, 066 and 183): its name (a processor page's `engine`), its parameters (the knobs a
 * surface draws), and how it runs: a cells piece its values write (`piece`, timed by cells: an arpeggiator, a
 * sequencer), or here, note for note (`live`: an autochord), or both; and a widget of its own where it has one (`steps`,
 * a step grid over its `steps` parameter).
 */
export interface EventProcessor {
  readonly id: string;
  readonly label: string;
  readonly about: string;
  readonly parameters: readonly EventParameter[];
  /** The piece its values write: a processor written in cells, over a stand-in `&in` the score run through it replaces. */
  readonly piece?: (values: Readonly<Record<string, YamlValue>>) => string;
  /** A run of it here, from its values: notes in, notes out at once. */
  readonly live?: (values: Readonly<Record<string, YamlValue>>) => LiveProcessor;
  readonly widget?: 'steps';
}

/** An event engine: an event processor by its older name. */
export type EventEngine = EventProcessor;

const RATES = ['1/4', '1/8', '1/8t', '1/16', '1/16t', '1/32'];
/** A rate as cells taps it: `1/16` is `16n`, `1/8t` `8t`; a rate not known, a sixteenth. */
export function cellsRate(rate: string): string {
  const m = /^1\/(1|2|4|8|16|32|64)(t?)$/.exec(rate.trim());
  return m ? `${m[1]}${m[2] || 'n'}` : '16n';
}

/** The seed's chords as a stand-in: what a processor's piece plays over on its own page (decision 059). */
export const STAND_IN = `&bar meter("4/4") step=120bpm laps=4
&in step=1m [-3,0,4] [-7,-3,0] [-5,0,4] [-5,-1,2]
&inLevel map=amp step=1m .48`;

const text = (v: YamlValue | undefined, d: string): string => (typeof v === 'string' ? v : d);
const num = (v: YamlValue | undefined, d: number, min: number, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : d);
/** A number as a cells line writes it: up to three places, no trailing zeros. */
const n3 = (x: number) => String(Math.round(x * 1000) / 1000);
/** A velocity as a level (`map=amp` is the square law): 127 is 1. */
const level = (velocity: number) => n3((velocity / 127) ** 2);

const FIGURES: Readonly<Record<string, string>> = { up: 'up', down: 'down', updown: 'updown', played: 'played', random: 'pick' };

/** The arpeggiator: the notes held at each step played one at a time, in an order, over octaves. */
export const ARPEGGIATOR: EventEngine = {
  id: 'arpeggiator',
  label: 'Arpeggiator',
  about: 'The notes held at each step played one at a time, in an order, over octaves; a new chord starts the order again.',
  parameters: [
    { name: 'mode', label: 'Order', about: 'up, down, up and down, as played, or a seeded random order', default: 'up', choices: ['up', 'down', 'updown', 'played', 'random'] },
    { name: 'rate', label: 'Rate', about: 'a step’s length: 1/16 a sixteenth, 1/8t an eighth triplet', default: '1/16', choices: RATES },
    { name: 'octaves', label: 'Octaves', about: 'how many octaves up the held notes are played over', default: 1, min: 1, max: 4 },
    { name: 'gate', label: 'Gate', about: 'a note’s length, as a part of its step', default: 0.5, min: 0.05, max: 1 },
    { name: 'velocity', label: 'Velocity', about: 'each note’s; 0 keeps the held note’s own', default: 0, min: 0, max: 127 },
    { name: 'seed', label: 'Seed', about: 'the random order’s seed', default: 1, min: 1, max: 65535 },
    // (cells' arpeggiator is latched where it reads its harmony without `gaps`, its decision 120: the chord before a rest kept)
    { name: 'latch', label: 'Latch', about: 'whether the last chord held plays on once its keys are let go, till a new one is struck', default: false },
  ],
  piece(v) {
    const mode = FIGURES[text(v.mode, 'up')] ?? 'up';
    const gaps = v.latch === true ? '' : ' gaps';
    const octaves = Math.round(num(v.octaves, 1, 1, 4));
    const gate = num(v.gate, 0.5, 0.05, 1);
    const velocity = Math.round(num(v.velocity, 0, 0, 127));
    const seed = mode === 'pick' ? ` seed=${Math.round(num(v.seed, 1, 1, 65535))}` : '';
    return [
      STAND_IN,
      `&arp over=&in${gaps} step=${cellsRate(text(v.rate, '1/16'))} legato=${n3(gate)}${seed} ${mode}(${octaves})`,
      '&lead s=saw loop=C4',
      `&out map=sample [&arp * ${velocity ? level(velocity) : '&inLevel'} * &lead]`,
    ].join('\n');
  },
};

/** The transposing step sequencer: a pattern of steps, each a number of semitones over the lowest note held, or a rest. */
export const STEP_SEQUENCER: EventEngine = {
  id: 'step-sequencer',
  label: 'Step sequencer',
  about: 'A pattern of steps played over and over, each a number of semitones over the lowest note held then, or a rest (null); what is played transposes it.',
  widget: 'steps',
  parameters: [
    { name: 'steps', label: 'Steps', about: 'semitones over the note held, a step each; null a rest', default: [0, 12, 0, 7] },
    { name: 'rate', label: 'Rate', about: 'a step’s length', default: '1/16', choices: RATES },
    { name: 'octave', label: 'Octave', about: 'octaves up or down from the note held', default: 0, min: -4, max: 4 },
    { name: 'gate', label: 'Gate', about: 'a note’s length, as a part of its step', default: 0.5, min: 0.05, max: 1 },
    { name: 'accents', label: 'Accents', about: 'the steps (from 1) played louder', default: [] },
    { name: 'velocity', label: 'Velocity', about: 'each note’s; an accent’s is 127', default: 90, min: 1, max: 127 },
    { name: 'latch', label: 'Latch', about: 'whether it plays on, transposed by the last note held, where nothing is', default: false },
  ],
  piece(v) {
    const rate = cellsRate(text(v.rate, '1/16'));
    const given = Array.isArray(v.steps) ? v.steps.map((s) => (typeof s === 'number' && Number.isFinite(s) ? Math.round(s) : null)) : [0];
    const steps = given.length ? given : [0];
    const accents = new Set(Array.isArray(v.accents) ? v.accents.filter((a): a is number => typeof a === 'number') : []);
    const octave = Math.round(num(v.octave, 0, -4, 4));
    const gate = num(v.gate, 0.5, 0.05, 1);
    const velocity = Math.round(num(v.velocity, 90, 1, 127));
    const latch = v.latch === true;
    return [
      STAND_IN,
      // (the chord's first tone: its lowest where it is struck at once, as the import writes a stack in the order struck)
      `&root over=&in${latch ? '' : ' gaps'} hold step=&in 0`,
      `&steps step=${rate} legato=${n3(gate)} ${steps.map((s) => (s === null ? '~' : String(s + 12 * octave))).join(' ')}`,
      `&accent map=amp step=${rate} ${steps.map((_, i) => (accents.has(i + 1) ? '1' : level(velocity))).join(' ')}`,
      '&bass s=saw loop=C4',
      '&out map=sample [(&root + &steps) * &accent * &bass]',
    ].join('\n');
  },
};

/** A rate as notes a beat, the factor of cells' `step=4n*n` (cells' processors' rate): `1/16` four, `1/8t` three. */
const RATE_PER_BEAT: Readonly<Record<string, number>> = { '1/4': 1, '1/8': 2, '1/8t': 3, '1/16': 4, '1/16t': 6, '1/32': 8 };
const perBeat = (rate: string): number => RATE_PER_BEAT[rate.trim()] ?? 4;
const FIGURE_INDEX: Readonly<Record<string, number>> = { up: 0, down: 1, updown: 2, played: 3, random: 4 };

/**
 * An engine's page as cells' own processor writes it (decision 188, cells' `docs/language/processors.md` @ v0.39.0), its
 * parameters the starts of its controls (`free()`s): the arpeggiator's latch, rate, gate, order and octaves, the step
 * sequencer's rate, gate, steps, accents and octave; what the engine played, note for note. Undefined for an engine cells
 * writes no processor for.
 */
export function cellsOfEngine(engine: EventEngine, values: Readonly<Record<string, YamlValue>>): string | undefined {
  if (engine.id === ARPEGGIATOR.id) {
    const mode = FIGURE_INDEX[text(values.mode, 'up')] ?? 0;
    const octaves = Math.round(num(values.octaves, 1, 1, 4));
    const gate = num(values.gate, 0.5, 0.05, 1);
    const velocity = Math.round(num(values.velocity, 0, 0, 127));
    const seed = mode === 4 ? ` seed=${Math.round(num(values.seed, 1, 1, 65535))}` : '';
    return [
      STAND_IN,
      `&arp over=&in gaps=free(${values.latch === true ? 0 : 1}, 0..1, "latch gaps") step=4n*free(${perBeat(text(values.rate, '1/16'))}, 1..8) legato=free(${n3(gate)}, .05..1)${seed} figure(free(${mode}, 0..4, "up down updown played pick"), free(${octaves}, 1..4))`,
      '&lead s=saw loop=C4',
      `&out map=sample [&arp * ${velocity ? level(velocity) : '&inLevel'} * &lead]`,
    ].join('\n');
  }
  if (engine.id === STEP_SEQUENCER.id) {
    const given = Array.isArray(values.steps) ? values.steps.map((x) => (typeof x === 'number' && Number.isFinite(x) ? Math.round(x) : null)) : [0];
    const steps = given.length ? given : [0];
    const accents = new Set(Array.isArray(values.accents) ? values.accents.filter((a): a is number => typeof a === 'number') : []);
    const octave = Math.round(num(values.octave, 0, -4, 4));
    const gate = num(values.gate, 0.5, 0.05, 1);
    const velocity = Math.round(num(values.velocity, 90, 1, 127));
    return [
      STAND_IN,
      `&clock step=4n*free(${perBeat(text(values.rate, '1/16'))}, 1..8) 0`,
      `&root over=&in${values.latch === true ? '' : ' gaps'} hold step=&in 0`,
      `&steps step=&clock legato=free(${n3(gate)}, .05..1) free(${steps.map((x) => (x === null ? '~' : String(x))).join(' ')})`,
      `&accent map=amp step=&clock free(${steps.map((_, i) => (accents.has(i + 1) ? '1' : level(velocity))).join(' ')})`,
      '&bass s=saw loop=C4',
      `&out map=sample [(&root + &steps + free(${12 * octave}, -48..48)) * &accent * &bass]`,
    ].join('\n');
  }
  return undefined;
}

/** The pitch classes a key is named by, from C. */
export const KEY_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
/** The scales an autochord builds in, each its seven steps from the key's tonic. */
export const SCALES: Readonly<Record<string, readonly number[]>> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  'harmonic minor': [0, 2, 3, 5, 7, 8, 11],
};
/** How many tones a chord stacks, by its name: a triad's three, a seventh's four, a ninth's five. */
const CHORD_TONES: Readonly<Record<string, number>> = { triad: 3, seventh: 4, ninth: 5 };

/**
 * The chord an autochord plays for a key (decision 183): the key moved down onto the scale where it is off it, then the
 * scale's thirds stacked over it (a triad, a seventh, a ninth), the key itself the lowest; `open` lifts the second
 * tone an octave. Each a MIDI key within 0–127.
 */
export function chordOf(key: number, o: { readonly tonic: number; readonly scale: readonly number[]; readonly tones: number; readonly open?: boolean }): number[] {
  const from = (((key - o.tonic) % 12) + 12) % 12;
  // the scale's step at or below the key
  const degree = o.scale.reduce((at, step, i) => (step <= from ? i : at), 0);
  const root = key - (from - o.scale[degree]!);
  const n = o.scale.length;
  const tones = Array.from({ length: o.tones }, (_, i) => {
    const d = degree + 2 * i;
    return root - o.scale[degree]! + o.scale[d % n]! + 12 * Math.floor(d / n);
  });
  if (o.open && tones.length > 2) tones[1]! += 12;
  return tones.filter((t) => t >= 0 && t <= 127).sort((a, b) => a - b);
}

/** The autochord: a key in, a chord of the scale out, the key its lowest. Runs here, note for note. */
export const AUTOCHORD: EventProcessor = {
  id: 'autochord',
  label: 'Autochord',
  about: 'Each key struck plays a chord of the scale built on it, the key its lowest tone; a key off the scale moves down onto it.',
  parameters: [
    { name: 'key', label: 'Key', about: 'the scale’s tonic', default: 'C', choices: KEY_NAMES },
    { name: 'scale', label: 'Scale', about: 'the scale its chords are built in', default: 'major', choices: Object.keys(SCALES) },
    { name: 'chord', label: 'Chord', about: 'how many thirds are stacked: a triad, a seventh, a ninth', default: 'triad', choices: Object.keys(CHORD_TONES) },
    { name: 'voicing', label: 'Voicing', about: 'close, or open with its second tone an octave up', default: 'close', choices: ['close', 'open'] },
  ],
  live(v) {
    const tonic = Math.max(0, KEY_NAMES.indexOf(text(v.key, 'C')));
    const scale = SCALES[text(v.scale, 'major')] ?? SCALES.major!;
    const tones = CHORD_TONES[text(v.chord, 'triad')] ?? 3;
    const open = text(v.voicing, 'close') === 'open';
    // what each key held struck, and how many keys hold each tone: a tone two chords share sounds until both let go
    const struck = new Map<number, number[]>();
    const holding = new Map<number, number>();
    return {
      take(n) {
        if (n.on) {
          const chord = chordOf(n.note, { tonic, scale, tones, open });
          struck.set(n.note, chord);
          return chord.flatMap((t) => {
            const was = holding.get(t) ?? 0;
            holding.set(t, was + 1);
            return was ? [] : [{ note: t, velocity: n.velocity, on: true }];
          });
        }
        const chord = struck.get(n.note) ?? [];
        struck.delete(n.note);
        return chord.flatMap((t) => {
          const left = (holding.get(t) ?? 1) - 1;
          if (left > 0) return (void holding.set(t, left), []);
          holding.delete(t);
          return [{ note: t, velocity: 0, on: false }];
        });
      },
    };
  },
};

/**
 * The transposition (decision 186): each note moved by semitones, kept within MIDI's keys; a part of drums left on its keys
 * unless it is set to move them. Not hardwired anywhere: a stage like any other, in a play's own chain (every part) or a
 * part's (that part alone), named by its engine where it is used, with its values there.
 */
export const TRANSPOSE: EventProcessor = {
  id: 'transpose',
  label: 'Transpose',
  about: 'Each note moved by semitones; a part of drums kept on its keys unless set to move.',
  parameters: [
    { name: 'semitones', label: 'Semitones', about: 'how far each note moves, up or down', default: 0, min: -48, max: 48 },
    { name: 'drums', label: 'Drums', about: 'a part of drums kept on its keys, or moved too', default: 'keep', choices: ['keep', 'move'] },
  ],
  live(v) {
    const by = Math.round(num(v.semitones, 0, -48, 48));
    return { take: (n) => [{ ...n, note: Math.max(0, Math.min(127, n.note + by)) }] };
  },
};

/** Whether a processor leaves a part of drums as it is, with these values (decision 186): the transposition, set to keep them. */
export const keepsDrums = (engine: EventEngine, values: Readonly<Record<string, YamlValue>>): boolean => engine.id === TRANSPOSE.id && text(values.drums, 'keep') === 'keep';

/**
 * What splits notes into parts, each through processors of its own (decision 193 step 4): its parts and its join are beside
 * its parameters, so it is run by who holds them (`arrange.ts`), never as a piece or note for note.
 */
export const ARRANGE: EventProcessor = {
  id: 'arrange',
  label: 'Arrange',
  about:
    'Its notes split into parts, by key, by drum or by how hard each is struck, or a copy to each; every part goes through processors of its own, and Merge makes them one again.',
  parameters: [
    { name: 'by', label: 'By', about: 'what tells its notes apart', default: 'range', choices: ['range', 'drum', 'velocity', 'copy'] },
    { name: 'at', label: 'At', about: 'where each part but the first begins: a key, or a velocity', default: [60] },
    { name: 'drums', label: 'Drums', about: 'the keys each part but the last takes, by drum', default: [] },
  ],
};

/** What makes parts one: a key struck twice together struck once, and one note at a time where it is set so. On its own, over one part. */
export const MERGE_EVENTS: EventProcessor = {
  id: 'merge',
  label: 'Merge',
  about: 'Notes made one part: a key struck twice at once is struck once, or the newest note alone sounds, as on an instrument that plays one at a time.',
  parameters: [
    { name: 'same', label: 'Same key', about: 'a key struck by two at once: struck once, or twice', default: 'once', choices: ['once', 'both'] },
    { name: 'atOnce', label: 'At once', about: 'every note sounds, or the newest alone', default: 'all', choices: ['all', 'newest'] },
  ],
  live(v) {
    const newest = text(v.atOnce, 'all') === 'newest';
    const once = text(v.same, 'once') === 'once';
    // how many hold each key sounding: struck again while it sounds, it ends and starts anew
    const holding = new Map<number, number>();
    return {
      take(n) {
        const was = holding.get(n.note) ?? 0;
        if (n.on) {
          const out: ProcessedNote[] = newest
            ? [...holding.keys()].map((note) => ({ note, velocity: 0, on: false }))
            : once && was
              ? [{ note: n.note, velocity: 0, on: false }]
              : [];
          if (newest) holding.clear();
          holding.set(n.note, newest ? 1 : was + 1);
          return [...out, n];
        }
        if (!was) return [];
        if (was > 1) holding.set(n.note, was - 1);
        else holding.delete(n.note);
        return was > 1 && once ? [] : [n];
      },
    };
  },
};

/** Every event engine, by id. */
export const EVENT_ENGINES: readonly EventEngine[] = [ARPEGGIATOR, STEP_SEQUENCER, AUTOCHORD, TRANSPOSE, ARRANGE, MERGE_EVENTS];

/**
 * A score's notes run through a processor running here (decision 183), as its keys would be played: each note struck
 * and let go in time, what the processor gives back made notes again, on the channel and track of the note that struck it.
 */
export function overNotes(make: () => LiveProcessor, notes: readonly MidiNote[]): MidiNote[] {
  const live = make();
  const events = notes
    .flatMap((n, i) => [
      { tick: n.tick, on: true, i },
      { tick: n.tick + n.ticks, on: false, i },
    ])
    // (at one tick, what ends first, then what starts, in the score's order)
    .sort((a, b) => a.tick - b.tick || Number(a.on) - Number(b.on) || a.i - b.i);
  const open = new Map<number, { readonly at: number; readonly velocity: number; readonly from: MidiNote }>();
  const out: MidiNote[] = [];
  for (const e of events) {
    const from = notes[e.i]!;
    for (const g of live.take({ note: from.key, velocity: from.velocity, on: e.on })) {
      if (g.on) {
        open.set(g.note, { at: e.tick, velocity: g.velocity, from });
        continue;
      }
      const o = open.get(g.note);
      if (!o) continue;
      open.delete(g.note);
      out.push({ track: o.from.track, channel: o.from.channel, key: g.note, velocity: o.velocity, tick: o.at, ticks: e.tick - o.at });
    }
  }
  return out.sort((a, b) => a.tick - b.tick || a.key - b.key);
}
export const eventEngineOf = (id: string | undefined): EventEngine | undefined => EVENT_ENGINES.find((e) => e.id === id);

/** A processor page's parameters: its `parameters` map over its engine's defaults, and a stage's values where it is used over both (decision 186). */
export function parametersOf(engine: EventEngine, meta: Readonly<Record<string, YamlValue>>, here?: Readonly<Record<string, YamlValue>>): Record<string, YamlValue> {
  const given = meta.parameters;
  const map = given && typeof given === 'object' && !Array.isArray(given) ? (given as Readonly<Record<string, YamlValue>>) : {};
  return Object.fromEntries(engine.parameters.map((p) => [p.name, here?.[p.name] ?? map[p.name] ?? p.default]));
}

/** The cells piece a processor page of an engine plays: its parameters written into the engine's piece. */
export const engineCells = (engine: EventEngine, meta: Readonly<Record<string, YamlValue>>, here?: Readonly<Record<string, YamlValue>>): string | undefined =>
  engine.piece?.(parametersOf(engine, meta, here));

/**
 * A processor page of an engine written as a page of `engine: cells` (decision 066; an engine with a `piece` alone): its piece the engine's with the
 * page's parameters, its title and tags kept, `source` the page it came from; a free name beside it. The person edits
 * the piece from there; the engine's page is left as it is.
 */
export function cellsProcessorPage(
  from: { readonly name: string; readonly title: string; readonly tags: readonly string[]; readonly meta: Readonly<Record<string, YamlValue>> },
  engine: EventEngine,
  o: { readonly taken: (name: string) => boolean; readonly added?: string },
): { readonly name: string; readonly file: LibraryFile } {
  const dir = from.name.includes('/') ? from.name.slice(0, from.name.lastIndexOf('/')) : 'processors';
  const name = freeName(`${dir.startsWith('processors') ? dir : 'processors'}/${slug(`${from.title} in cells`, 'processor')}`, o.taken);
  const frontmatter: { [key: string]: YamlValue } = {
    kind: 'processor',
    title: `${from.title}, in cells`,
    tags: [...new Set([...from.tags.filter((t) => t !== 'audition'), 'cells'])],
    ...(o.added ? { added: o.added } : {}),
    source: linkTo(from.name),
    engine: 'cells',
    stream: 'events',
  };
  const prose = `[[${from.name}]]’s ${engine.label.toLowerCase()} written as the cells piece it plays: its piece plays on its own over the seed’s chords as \`&in\`; run over a score, the score takes their place.\n`;
  return { name, file: { path: `${name}.md`, data: writePiece({ frontmatter, text: engineCells(engine, from.meta) ?? '', prose }) } };
}
