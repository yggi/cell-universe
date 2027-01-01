/**
 * Where a score of cells begins its sections (decision 222), as cells reads them off its text: the selector that plays its
 * table of sections, each when it starts, in seconds, and its name from the selector's label; and a score's MIDI file as cells writes it, a track a voice (decision 223), whole or
 * its first seconds. Pure.
 */
import { codeShifts, compileSource, pieceMidi, plan, spanOf, writeMidi, type CompileOptions } from '@yggi/cells';
import { sections } from '@yggi/cells/inspect';

export function sectionsIn(text: string, options: CompileOptions = {}): readonly { readonly at: number; readonly label: string }[] {
  const r = compileSource(text, undefined, options);
  return r.ok ? (sections(r) ?? []) : [];
}

/**
 * A text's first `seconds` as a MIDI file that long, rests at its end too, or what cells says of it; with none given, as
 * much as cells' MIDI out takes of it: whole where it ends, once round where it loops, a minute where it does neither.
 */
export function midiIn(text: string, title: string, given: number | undefined, options: CompileOptions = {}): Uint8Array | { readonly problem: string } {
  const r = compileSource(text, undefined, options);
  if (!r.ok) return { problem: r.diagnostics.map((d) => d.message).join('; ') || 'cells can’t read it' };
  const shifts = codeShifts(r);
  const seconds = given ?? spanOf(r, plan(r, shifts, r.off)).to;
  const { smf } = pieceMidi(r, shifts, r.off, title, { seconds });
  // (cells ends a file with its last note: its meter, or its tempo where it has none, said once more where it ends holds it open)
  let [tick, at, micros] = [0, 0, 500_000];
  for (const t of smf.tempos) {
    const starts = at + ((t.tick - tick) * micros) / smf.ppq / 1e6;
    if (starts >= seconds) break;
    [tick, at, micros] = [t.tick, starts, t.micros];
  }
  const end = Math.round(tick + ((seconds - at) * 1e6 * smf.ppq) / micros);
  const meter = smf.meters.at(-1);
  return writeMidi(meter ? { ...smf, meters: [...smf.meters, { ...meter, tick: end }] } : { ...smf, tempos: [...smf.tempos, { tick: end, micros }] });
}
