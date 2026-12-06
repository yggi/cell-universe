/** Scores brought into the library: a MIDI file kept as it is, beside a page that records what it holds. */

import { writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { slug, type LibraryFile, type Sha256 } from '../circuit/pack';
import { midiFacts, readMidi } from '../midi/smf';
import { freeName } from './pages';

export async function scorePages(
  file: { readonly name: string; readonly bytes: Uint8Array },
  options: {
    readonly dir: string;
    readonly sha256: Sha256;
    /** Whether a page name is taken: a name in use gets `-2`, `-3`… */
    readonly taken: (name: string) => boolean;
    readonly added?: string;
    readonly tags?: readonly string[];
  },
): Promise<{ readonly files: readonly LibraryFile[]; readonly hash: string } | { readonly problem: string }> {
  const midi = readMidi(file.bytes);
  if ('problem' in midi) return { problem: `${file.name}: ${midi.problem}` };
  const title = file.name.replace(/\.[^.]*$/, '');
  const base = freeName(`${options.dir}/${slug(title, 'score')}`, options.taken)
    .split('/')
    .pop()!;
  const hash = `sha256:${await options.sha256(file.bytes)}`;
  const named = midi.tracks.map((t) => t.name).filter((n): n is string => !!n);
  const frontmatter: { [key: string]: YamlValue } = {
    kind: 'score',
    title,
    tags: [...(options.tags ?? [])],
    ...(options.added ? { added: options.added } : {}),
    format: 'midi',
    attachment: `${base}.mid`,
    hash,
    ...midiFacts(midi),
  };
  const body = `Imported from ${file.name}.${named.length ? `\n\nTracks: ${named.join(', ')}.` : ''}\n`;
  return {
    hash,
    files: [
      { path: `${options.dir}/${base}.mid`, data: file.bytes },
      { path: `${options.dir}/${base}.md`, data: writePage({ frontmatter, body }) },
    ],
  };
}

/**
 * A score made here (a processor's result, decision 049): its MIDI file and page under `dir`, at a name free of those
 * taken, its `source` the page it came from.
 */
export async function madeScorePages(o: {
  readonly dir: string;
  readonly title: string;
  readonly bytes: Uint8Array;
  readonly sha256: Sha256;
  readonly source: string;
  readonly about: string;
  readonly taken: (name: string) => boolean;
  readonly added?: string;
  readonly tags?: readonly string[];
}): Promise<{ readonly name: string; readonly files: readonly LibraryFile[] } | { readonly problem: string }> {
  const midi = readMidi(o.bytes);
  if ('problem' in midi) return midi;
  const name = freeName(`${o.dir}/${slug(o.title, 'score')}`, o.taken);
  const base = name.split('/').pop()!;
  const frontmatter: { [key: string]: YamlValue } = {
    kind: 'score',
    title: o.title,
    tags: [...(o.tags ?? [])],
    ...(o.added ? { added: o.added } : {}),
    source: o.source,
    format: 'midi',
    attachment: `${base}.mid`,
    hash: `sha256:${await o.sha256(o.bytes)}`,
    ...midiFacts(midi),
  };
  return {
    name,
    files: [
      { path: `${name}.mid`, data: o.bytes },
      { path: `${name}.md`, data: writePage({ frontmatter, body: `\n${o.about}\n` }) },
    ],
  };
}
