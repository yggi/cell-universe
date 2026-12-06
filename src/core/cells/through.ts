/**
 * A score heard through a cells instrument (decision 052): the MIDI file read by cells (`cellsFromMidi`), each melodic
 * line's voice a copy of the instrument from cells' library at C4, where cells' import writes its pitches (a head's
 * `loop=` before `from` is the copy's register, so a bass plays the line as written, not two octaves down), and the
 * drums a kit of cells' (`gm_kit`). The instrument is named by a page's `from` line, read by cells (`references`); the
 * lines are written by cells (`fromLine`). Nothing of the language is parsed here: the import's voice and drum lines are
 * replaced as cells writes them (`&<line>Voice s=tri loop=C4 …`, `&<drum> note=<n> …`, its `midiimport.ts` @ v0.34.0),
 * and a test holds that shape. Pure.
 */
import { cellsFromMidi, fromLine, readMidi as readCellsMidi, references } from '@yggi/cells';
import { readCells } from './cells';

/** The kit a score's drums are heard on when none is named: cells' General MIDI kit. */
export const CELLS_KIT = 'gm_kit';

/** The fragment of cells' library a cells page's text takes first (`&bassV from bass` → `bass`), or none. */
export function instrumentOf(markdown: string): string | undefined {
  const r = readCells(markdown);
  const text = 'problems' in r ? undefined : r.role === 'fragment' ? r.file.fragment.text : r.file.text;
  return text === undefined ? undefined : references(text)[0]?.id;
}

const VOICE = /^&(\w+Voice) s=\w+ loop=C4\b.*$/;
const DRUM = /^&(\w+) note=\d+ .*$/;

/** A MIDI file as a cells piece played by `instrument` (an id of cells' library), its drums by `kit`; or why not. */
export function scoreThrough(midi: Uint8Array, instrument: string, kit: string = CELLS_KIT, title = 'Audition'): { readonly text: string } | { readonly problem: string } {
  let source: string;
  try {
    source = cellsFromMidi(readCellsMidi(midi), title).source;
  } catch (e) {
    return { problem: e instanceof Error ? e.message : String(e) };
  }
  const drums: string[] = [];
  let voices = 0;
  const lines: string[] = [];
  let kitAt = -1;
  for (const line of source.split('\n')) {
    const v = VOICE.exec(line);
    const d = DRUM.exec(line);
    if (v) {
      voices++;
      lines.push(fromLine({ names: [`&${v[1]!}`], head: ['loop=C4'], id: instrument }));
    } else if (d) {
      if (kitAt < 0) kitAt = lines.push('') - 1;
      drums.push(`&${d[1]!}`);
    } else lines.push(line);
  }
  if (kitAt >= 0) lines[kitAt] = fromLine({ names: drums, id: kit });
  if (!voices && !drums.length) return { problem: 'no line to play' };
  return { text: lines.join('\n') };
}
