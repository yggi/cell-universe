/**
 * Event processors of cell-universe's own (decision 049): an arpeggiator and a transposing step sequencer, each an engine
 * a processor page names (`engine: arpeggiator`, `stream: events`) with its parameters in the page's `parameters` map.
 * Since cells v0.35.1 each is a cells piece written from its parameters (decision 066): a processor over a stand-in
 * `&in` (decision 059), run over a score as any processor written in cells is (`../cells/events.ts`), so an engine's page
 * and a page of `engine: cells` play alike, and a page may be turned into the piece it plays. Each engine's parameters
 * are declared as data (a name, a default, what it may be), the schema a control surface is drawn from. Pure.
 */
import { writePiece } from '@yggi/cells';
import type { YamlValue } from '../format/yaml';
import { freeName, slug, type LibraryFile } from '../format/names';
import { linkTo } from '../format/library';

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

/** An event engine: its name (a processor page's `engine`), its parameters, and the cells piece they write. */
export interface EventEngine {
  readonly id: string;
  readonly label: string;
  readonly about: string;
  readonly parameters: readonly EventParameter[];
  /** The piece its values write: a processor written in cells, over a stand-in `&in` the score run through it replaces. */
  readonly piece: (values: Readonly<Record<string, YamlValue>>) => string;
}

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
  ],
  piece(v) {
    const mode = FIGURES[text(v.mode, 'up')] ?? 'up';
    const octaves = Math.round(num(v.octaves, 1, 1, 4));
    const gate = num(v.gate, 0.5, 0.05, 1);
    const velocity = Math.round(num(v.velocity, 0, 0, 127));
    const seed = mode === 'pick' ? ` seed=${Math.round(num(v.seed, 1, 1, 65535))}` : '';
    return [
      STAND_IN,
      `&arp over=&in gaps step=${cellsRate(text(v.rate, '1/16'))} legato=${n3(gate)}${seed} ${mode}(${octaves})`,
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

/** Every event engine, by id. */
export const EVENT_ENGINES: readonly EventEngine[] = [ARPEGGIATOR, STEP_SEQUENCER];
export const eventEngineOf = (id: string | undefined): EventEngine | undefined => EVENT_ENGINES.find((e) => e.id === id);

/** A processor page's parameters: its `parameters` map over its engine's defaults. */
export function parametersOf(engine: EventEngine, meta: Readonly<Record<string, YamlValue>>): Record<string, YamlValue> {
  const given = meta.parameters;
  const map = given && typeof given === 'object' && !Array.isArray(given) ? (given as Readonly<Record<string, YamlValue>>) : {};
  return Object.fromEntries(engine.parameters.map((p) => [p.name, map[p.name] ?? p.default]));
}

/** The cells piece a processor page of an engine plays: its parameters written into the engine's piece. */
export const engineCells = (engine: EventEngine, meta: Readonly<Record<string, YamlValue>>): string => engine.piece(parametersOf(engine, meta));

/**
 * A processor page of an engine written as a page of `engine: cells` (decision 066): its piece the engine's with the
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
  return { name, file: { path: `${name}.md`, data: writePiece({ frontmatter, text: engineCells(engine, from.meta), prose }) } };
}
