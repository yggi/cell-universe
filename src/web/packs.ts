// A composition of the library back into a pack: its slots' pages, their files read from the store, recordings as renditions.
import { attachmentPath, fitsSlot, isItem, readPatchSysex, CIRCUIT_TRACKS, SLOT_HOLDS, type Composition, type Library, type PackSpec, type SlotKind } from '../core';
import { renditionOf } from './renditions';
import { readBytes, type Store } from './store';

export async function specOf(store: Store, library: Library, c: Composition, progress?: (what: string) => void): Promise<PackSpec | { readonly problems: readonly string[] }> {
  const problems: string[] = [];
  const pageOf = (what: SlotKind, name: string | null, i: number) => {
    if (name === null) return undefined;
    const page = library.pages.get(name);
    if (!fitsSlot(page, what)) {
      problems.push(`${what} slot ${i}: ${name} is not ${SLOT_HOLDS[what]}`);
      return undefined;
    }
    return page;
  };
  const samples = [];
  for (const [i, name] of c.slots.samples.entries()) {
    const page = pageOf('samples', name, i);
    if (!page || !isItem(page)) {
      samples.push(null);
      continue;
    }
    progress?.(`Sample ${i}: ${page.title}`);
    const r = await renditionOf(store, page, CIRCUIT_TRACKS);
    if ('problem' in r) problems.push(`samples slot ${i}: ${r.problem}`);
    else if (r.clipped) problems.push(`samples slot ${i}: ${page.title} clips ${r.clipped} samples; lower its gain`);
    samples.push('problem' in r ? null : { name: page.title, wav: r.wav });
  }
  const patches = await Promise.all(
    c.slots.patches.map(async (name, i) => {
      const page = pageOf('patches', name, i);
      if (!page?.attachment) return null;
      const p = readPatchSysex(await readBytes(store, attachmentPath(page.name, page.attachment)));
      if ('problem' in p) problems.push(`patches slot ${i}: ${p.problem}`);
      return 'problem' in p ? null : p.body;
    }),
  );
  const projects = await Promise.all(
    c.slots.projects.map(async (name, i) => {
      const page = pageOf('projects', name, i);
      if (!page?.attachment) return null;
      return { name: page.title, ncs: await readBytes(store, attachmentPath(page.name, page.attachment)) };
    }),
  );
  if (problems.length) return { problems };
  return { name: c.title, color: c.color, samples, patches, projects };
}
