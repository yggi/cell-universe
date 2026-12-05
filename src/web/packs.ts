// A set of the library back into a pack: its slots' pages, their files read from the store.
import { readPatchSysex, type Library, type PackSpec, type SetPage } from '../core';
import { readBytes, type Store } from './store';

const fileOf = (page: string, attachment: string) => (page.includes('/') ? `${page.slice(0, page.lastIndexOf('/') + 1)}${attachment}` : attachment);

export async function specOf(store: Store, library: Library, set: SetPage): Promise<PackSpec | { readonly problems: readonly string[] }> {
  const problems: string[] = [];
  const slot = async <T>(what: string, name: string | null, i: number, kind: string, read: (bytes: Uint8Array, title: string) => T | null): Promise<T | null> => {
    if (name === null) return null;
    const page = library.pages.get(name);
    if (!page || page.kind !== kind || !('attachment' in page) || !page.attachment) {
      problems.push(`${what} slot ${i}: ${name} is no ${kind} page with a file`);
      return null;
    }
    return read(await readBytes(store, fileOf(name, page.attachment)), page.title);
  };
  const samples = await Promise.all((set.slots.samples ?? []).map((n, i) => slot('samples', n, i, 'sample', (wav, name) => ({ name, wav }))));
  const projects = await Promise.all((set.slots.projects ?? []).map((n, i) => slot('projects', n, i, 'project', (ncs, name) => ({ name, ncs }))));
  const patches = await Promise.all(
    (set.slots.patches ?? []).map((n, i) =>
      slot('patches', n, i, 'patch', (syx) => {
        const p = readPatchSysex(syx);
        if ('problem' in p) {
          problems.push(`patches slot ${i}: ${p.problem}`);
          return null;
        }
        return p.body;
      }),
    ),
  );
  if (problems.length) return { problems };
  const color = typeof set.meta.color === 'string' ? set.meta.color : undefined;
  return { name: set.title, ...(color ? { color } : {}), samples, patches, projects };
}
