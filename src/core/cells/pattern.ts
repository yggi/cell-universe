/**
 * A pattern kept in the library (decision 205): a sequence's steps, rate, swing and transposition as a page of its own, a
 * processor of cells like any other, cells' Sequencer with them written in. So the library's format stays as it is, and a
 * pattern can be put on a stage by itself as well as taken into another sequence. Pure.
 */
import { writePiece } from '@yggi/cells';
import { freeName, slug, type LibraryFile } from '../format/names';
import type { YamlValue } from '../format/yaml';
import { SEED_CELLS_PROCESSORS } from '../seed';
import { sequenceOf, withSequence, type Sequence } from './sequence';

/** What tells a pattern's page from the sequencers beside it. */
export const PATTERN_TAG = 'pattern';

/** cells' Sequencer with nothing on its steps, as the seed has it. */
const EMPTY = SEED_CELLS_PROCESSORS.find((p) => p.slug === 'sequencer')!.text;

/** The page of a sequence kept under a title, under a free name; `source` the page its steps came from. */
export function patternPage(
  title: string,
  sequence: Sequence,
  o: { readonly taken: (name: string) => boolean; readonly added?: string; readonly source?: string | undefined },
): { readonly name: string; readonly file: LibraryFile } {
  const empty = sequenceOf(EMPTY);
  if ('problem' in empty) throw new Error(empty.problem);
  // (its controls by what they are: a device's piece has lost their names)
  const given = new Map(sequence.params.map((p) => [p.label, Number(p.value)]));
  const text = withSequence(EMPTY, {
    steps: sequence.steps,
    params: Object.fromEntries(empty.params.flatMap((p) => (given.has(p.label) ? [[p.name, given.get(p.label)!]] : []))),
  });
  const name = freeName(`processors/${slug(title, PATTERN_TAG)}`, o.taken);
  const frontmatter: { [key: string]: YamlValue } = {
    kind: 'processor',
    title,
    tags: ['step-sequencer', 'cells', PATTERN_TAG],
    ...(o.added ? { added: o.added } : {}),
    ...(o.source ? { source: `[[${o.source}]]` } : {}),
    engine: 'cells',
    stream: 'events',
  };
  const n = sequence.steps.length;
  const prose = `A pattern of ${n} ${n === 1 ? 'step' : 'steps'}, for any sequencer to take, or to run by itself.\n`;
  return { name, file: { path: `${name}.md`, data: writePiece({ frontmatter, text, prose }) } };
}
