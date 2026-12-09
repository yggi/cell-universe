/** Scores brought into the library: a MIDI file kept as it is, beside a page that records what it holds. */

import { readPage, writePage } from '../format/page';
import { attachmentPath } from '../format/library';
import type { YamlValue } from '../format/yaml';
import { freeName, slug, type LibraryFile, type Sha256, pageHash } from '../format/names';
import { midiFacts, readMidi } from '../midi/smf';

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
  const hash = await pageHash(options.sha256, file.bytes);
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
    hash: await pageHash(o.sha256, o.bytes),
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

/**
 * A score's MIDI file written anew in place (a drum pattern's steps, decision 118): the file at its attachment, and its
 * page's `hash` and facts as the new file reads; every other key and its prose kept.
 */
export async function rewrittenScore(
  page: { readonly name: string; readonly attachment: string },
  original: string,
  bytes: Uint8Array,
  sha256: Sha256,
): Promise<readonly LibraryFile[] | { readonly problem: string }> {
  const midi = readMidi(bytes);
  if ('problem' in midi) return midi;
  const read = readPage(original);
  if ('problems' in read) return { problem: `${page.name}: ${read.problems[0]!.message}` };
  const frontmatter: { [key: string]: YamlValue } = { ...read.frontmatter, hash: await pageHash(sha256, bytes), ...midiFacts(midi) };
  return [
    { path: attachmentPath(page.name, page.attachment), data: bytes },
    { path: `${page.name}.md`, data: writePage({ frontmatter, body: read.body }) },
  ];
}
