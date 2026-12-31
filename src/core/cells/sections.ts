/**
 * Where a score of cells begins its sections (decision 222), as cells reads them off its text: the selector that plays its
 * table of sections, each when it starts, in seconds, and its name from the selector's label. Pure.
 */
import { compileSource, type CompileOptions } from '@yggi/cells';
import { sections } from '@yggi/cells/inspect';

export function sectionsIn(text: string, options: CompileOptions = {}): readonly { readonly at: number; readonly label: string }[] {
  const r = compileSource(text, undefined, options);
  return r.ok ? (sections(r) ?? []) : [];
}
