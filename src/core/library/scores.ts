/** Scores brought into the library: a MIDI file kept as it is, beside a page that records what it holds. */

import { writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { slug, type LibraryFile, type Sha256 } from '../circuit/pack';
import { midiFacts, readMidi } from '../midi/smf';

export async function scorePages(
  file: { readonly name: string; readonly bytes: Uint8Array },
  options: { readonly dir: string; readonly sha256: Sha256; readonly added?: string; readonly tags?: readonly string[] },
): Promise<{ readonly files: readonly LibraryFile[]; readonly hash: string } | { readonly problem: string }> {
  const midi = readMidi(file.bytes);
  if ('problem' in midi) return { problem: `${file.name}: ${midi.problem}` };
  const title = file.name.replace(/\.[^.]*$/, '');
  const base = slug(title, 'score');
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
