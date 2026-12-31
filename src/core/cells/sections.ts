/**
 * Where a score of cells begins its sections (decision 222), as cells reads them off its text: the selector that plays its
 * table of sections, each when it starts, in seconds, and its name from the selector's label; and a score's MIDI file as cells writes it, a track a voice (decision 223). Pure.
 */
import { codeShifts, compileSource, pieceMidi, writeMidi, type CompileOptions } from '@yggi/cells';
import { sections } from '@yggi/cells/inspect';

export function sectionsIn(text: string, options: CompileOptions = {}): readonly { readonly at: number; readonly label: string }[] {
  const r = compileSource(text, undefined, options);
  return r.ok ? (sections(r) ?? []) : [];
}

/** A text's first `seconds` as a MIDI file that long, rests at its end too, or what cells says of it. */
export function midiIn(text: string, title: string, seconds: number, options: CompileOptions = {}): Uint8Array | { readonly problem: string } {
  const r = compileSource(text, undefined, options);
  if (!r.ok) return { problem: r.diagnostics.map((d) => d.message).join('; ') || 'cells can’t read it' };
  const { smf } = pieceMidi(r, codeShifts(r), r.off, title, { seconds });
  // (cells ends a file with its last note: its meter said once more where it ends holds it open)
  let [tick, at, micros] = [0, 0, 500_000];
  for (const t of smf.tempos) {
    const starts = at + ((t.tick - tick) * micros) / smf.ppq / 1e6;
    if (starts >= seconds) break;
    [tick, at, micros] = [t.tick, starts, t.micros];
  }
  const end = Math.round(tick + ((seconds - at) * 1e6 * smf.ppq) / micros);
  return writeMidi({ ...smf, meters: [...smf.meters, { ...(smf.meters.at(-1) ?? { num: 4, den: 4 }), tick: end }] });
}
