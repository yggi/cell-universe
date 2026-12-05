// A page made, renamed, retagged, copied or deleted (decision 023): each a write of whole files through the session, so
// the tree and the views follow; a delete keeps what it took until the toast's Undo is gone, and asks first when other
// pages link to what it takes (decision 022: a loss is told before it happens).
import { copyOf, filesOf, newNote, referencesTo, withKey, withTags, withTitle, type LibraryFile, type LibraryPage } from '../core';
import { readBytes, removeFiles } from '../web/store';
import { dialogs } from './dialogs.svelte';
import { route, viewOf } from './route.svelte';
import { now, session } from './session.svelte';

const taken = (n: string) => !!session.library?.pages.has(n);
const text = async (name: string) => new TextDecoder().decode(await readBytes(session.store!, `${name}.md`));

async function rewritten(page: LibraryPage, change: (text: string) => { readonly text: string } | { readonly problem: string }): Promise<void> {
  const r = change(await text(page.name));
  if ('problem' in r) throw new Error(`${page.title}: ${r.problem}`);
  await session.write([{ path: `${page.name}.md`, data: r.text }]);
}

export const retitle = (page: LibraryPage, title: string) =>
  session.task('Renaming…', async () => {
    if (!title.trim() || title.trim() === page.title) return;
    await rewritten(page, (t) => withTitle(t, title));
    session.status = `${page.title} is now ${title.trim()}.`;
  });

/** The page's tags set as given (normal, each once); quiet, since the chips show it. */
export const retag = (page: LibraryPage, tags: readonly string[]) =>
  session.task('Tagging…', async () => {
    await rewritten(page, (t) => withTags(t, tags));
    session.status = '';
  });

/** A tag added to many pages at once, or taken from them. */
export const tagAll = (pages: readonly LibraryPage[], tag: string, put: boolean) =>
  session.task(put ? 'Tagging…' : 'Untagging…', async () => {
    const files: LibraryFile[] = [];
    for (const p of pages) {
      const next = put ? [...p.tags, tag] : p.tags.filter((t) => t !== tag);
      const r = withTags(await text(p.name), next);
      if ('problem' in r) throw new Error(`${p.title}: ${r.problem}`);
      files.push({ path: `${p.name}.md`, data: r.text });
    }
    await session.write(files);
    session.status = `${tag} ${put ? 'added to' : 'taken from'} ${pages.length} page${pages.length === 1 ? '' : 's'}.`;
  });

export const makeNote = (title: string) =>
  session.task('Making a note…', async () => {
    const f = newNote(title || 'Untitled', taken, now());
    await session.write([f]);
    session.status = `The note ${title || 'Untitled'} is made.`;
    route.go('data', f.path.slice(0, -3));
  });

export const duplicate = (page: LibraryPage) =>
  session.task('Copying…', async () => {
    const f = copyOf(page, await text(page.name), taken, now());
    if ('problem' in f) throw new Error(f.problem);
    await session.write([f]);
    session.status = `Copied ${page.title}.`;
    route.go(viewOf(page.kind), f.path.slice(0, -3));
  });

/** A delete asked first when other pages link to what it takes (decision 022), then done, with an Undo. */
export async function askDelete(page: LibraryPage): Promise<boolean> {
  const refs = session.library ? referencesTo(session.library, page.name) : [];
  if (refs.length) {
    const yes = await dialogs.ask({
      title: `Delete ${page.title}?`,
      body: `${refs.length === 1 ? 'A page links to it; that link' : `${refs.length} links point to it; they`} will point at nothing. Undo stays on the toast for a while.`,
      list: refs.map((r) => `${r.from.title} (${r.key})`),
      confirm: 'Delete',
      danger: true,
    });
    if (!yes) return false;
  }
  return remove(page);
}

/** A new note, its title asked. */
export async function askNote(): Promise<void> {
  const t = await dialogs.text({ title: 'A new note', label: 'Title', value: 'Untitled', confirm: 'Make' });
  if (t) await makeNote(t);
}

/** The page's title asked, as it shows; its name stays. */
export async function askTitle(page: LibraryPage): Promise<void> {
  const t = await dialogs.text({
    title: `Rename ${page.title}`,
    body: 'Its title, as the library shows it. Its file keeps its name.',
    label: 'Title',
    value: page.title,
    confirm: 'Rename',
  });
  if (t) await retitle(page, t);
}

