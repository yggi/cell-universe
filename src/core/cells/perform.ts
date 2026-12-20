/**
 * A performance's parts on instruments of cells, as one cells piece (decision 105): every voice of a performance that a
 * cells instrument plays is a track of one MIDI file, read by cells (`cellsFromMidi`), each track's voice line replaced
 * by the instrument's `from` line written by cells (`fromLine`), its head `loop=C4` (the part absolute: semitones from
 * C4, as the import writes them, so an instrument swapped never transposes it), its knobs the line's arguments
 * (`from seed_saw_bass(cutoff=0.9)`, cells' decision 123), so the text is what the performance holds and a live player
 * turns them by their addresses (`v1Voice.cutoff`) with no `free()` written. Drums are a kit's members by their General
 * MIDI names; a member the kit lacks is taken from cells' `gm_kit`. Nothing of the language is parsed here: an
 * instrument's panel and range are cells' (`instrumentOf`), and the import's lines are replaced as cells writes them
 * (`midiimport.ts` @ v0.35.2). Pure.
 */
import { cellsFromMidi, compileSource, fromLine, signatureOf, type CompileOptions } from '@yggi/cells';
import { controlsOf, instrumentOf, type Knob } from '@yggi/cells/edit';
import type { MidiNote, Meter } from '../midi/smf';
import type { Sweep } from '../perform/performance';
import { CELLS_KIT } from './through';

export type { Knob };

/**
 * An instrument's panel (cells' decision 123): each optional parameter of its signature with a number default, its
 * value, and whether a live player turns it (where not, why: a load moves it). A collection (a kit) has none.
 */
export function panelOf(text: string, options: CompileOptions = {}): readonly Knob[] {
  return signatureOf(text) ? instrumentOf(text, options).panel : [];
}

/** Where an instrument sounds good (its head's `range=`), as MIDI notes; null where it says nothing. */
export function rangeOf(text: string, options: CompileOptions = {}): { readonly lo: number; readonly hi: number } | null {
  return signatureOf(text) ? instrumentOf(text, options).range : null;
}

/**
 * An instrument's heads, bare (`riser`, `siren`): the voices its signature names, several for an instrument of several
 * (cells' decision 131's `synthfx`) or a kit with knobs (`drumkit`); none for a collection.
 */
export const headsOf = (text: string): readonly string[] => (signatureOf(text)?.names ?? []).map((n) => n.replace(/^&/, ''));

/**
 * The members a voice of drums is taken by: a collection's voices by name, or an instrument's heads where it has several
 * (a kit with knobs); null for an instrument of one head, which a drum score plays as one voice.
 */
export function drumMembersOf(text: string, options: CompileOptions = {}): readonly string[] | null {
  if (isCollection(text)) return membersOf(text, options);
  const heads = headsOf(text);
  return heads.length > 1 ? heads : null;
}

/** The head a pitched voice takes of an instrument of several: the one named as the part's voice is, else its first; none for one of one. */
export function headFor(heads: readonly string[], voice?: string): string | undefined {
  if (heads.length < 2) return undefined;
  return voice && heads.includes(voice) ? voice : heads[0];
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
  /** Its knobs moved over time (decision 124): each an argument of its line, the sweep written on it (`sweptPiece`). */
  readonly sweeps?: Readonly<Record<string, Sweep>>;
  /** The names a kit defines, so a drum it lacks is taken from `gm_kit`; every drum where left out. */
  readonly members?: readonly string[];
  /** Of an instrument of several heads, the one a pitched voice takes, renamed its line's (`&v5Voice=riser`, cells' decision 075). */
  readonly head?: string;
  /** Its strip's level, 0 to 1 (decision 184): its lines' gain in the mix times it; 1 where left out. */
  readonly level?: number;
  /** Its strip's pan, -1 left to 1 right (decision 184): on its lines, after its instrument's own; the middle where left out. */
  readonly pan?: number;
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
  /** Round and round with no end, its lap its bars (the import's `laps=` left out): a piece a live player loops. */
  readonly endless?: boolean;
}

/** The line of the piece a performance's cells voice is, by its place among them: the first `v1`. */
export const voiceLine = (index: number): string => `v${index + 1}`;
/** The cell that holds a voice's knob in the piece, as cells names it (`knobsOf`'s `cell`): `v1` and `cutoff` give `v1Voice_cutoff`. */
export const knobCellOf = (line: string, knob: string): string => `${line}Voice_${knob}`;
/** A voice's knob's address in the piece (cells' #1077, decision 123): `v1` and `cutoff` give `v1Voice.cutoff`. */
export const knobAddress = (line: string, knob: string): string => `${line}Voice.${knob}`;
/** A knob's share as its argument, at three places; 0 as 0, which a live player turns as any other (yggi/cells#1096). */
const share = (v: number) => String(Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000);

const VOICE = /^&(v\d+)Voice s=\w+ loop=C4\b.*$/;
const DRUM = /^&(\w+) note=\d+ .*$/;
const LAPS = / laps=(\d+)/;

