/**
 * An event processor written in cells (decision 059): a processor page of `engine: cells` whose ```cells block is a whole
 * piece that plays on its own over a stand-in score, `&in` (`&in step=1m [-3,0,4] [-7,-3,0] …`), and plays what its card
 * plays (`&arp over=&in gaps step=16n up(2)`, `&out map=sample [&arp * &lead * .3]`). Run over a score of the library,
 * the score is read by cells (`cellsFromMidi` with `harmony` and `levels`, cells v0.35.1): its harmony, every note
 * sounding a stack at each change in the order struck, is `&in`, and the loudest velocity of each stack `&inLevel`
 * (`map=amp`, the square law); its lines of notes, voices, drums and card left out. The piece's own `&in`,
 * `&inLevel` and `&bar` give way to the score's, and cells' MIDI out of the result is the score that comes out. The
 * import's shape is cells' (`&held`, `&heldLevel`, `&<line>Voice …`, `&<drum> note=<n> …`, `&out map=sample […]`, its
 * `midiimport.ts` @ v0.35.1, decision 119), as `through.ts` reads it; a test holds it. Pure.
 */
import { cellsFromMidi, codeShifts, compileSource, pieceMidi, readMidi as readCellsMidi, writeMidi as writeCellsMidi } from '@yggi/cells';
import { controlsOf, setFree, withHeld } from '@yggi/cells/edit';
import { resolverOf } from '@yggi/cells/library';
import { freeTextsOf, freeValuesOf } from '../perform/face';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { readMidi, type MidiFile } from '../midi/smf';

/** The name a processor's piece reads its score by. */
export const CELLS_INPUT = 'in';

