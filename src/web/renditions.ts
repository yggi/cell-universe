// Renditions made from the library's recordings and cached in its hidden `.renditions/` folder, by their key's hash: derived
// files, never pages (docs/format.md), made again when the steps' version changes (RENDITION).
import { CELLS_TAG, attachmentPath, fits, readWavInfo, renditionKey, type ItemPage, type Target } from '../core';
import { sha256 } from './codec';
import { renderedThrough } from './effect';
import { readBytes, writeFiles, type Store } from './store';

export async function sourceOf(store: Store, page: ItemPage): Promise<Uint8Array> {
  if (!page.attachment || !page.hash) throw new Error(`${page.name} has no file`);
  return readBytes(store, attachmentPath(page.name, page.attachment));
}

/** A sample in a target's format: its own file when that fits, else a rendition, cached. */
export async function renditionOf(
  store: Store,
  page: ItemPage,
  target: Target,
): Promise<{ readonly wav: Uint8Array; readonly made: boolean; readonly clipped: number } | { readonly problem: string }> {
  const source = await sourceOf(store, page);
  const info = readWavInfo(source);
  if ('problem' in info) return info;
  if (fits(info, page.recipe, target)) return { wav: source, made: false, clipped: 0 };
  // an effect is cells' sound, so its rendition is made again with another tag of cells
  const key = renditionKey(page.hash!, page.recipe, target) + (page.recipe.effect ? `|cells ${CELLS_TAG}` : '');
  const file = `.renditions/${await sha256(new TextEncoder().encode(key))}.wav`;
  try {
    return { wav: await readBytes(store, file), made: true, clipped: 0 };
  } catch {
    const r = await renderedThrough(source, page.recipe, target);
    if ('problem' in r) return r;
    await writeFiles(store, [{ path: file, data: r.wav }]);
    return { wav: r.wav, made: true, clipped: r.clipped };
  }
}
