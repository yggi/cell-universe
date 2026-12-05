// Renditions made from the library's samples and cached in its hidden `.renditions/` folder, by their key's hash: derived
// files, never pages (docs/format.md), made again when the steps' version changes (RENDITION).
import { attachmentPath, fits, readWavInfo, render, renditionKey, type SamplePage, type Target } from '../core';
import { sha256 } from './codec';
import { readBytes, writeFiles, type Store } from './store';

export async function sourceOf(store: Store, page: SamplePage): Promise<Uint8Array> {
  return readBytes(store, attachmentPath(page.name, page.attachment));
}

/** A sample in a target's format: its own file when that fits, else a rendition, cached. */
export async function renditionOf(
  store: Store,
  page: SamplePage,
  target: Target,
): Promise<{ readonly wav: Uint8Array; readonly made: boolean; readonly clipped: number } | { readonly problem: string }> {
  const source = await sourceOf(store, page);
  const info = readWavInfo(source);
  if ('problem' in info) return info;
  if (fits(info, page.recipe, target)) return { wav: source, made: false, clipped: 0 };
  const file = `.renditions/${await sha256(new TextEncoder().encode(renditionKey(page.hash, page.recipe, target)))}.wav`;
  try {
    return { wav: await readBytes(store, file), made: true, clipped: 0 };
  } catch {
    const r = render(source, page.recipe, target);
    if ('problem' in r) return r;
    await writeFiles(store, [{ path: file, data: r.wav }]);
    return { wav: r.wav, made: true, clipped: r.clipped };
  }
}