/** A performance's voices on instruments of cells as one cells piece, or why not. */
export function performancePiece(p: CellsPerformance): { readonly text: string; readonly lap: number } | { readonly problem: string } {
  if (!p.voices.length) return { problem: 'no voice is on an instrument of cells' };
  // (a track a voice, named v1, v2 …, so the import's lines are the voices'; drums on channel 10, the rest round the other 15)
  let pitched = 0;
  const tracks = p.voices.map((v, i) => {
    const k = v.drums ? -1 : pitched++ % 15;
    const ch = k < 0 ? 10 : k < 9 ? k + 1 : k + 2;
    return {
      name: voiceLine(i),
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
  // (its lap, the import's bars: `laps=` on its bar line, the meter's bars over the notes)
  const laps = Number(LAPS.exec(source)?.[1] ?? 0);
  const lap = (laps * meter.numerator * (4 / meter.denominator) * p.micros) / 1e6;
  for (const raw of source.split('\n')) {
    const line = p.endless && LAPS.test(raw) ? raw.replace(LAPS, '') : raw;
    const v = VOICE.exec(line);
    const d = DRUM.exec(line);
    if (v) {
      const name = v[1]!;
      const voice = p.voices[Number(name.slice(1)) - 1];
      if (!voice) return { problem: `the import wrote a voice for ${name}, which no voice is` };
      // (a knob swept is an argument, so cells has a knob to give the line: at its share, else the sweep's first value)
      const swept = Object.entries(voice.sweeps ?? {}).filter(([k, w]) => !(k in (voice.knobs ?? {})) && w.values.length);
      const knobs = [...Object.entries(voice.knobs ?? {}), ...swept.map(([k, w]): [string, number] => [k, w.values[0]!])].filter(([, x]) => Number.isFinite(x));
      lines.push(
        fromLine({
          names: [voice.head ? `&${name}Voice=${voice.head}` : `&${name}Voice`],
          head: ['loop=C4'],
          id: voice.instrument,
          args: knobs.length ? knobs.map(([k, x]) => ({ name: k, value: share(x) })) : null,
        }),
      );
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
  return { text: mixedLines(lines, p.voices).join('\n'), lap };
}

const MIX_LINE = /^&out map=sample \[(.*)\]$/;
const ENTRY = /^&(\w+)( \* &(v\d+)Voice)? \* ([\d.]+)$/;
const round = (v: number) => String(Math.round(v * 1000) / 1000);

/**
 * The piece's lines with each voice's strip on them (decision 184): its lines' gains in the sound card's mix times its
 * level, and `pan=` on each line it plays (cells' line pan, after the voice's own: 0 left, .5 the middle, 1 right). A
 * pitched line is the voice its `&vNVoice` factor names; a drum line the voice of its name, else the one voice of drums.
 */
function mixedLines(lines: readonly string[], voices: readonly CellsVoice[]): string[] {
  if (!voices.some((v) => (v.level ?? 1) !== 1 || v.pan)) return [...lines];
  const drums = voices.flatMap((v, i) => (v.drums ? [i] : []));
  const at = lines.findIndex((l) => MIX_LINE.test(l));
  if (at < 0) return [...lines];
  const panned = new Map<string, number>();
  const entries = MIX_LINE.exec(lines[at]!)![1]!
    .split(', ')
    .map((e) => {
      const m = ENTRY.exec(e);
      if (!m) return e;
      const [, line, , voice, gain] = m;
      const named = voice
        ? Number(voice.slice(1)) - 1
        : /^v\d+$/.test(line!) && voices[Number(line!.slice(1)) - 1]?.drums
          ? Number(line!.slice(1)) - 1
          : drums.length === 1
            ? drums[0]!
            : -1;
      const v = voices[named];
      if (!v) return e;
      if (v.pan) panned.set(line!, v.pan);
      const level = v.level ?? 1;
      return level === 1 ? e : e.replace(/ \* [\d.]+$/, ` * ${round(Number(gain) * Math.max(0, Math.min(1, level)))}`);
    });
  return lines.map((l, i) => {
    if (i === at) return `&out map=sample [${entries.join(', ')}]`;
    const name = /^&(\w+) step=/.exec(l)?.[1];
    const pan = name !== undefined ? panned.get(name) : undefined;
    return pan === undefined ? l : l.replace(/^&\w+ /, (h) => `${h}pan=${round((Math.max(-1, Math.min(1, pan)) + 1) / 2)} `);
  });
}

/**
 * A piece's tempo as a control a live player sets (cells' decision 127): the bar's played `free()` the import writes
 * (`step=free(120bpm, 72..180)`), else a played `free()` in bpm a score of cells writes (decision 154), its place among
 * the piece's free()s and its range in bpm; null where it has none.
 */
export function tempoOf(text: string, options: CompileOptions = {}): { readonly free: number; readonly lo: number; readonly hi: number } | null {
  // (the import's bar line, else a score's own tempo in bpm played on its bar: `&tempo step=free(112bpm, 90..140)`)
  const all = controlsOf(compileSource(text, undefined, options), text).filter((x) => x.played);
  const c = all.find((x) => x.address === 'bar/step') ?? all.find((x) => x.unit === 'bpm');
  return c ? { free: c.index, lo: c.lo, hi: c.hi } : null;
}

/**
 * A score's transport as its text offers it (decision 187: the transport is the score's face): its tempo's range in bpm
 * and its swing's, each a played `free()` on its bar; null where it offers none.
 */
export function transportOf(
  text: string,
  options: CompileOptions = {},
): { readonly tempo: { readonly lo: number; readonly hi: number } | null; readonly swing: { readonly lo: number; readonly hi: number } | null } {
  const all = controlsOf(compileSource(text, undefined, options), text).filter((x) => x.played);
  const t = all.find((x) => x.address === 'bar/step') ?? all.find((x) => x.unit === 'bpm');
  const s = all.find((x) => x.address === 'bar/param:swing');
  return { tempo: t ? { lo: t.lo, hi: t.hi } : null, swing: s ? { lo: s.lo, hi: s.hi } : null };
}
