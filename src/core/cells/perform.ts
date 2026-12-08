/**
 * A performance's parts on instruments of cells, as one cells piece (decision 105): every voice of a performance that a
 * cells instrument plays is a track of one MIDI file, read by cells (`cellsFromMidi`), each track's voice line replaced
 * by the instrument's `from` line written by cells (`fromLine`), its head `loop=C4` (the part absolute: semitones from
 * C4, as the import writes them, so an instrument swapped never transposes it), its knobs passed as `free()` cells of the
 * piece's own (`&v1Cutoff free(.4, 0..1)`), so the piece, not the fragment, holds what moves. Drums are a kit's members
 * by their General MIDI names; a member the kit lacks is taken from cells' `gm_kit`. Nothing of the language is parsed
 * here: an instrument's panel is read off what cells compiles (its signature's optional parameters that hold one number
 * from 0 to 1), and the import's lines are replaced as cells writes them (`midiimport.ts` @ v0.35.1). Pure.
 */
import { cellsFromMidi, compileSource, fromLine, signatureOf, type CompileOptions } from '@yggi/cells';
import type { MidiNote, Meter } from '../midi/smf';
import { CELLS_KIT } from './through';

/** A knob of an instrument's panel: one of its optional parameters, a share from 0 to 1, and where it rests. */
export interface Knob {
  readonly name: string;
  readonly value: number;
}

/**
 * An instrument's panel (cells' decision 067: a module's signature is its panel): each optional parameter of its
 * signature whose line holds one number from 0 to 1, its default. A collection (a kit) has none.
 */
export function panelOf(text: string, options: CompileOptions = {}): readonly Knob[] {
  const sig = signatureOf(text);
  if (!sig?.optional.length) return [];
  const r = compileSource(text, undefined, options);
  const knobs: Knob[] = [];
  for (const name of sig.optional) {
    const cell = r.cells.get(name.replace(/^&/, ''));
    const unit = cell?.units.length === 1 ? cell.units[0] : undefined;
    const atom = unit && unit.repeat === 1 ? unit.atom : undefined;
    if (atom?.kind === 'note' && typeof atom.value === 'number' && !atom.alter && atom.value >= 0 && atom.value <= 1)
      knobs.push({ name: name.replace(/^&/, ''), value: atom.value });
  }
  return knobs;
}

/** Whether a fragment's text is a collection (no signature): a kit, its members taken by name. */
export const isCollection = (text: string): boolean => signatureOf(text) === null;

/** A kit's members: the voices its text defines by name (`bd`, `sd` …), as cells compiles them. */
export function membersOf(text: string, options: CompileOptions = {}): readonly string[] {
  const r = compileSource(text, undefined, options);
  return [...r.cells.values()].filter((c) => !!c.voice && /^[A-Za-z]\w*$/.test(c.name)).map((c) => c.name);
}

/** A voice of a performance on an instrument of cells: the part's notes as played (moved already), the instrument's id. */
export interface CellsVoice {
  readonly notes: readonly MidiNote[];
  /** The fragment cells resolves: an instrument's id, or a kit's for drums. */
  readonly instrument: string;
  readonly drums: boolean;
  /** Its panel's knobs, each a share from 0 to 1; a knob not set rests at its default (the fragment's own line). */
  readonly knobs?: Readonly<Record<string, number>>;
  /** The names a kit defines, so a drum it lacks is taken from `gm_kit`; every drum where left out. */
  readonly members?: readonly string[];
}

export interface CellsPerformance {
  readonly ppq: number;
  /** Microseconds a quarter note, the performance's tempo. */
  readonly micros: number;
  readonly meter?: Meter;
  /** Where it ends, in ticks. */
  readonly end: number;
  readonly title: string;
  readonly voices: readonly CellsVoice[];
}

/** The piece's own cell for a voice's knob: `&v1` and `cutoff` give `&v1Cutoff`. */
export const knobCell = (line: string, knob: string): string => `${line}${knob[0]!.toUpperCase()}${knob.slice(1)}`;
const share = (v: number) => String(Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000);

const VOICE = /^&(v\d+)Voice s=\w+ loop=C4\b.*$/;
const DRUM = /^&(\w+) note=\d+ .*$/;

/** A performance's voices on instruments of cells as one cells piece, or why not. */
export function performancePiece(p: CellsPerformance): { readonly text: string } | { readonly problem: string } {
  if (!p.voices.length) return { problem: 'no voice is on an instrument of cells' };
  // (a track a voice, named v1, v2 …, so the import's lines are the voices'; drums on channel 10, the rest round the other 15)
  let pitched = 0;
  const tracks = p.voices.map((v, i) => {
    const k = v.drums ? -1 : pitched++ % 15;
    const ch = k < 0 ? 10 : k < 9 ? k + 1 : k + 2;
    return {
      name: `v${i + 1}`,
      bends: [],
      programs: [],
      notes: v.notes.map((n) => ({ channel: ch, key: n.key, velocity: n.velocity, tick: n.tick, end: n.tick + Math.max(1, n.ticks) })),
    };
  });
  const meter = p.meter ?? { tick: 0, numerator: 4, denominator: 4 };
  let source: string;
  try {
    source = cellsFromMidi(
      { format: 1, ppq: p.ppq, tracks, tempos: [{ tick: 0, micros: p.micros }], meters: [{ tick: 0, num: meter.numerator, den: meter.denominator }] },
      p.title,
    ).source;
  } catch (e) {
    return { problem: e instanceof Error ? e.message : String(e) };
  }
  const kit = p.voices.find((v) => v.drums);
  const drums: string[] = [];
  const lines: string[] = [];
  let kitAt = -1;
  for (const line of source.split('\n')) {
    const v = VOICE.exec(line);
    const d = DRUM.exec(line);
    if (v) {
      const name = v[1]!;
      const voice = p.voices[Number(name.slice(1)) - 1];
      if (!voice) return { problem: `the import wrote a voice for ${name}, which no voice is` };
      const knobs = Object.entries(voice.knobs ?? {}).filter(([, x]) => Number.isFinite(x));
      lines.push(
        fromLine({
          names: [`&${name}Voice`],
          head: ['loop=C4'],
          id: voice.instrument,
          args: knobs.length ? knobs.map(([k]) => ({ name: k, value: `&${knobCell(name, k)}` })) : null,
        }),
      );
      for (const [k, x] of knobs) lines.push(`&${knobCell(name, k)} free(${share(x)}, 0..1)`);
    } else if (d) {
      if (kitAt < 0) kitAt = lines.push('') - 1;
      drums.push(d[1]!);
    } else lines.push(line);
  }
  if (kitAt >= 0) {
    const id = kit?.instrument ?? CELLS_KIT;
    const has = kit?.members ? new Set(kit.members.map((m) => m.replace(/^&/, ''))) : null;
    const own = drums.filter((x) => !has || has.has(x));
    const lent = drums.filter((x) => has && !has.has(x));
    lines[kitAt] = [
      own.length ? fromLine({ names: own.map((x) => `&${x}`), id }) : '',
      lent.length && id !== CELLS_KIT ? fromLine({ names: lent.map((x) => `&${x}`), id: CELLS_KIT }) : '',
    ]
      .filter(Boolean)
      .join('\n');
  }
  return { text: lines.join('\n') };
}
