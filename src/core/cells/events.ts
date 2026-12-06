/**
 * An event processor written in cells (decision 058): a processor page of `engine: cells` whose ```cells block is a whole
 * piece that plays on its own over a stand-in score, `&in` (`&in step=1m [-3,0,4] [-7,-3,0] …`), and plays what its card
 * plays (`&arp over=&in step=16n 0 1 2 3 4 5`, `&out map=sample [&arp * &lead * .3]`). Run over a score of the library,
 * the score is read by cells (`cellsFromMidi`), its first line of notes renamed `&in`, its voices, drums and card left
 * out; the piece's own `&in` and `&bar` give way to the score's, and cells' MIDI out of the result is the score that comes
 * out. Since cells v0.35.0 a harmony imported this way is read in force over its rests (yggi/cells#1052). The import's
 * shape is cells' (`&<line> step=…`, `&<line>Voice …`, `&<drum> note=<n> …`, `&out map=sample […]`, its `midiimport.ts` @
 * v0.35.0), as `through.ts` reads it; a test holds it. Pure.
 */
import { cellsFromMidi, codeShifts, compileSource, pieceMidi, readMidi as readCellsMidi, writeMidi as writeCellsMidi } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { readMidi, type MidiFile } from '../midi/smf';

/** The name a processor's piece reads its score by. */
export const CELLS_INPUT = 'in';

const NOTES = /^&(\w+) step=/;
const LEFT_OUT = [/^&\w+Voice\b/, /^&\w+ note=\d+ /, /^&out map=sample\b/];
/** The lines of a processor's piece the score replaces: its stand-in `&in` and its clock. */
const GIVES_WAY = new RegExp(`^&(${CELLS_INPUT}|bar)\\b`);

/** A score (a MIDI file's bytes) run through a processor's piece, as one cells piece, or why not. */
export function processorPiece(midi: Uint8Array, piece: string, title = 'Processor'): { readonly text: string; readonly from: number } | { readonly problem: string } {
  const own = piece.replace(/\s+$/, '').split('\n');
  if (!own.some((l) => new RegExp(`^&${CELLS_INPUT}\\b`).test(l)))
    return { problem: `the piece reads no &${CELLS_INPUT}: its stand-in score, which the score run through it replaces` };
  if (!own.some((l) => /^&out\b/.test(l))) return { problem: 'the piece has no &out: what it plays is what comes out' };
  let source: string;
  try {
    source = cellsFromMidi(readCellsMidi(midi), title).source;
  } catch (e) {
    return { problem: e instanceof Error ? e.message : String(e) };
  }
  const lines: string[] = [];
  let input: string | undefined;
  for (const line of source.split('\n')) {
    if (LEFT_OUT.some((r) => r.test(line))) continue;
    const m = NOTES.exec(line);
    if (m && !input && m[1] !== 'bar') {
      input = m[1];
      lines.push(`&${CELLS_INPUT}${line.slice(m[1]!.length + 1)}`);
    } else lines.push(line);
  }
  if (!input) return { problem: 'the score has no line of notes' };
  // the piece's lines keep their numbers, those giving way kept as comments
  const from = lines.length;
  for (const line of own) lines.push(GIVES_WAY.test(line) ? `# ${line}` : line);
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
