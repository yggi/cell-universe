/** Recordings brought into the library: a WAV file kept as it is, beside a page that records its hash and audio format. */

import { writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { embed } from '../format/library';
import { freeName, slug, type LibraryFile, type Sha256, pageHash } from '../format/names';
import { readWavInfo } from '../wav';
import type { Recipe } from '../format/library';
import { recipeValue } from './editing';

/** A sample's page and file, under `dir`, or why the file is no WAV this reads. */
export async function samplePages(
  file: { readonly name: string; readonly bytes: Uint8Array },
  options: {
    readonly dir: string;
    readonly sha256: Sha256;
    readonly added?: string;
    readonly tags?: readonly string[];
    /** The page's title; the file's name without its extension by default. */
    readonly title?: string;
    /** Edits kept beside the file, which stays as it is: a take's gain (decision 024). */
    readonly recipe?: Recipe;
    /** Where it came from, as text or a `[[page]]` link: an input, a device. */
    readonly source?: string;
    /** The body's line under the embed: `Imported from <name>.` by default. */
    readonly note?: string;
    /** The MIDI note it sounds when sampled from an instrument (decision 128), kept as its `note`. */
    readonly pitch?: number;
    /** Whether a page name is taken: a name in use gets `-2`, `-3`… (two takes in one second, #31; a second `kick.wav`). */
    readonly taken: (name: string) => boolean;
  },
): Promise<{ readonly files: readonly LibraryFile[]; readonly hash: string } | { readonly problem: string }> {
  const info = readWavInfo(file.bytes);
  if ('problem' in info) return { problem: `${file.name}: ${info.problem}` };
  const title = options.title ?? file.name.replace(/\.[^.]*$/, '');
  const base = freeName(`${options.dir}/${slug(title, 'sample')}`, options.taken)
    .split('/')
    .pop()!;
  const hash = await pageHash(options.sha256, file.bytes);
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
  const recipe = options.recipe ? recipeValue(options.recipe, info.frames) : undefined;
  if (recipe) frontmatter.recipe = recipe;
  if (options.source) frontmatter.source = options.source;
  if (options.pitch !== undefined) frontmatter.note = options.pitch;
  return {
    hash,
    files: [
      { path: `${options.dir}/${base}.wav`, data: file.bytes },
      { path: `${options.dir}/${base}.md`, data: writePage({ frontmatter, body: `${embed(title, `${base}.wav`)}\n\n${options.note ?? `Imported from ${file.name}.`}\n` }) },
    ],
  };
}