// (its lines of notes too: a processor reads the harmony, which holds every one of them)
const LEFT_OUT = [/^&\w+Voice\b/, /^&\w+ note=\d+ /, /^&out map=sample\b/, /^&(?!bar\b|held\b|heldLevel\b)\w+ step=/, /^# every note, a line a track/];
/** The name the loudest velocity of each of the score's stacks is read by (`map=amp`). */
export const CELLS_INPUT_LEVEL = 'inLevel';
/**
 * A score's notes as one mix (cells#1220, `cellsFromMidi`'s `notes`, its `&heldNotes`), what a processor moving every
 * note reads (the Transpose): a piece over it names its stand-in's lines `&in…`, which give way to the score's.
 */
export const CELLS_INPUT_NOTES = 'inNotes';
const HELD_NOTES = /^&heldNotes\b/;
/** The lines of a processor over a score's notes that the score replaces: its stand-in's, each `&in…`, and its clock. */
const GIVES_WAY_NOTES = /^&(in\w*|bar)\b/;
/** A score's lines a processor over its notes leaves out: its drums (a kit's part goes past the processor) and its card. */
const LEFT_OUT_NOTES = [/^&\w+ note=\d+ /, /^&out map=sample\b/, /^&held(Level)?\b/];
/** The import's harmony and its levels (cells' decision 119), renamed for the piece. */
const HELD = /^&held\b/;
const HELD_LEVEL = /^&heldLevel\b/;
/** The lines of a processor's piece the score replaces: its stand-in `&in` and `&inLevel`, and its clock. */
const GIVES_WAY = new RegExp(`^&(${CELLS_INPUT}|${CELLS_INPUT_LEVEL}|bar)\\b`);

/**
 * What a processor's piece plays over: a score run through it (its stand-in `&in`, decision 059), or the keys held
 * (`&held`, the keys a player holds, decision 133 and cells' decision 128), or neither.
 */
export function processorInput(piece: string): 'score' | 'notes' | 'keys' | undefined {
  const lines = piece.split('\n');
  if (lines.some((l) => new RegExp(`^&${CELLS_INPUT_NOTES}\\b`).test(l))) return 'notes';
  if (lines.some((l) => new RegExp(`^&${CELLS_INPUT}\\b`).test(l))) return 'score';
  if (lines.some((l) => /&held\b/.test(l))) return 'keys';
  return undefined;
}

/** The lines of a processor over the keys held that the score replaces: its stand-in `&held` and `&heldLevel`, and its clock (#272). */
const GIVES_WAY_HELD = /^&(held|heldLevel|bar)\b/;

/**
 * A score (a MIDI file's bytes) run through a processor's piece, as one cells piece, or why not. A piece over the keys
 * held (`&held`, decision 133) runs over a score too (#272): the score's harmony is its `&held`, as cells' import names it.
 */
export function processorPiece(midi: Uint8Array, piece: string, title = 'Processor'): { readonly text: string; readonly from: number } | { readonly problem: string } {
  const own = piece.replace(/\s+$/, '').split('\n');
  const over = processorInput(piece);
  if (!over) return { problem: `the piece reads neither &${CELLS_INPUT} (a stand-in score) nor &held (the keys held), which the score run through it replaces` };
  if (!own.some((l) => /^&out\b/.test(l))) return { problem: 'the piece has no &out: what it plays is what comes out' };
  let source: string;
  try {
    source = cellsFromMidi(readCellsMidi(midi), title, over === 'notes' ? { notes: true } : { harmony: true, levels: true }).source;
  } catch (e) {
    return { problem: e instanceof Error ? e.message : String(e) };
  }
  if (over === 'notes') return notesPiece(source, own);
  const lines: string[] = [];
  let input = false;
  for (const line of source.split('\n')) {
    if (LEFT_OUT.some((r) => r.test(line))) continue;
    const keys = over === 'keys';
    if (HELD_LEVEL.test(line)) lines.push(keys ? line : `&${CELLS_INPUT_LEVEL}${line.slice('&heldLevel'.length)}`);
    else if (HELD.test(line)) {
      input = true;
      lines.push(keys ? line : `&${CELLS_INPUT}${line.slice('&held'.length)}`);
    } else lines.push(line);
  }
  if (!input) return { problem: 'the score holds no notes' };
  // the piece's lines keep their numbers, those giving way kept as comments
  const from = lines.length;
  const gives = over === 'keys' ? GIVES_WAY_HELD : GIVES_WAY;
  for (const line of own) lines.push(gives.test(line) ? `# ${line}` : line);
  return { text: lines.join('\n') + '\n', from };
}

/** A score as its notes' mix (`&inNotes`, its drums and card left out) under a processor's piece, whose stand-in gives way. */
function notesPiece(source: string, own: readonly string[]): { readonly text: string; readonly from: number } | { readonly problem: string } {
  const lines: string[] = [];
  let input = false;
  // (a kit's members, and the lines striking them: the drums go past the processor)
  const drums = source.split('\n').flatMap((l) => /^&(\w+) note=\d+ /.exec(l)?.[1] ?? []);
  const strikes = drums.length ? new RegExp(`&(${drums.join('|')})\\b`) : null;
  for (const line of source.split('\n')) {
    if (LEFT_OUT_NOTES.some((r) => r.test(line)) || (strikes?.test(line) && !HELD_NOTES.test(line))) continue;
    if (HELD_NOTES.test(line)) {
      input = true;
      lines.push(`&${CELLS_INPUT_NOTES}${line.slice('&heldNotes'.length)}`);
    } else lines.push(line);
  }
  if (!input) return { problem: 'the score holds no pitched notes' };
  const from = lines.length;
  for (const line of own) lines.push(GIVES_WAY_NOTES.test(line) ? `# ${line}` : line);
  return { text: lines.join('\n') + '\n', from };
}

const resolve = resolverOf(EMPTY_LAYER);

/** A score run through a processor's piece: the notes it plays, on the score's clock (its tempo and meter), or why not. */
export function runCellsProcessor(midi: Uint8Array, piece: string, input: MidiFile, title = 'Processor'): MidiFile | { readonly problem: string } {
  const made = processorPiece(midi, piece, title);
  if ('problem' in made) return made;
  const r = compileSource(made.text, undefined, { resolve });
  const errors = r.diagnostics.filter((d) => d.severity === 'error');
  if (errors.length) return { problem: errors.map((d) => (d.span.line > made.from ? `line ${d.span.line - made.from}: ${d.message}` : d.message)).join('; ') };
  const tempo = input.tempos[0]?.micros ?? 500_000;
  const seconds = (input.end / input.ppq) * (tempo / 1e6);
  const out = readMidi(writeCellsMidi(pieceMidi(r, codeShifts(r), r.off, title, { seconds }).smf));
  if ('problem' in out) return out;
  // (on the score's grid, its tempo and meter: cells' ticks rescaled to the score's)
  const k = input.ppq / out.ppq;
  return {
    ...input,
    notes: out.notes.map((n) => ({ ...n, tick: Math.round(n.tick * k), ticks: Math.max(1, Math.round(n.ticks * k)) })).filter((n) => n.tick < input.end),
  };
}

/** Whether a processor's piece is latched as it stands: a choice of its offering `latch`, set to it (cells' Arpeggiator's `gaps`). */
export function latchedText(text: string): boolean {
  return controlsOf(compileSource(text), text).some((c) => c.choices?.includes('latch') && c.choices[Math.round(c.value - c.lo)] === 'latch');
}

/**
 * A processor's piece with its values where it is used written into its free()s (decision 186's values, decision 188):
 * each by its name as a feature's face keys it, the last in the text written first so the others' places hold; a braid's
 * (a sequencer's steps, decision 203) as it is written.
 */
export function withFeatureValues(text: string, values: Readonly<Record<string, unknown>> | undefined): string {
  if (!values || !Object.keys(values).length) return text;
  const compiled = compileSource(text);
  const texts = freeTextsOf(controlsOf(compiled, text), values);
  if (texts.length) text = withHeld(text, compiled, new Map(texts.map((t) => [t.index, t.value])));
  const controls = controlsOf(compileSource(text), text);
  const set = freeValuesOf(controls, values);
  const at = new Map(controls.map((c) => [c.index, c]));
  return set
    .map((m) => ({ m, c: at.get(m.index)! }))
    .sort((a, b) => b.c.spec.span.line - a.c.spec.span.line || b.c.spec.span.col - a.c.spec.span.col)
    .reduce((t, { m, c }) => setFree(t, c.spec, m.value), text);
}
