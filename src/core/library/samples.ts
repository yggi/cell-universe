/** Recordings brought into the library: a WAV file kept as it is, beside a page that records its hash and audio format. */

import { writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { embed } from '../format/library';
import { slug, type LibraryFile, type Sha256 } from '../circuit/pack';
import { readWavInfo } from '../wav';

/** A sample's page and file, under `dir`, or why the file is no WAV this reads. */
export async function samplePages(
  file: { readonly name: string; readonly bytes: Uint8Array },
  options: { readonly dir: string; readonly sha256: Sha256; readonly added?: string; readonly tags?: readonly string[] },
): Promise<{ readonly files: readonly LibraryFile[]; readonly hash: string } | { readonly problem: string }> {
  const info = readWavInfo(file.bytes);
  if ('problem' in info) return { problem: `${file.name}: ${info.problem}` };
  const title = file.name.replace(/\.[^.]*$/, '');
  const base = slug(title, 'sample');
  const hash = `sha256:${await options.sha256(file.bytes)}`;
  const frontmatter: { [key: string]: YamlValue } = {
    kind: 'recording',
    format: 'wav',
    title,
    tags: [...(options.tags ?? [])],
    ...(options.added ? { added: options.added } : {}),
    attachment: `${base}.wav`,
    hash,
    rate: info.rate,
    channels: info.channels,
    bits: info.bits,
    frames: info.frames,
  };
  return {
    hash,
    files: [
      { path: `${options.dir}/${base}.wav`, data: file.bytes },
      { path: `${options.dir}/${base}.md`, data: writePage({ frontmatter, body: `${embed(title, `${base}.wav`)}\n\nImported from ${file.name}.\n` }) },
    ],
  };
}