/** Several pages deleted at once, after a question that lists them, with one Undo for all. */
export async function removeAll(pages: readonly LibraryPage[]): Promise<boolean> {
  if (!pages.length) return false;
  const names = new Set(pages.map((p) => p.name));
  const refs = session.library ? pages.flatMap((p) => referencesTo(session.library!, p.name)).filter((r) => !names.has(r.from.name)) : [];
  const yes = await dialogs.ask({
    title: `Delete ${pages.length} page${pages.length === 1 ? '' : 's'}?`,
    body: `Their files go with them${refs.length ? `, and ${refs.length} link${refs.length === 1 ? '' : 's'} from other pages will point at nothing` : ''}. Undo stays on the toast for a while.`,
    list: pages.map((p) => p.title),
    confirm: 'Delete',
    danger: true,
  });
  if (!yes) return false;
  let kept: LibraryFile[] = [];
  return session.task(
    'Deleting…',
    async () => {
      const paths = pages.flatMap(filesOf);
      kept = await Promise.all(paths.map(async (path) => ({ path, data: await readBytes(session.store!, path) })));
      await removeFiles(session.store!, paths);
      await session.reload();
      if (route.page && names.has(route.page)) route.go(route.view);
      session.status = `Deleted ${pages.length} page${pages.length === 1 ? '' : 's'}.`;
    },
    {
      label: 'Undo',
      run: () =>
        void session.task('Restoring…', async () => {
          await session.write(kept);
          session.status = `${pages.length} page${pages.length === 1 ? ' is' : 's are'} back.`;
        }),
    },
  );
}

/** The page and its attachment deleted, kept in memory for an Undo that writes them back as they were. */
export function remove(page: LibraryPage): Promise<boolean> {
  let kept: LibraryFile[] = [];
  return session.task(
    'Deleting…',
    async () => {
      const paths = filesOf(page);
      kept = await Promise.all(paths.map(async (path) => ({ path, data: await readBytes(session.store!, path) })));
      await removeFiles(session.store!, paths);
      await session.reload();
      if (route.page === page.name) route.go(route.view);
      session.status = `Deleted ${page.title}${paths.length > 1 ? ' and its file' : ''}.`;
    },
    {
      label: 'Undo',
      run: () =>
        void session.task('Restoring…', async () => {
          await session.write(kept);
          session.status = `${page.title} is back.`;
        }),
    },
  );
}

/** A tag renamed on every page that carries it (merged into the new one where a page has both). */
export const renameTag = (from: string, to: string) =>
  session.task('Renaming the tag…', async () => {
    const pages = [...(session.library?.pages.values() ?? [])].filter((p) => p.tags.includes(from));
    const files: LibraryFile[] = [];
    for (const p of pages) {
      const r = withTags(
        await text(p.name),
        p.tags.map((t) => (t === from ? to : t)),
      );
      if ('problem' in r) throw new Error(`${p.title}: ${r.problem}`);
      files.push({ path: `${p.name}.md`, data: r.text });
    }
    await session.write(files);
    session.status = `${from} is now ${to} on ${pages.length} page${pages.length === 1 ? '' : 's'}.`;
  });

/** The keys the format gives meaning to, which only their own controls change (docs/format.md). */
export const PROTECTED = new Set([
  'kind',
  'title',
  'tags',
  'added',
  'source',
  'format',
  'attachment',
  'hash',
  'recipe',
  'rate',
  'channels',
  'bits',
  'frames',
  'engine',
  'stream',
  'cells',
  'layout',
  'slots',
  'members',
  'device',
  'taken',
  'placements',
  'driver',
  'port',
]);

/** A key of the page's own set, changed or taken out (undefined); quiet, since the field shows it. */
export const setProperty = (page: LibraryPage, key: string, value: string | number | boolean | undefined) =>
  session.task('Saving…', async () => {
    if (PROTECTED.has(key)) throw new Error(`${key} is the format's: it changes by its own control.`);
    await rewritten(page, (t) => withKey(t, key, value));
    session.status = '';
  });
