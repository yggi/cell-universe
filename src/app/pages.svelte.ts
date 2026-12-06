// A page made, renamed, retagged, copied or deleted (decision 023): each a write of whole files through the session, so
// the tree and the views follow; a delete keeps what it took until the toast's Undo is gone, and asks first when other
// pages link to what it takes (decision 022: a loss is told before it happens).
import {
  copyOf,
  filesOf,
  newNote,
  parseQuery,
  normalTags,
  referencesTo,
  withKey,
  withQuery,
  withTags,
  withTitle,
  type LibraryFile,
  type LibraryPage,
  type RepositoryPage,
} from '../core';
import { readBytes, removeFiles } from '../web/store';
import { dialogs } from './dialogs.svelte';
import { route, viewOf } from './route.svelte';
import { now, session } from './session.svelte';

const taken = (n: string) => !!session.library?.pages.has(n);
const text = async (name: string) => new TextDecoder().decode(await readBytes(session.store!, `${name}.md`));

/**
 * Pages' texts written back as they were before an edit: an Undo's work (decision 023). Every edit of a page's own text
 * keeps what it replaced until its toast is gone.
 */
export function undoTo(before: readonly LibraryFile[], what: string): NonNullable<Parameters<typeof session.task>[2]> {
  return {
    label: 'Undo',
    run: () =>
      void session.task('Undoing…', async () => {
        await session.write(before);
        session.status = `Undone: ${what}`;
      }),
  };
}

/**
 * A page's text changed by a rule from core, written, and told with an Undo; `say` is what the toast says, the change
 * made. A change that leaves the text as it was writes nothing and says nothing.
 */
export function editPage(
  what: string,
  page: { readonly name: string; readonly title: string },
  change: (text: string) => { readonly text: string } | { readonly problem: string },
  say: string,
) {
  const before: LibraryFile[] = [];
  return session.task(
    what,
    async () => {
      const was = await text(page.name);
      const r = change(was);
      if ('problem' in r) throw new Error(`${page.title}: ${r.problem}`);
      if (r.text === was) {
        session.status = '';
        return;
      }
      before.push({ path: `${page.name}.md`, data: was });
      await session.write([{ path: `${page.name}.md`, data: r.text }]);
      session.status = say;
    },
    undoTo(before, say),
  );
}

export const retitle = (page: LibraryPage, title: string) =>
  !title.trim() || title.trim() === page.title ? Promise.resolve(true) : editPage('Renaming…', page, (t) => withTitle(t, title), `${page.title} is now ${title.trim()}.`);

/** A note's `k`th query changed, asked for in a dialog and written with an Undo (decision 044: a view is a page). */
export async function changeQuery(page: LibraryPage, k: number, was: string): Promise<void> {
  const q = await dialogs.text({
    title: `${page.title}: its query`,
    body: 'What it reads, then where, order by, group by, limit, select; `listed` is what stands in the lists, `place` where a page is.',
    label: 'Query',
    value: was,
    check: (x) => {
      const r = parseQuery(x);
      return 'problem' in r ? r.problem : null;
    },
    confirm: 'Change',
  });
  if (q === null || q.trim() === was.trim()) return;
  await editPage('Changing the query…', page, (t) => withQuery(t, k, q), `${page.title} now reads ${q.trim()}.`);
}

/** The kinds a repository's pages stand in the lists by, its page's `lists` (decision 044). */
export const relist = (page: RepositoryPage, kinds: readonly string[], say: string) => editPage('Listing…', page, (t) => withKey(t, 'lists', [...kinds]), say);

/** The page's tags set as given (normal, each once). */
export const retag = (page: LibraryPage, tags: readonly string[]) =>
  editPage('Tagging…', page, (t) => withTags(t, tags), tags.length ? `${page.title}: ${normalTags(tags).join(', ')}.` : `${page.title} has no tags.`);

/** A tag added to many pages at once, or taken from them. */
export const tagAll = (pages: readonly LibraryPage[], tag: string, put: boolean) => {
  const before: LibraryFile[] = [];
  const say = `${tag} ${put ? 'added to' : 'taken from'} ${pages.length} page${pages.length === 1 ? '' : 's'}.`;
  return session.task(
    put ? 'Tagging…' : 'Untagging…',
    async () => {
      const files: LibraryFile[] = [];
      for (const p of pages) {
        const was = await text(p.name);
        const next = put ? [...p.tags, tag] : p.tags.filter((t) => t !== tag);
        const r = withTags(was, next);
        if ('problem' in r) throw new Error(`${p.title}: ${r.problem}`);
        before.push({ path: `${p.name}.md`, data: was });
        files.push({ path: `${p.name}.md`, data: r.text });
      }
      await session.write(files);
      session.status = say;
    },
    undoTo(before, say),
  );
};

/** Tags added to many pages, each its own, at once with one Undo (decision 033's suggestions taken). */
export const addTags = (changes: readonly { readonly page: LibraryPage; readonly tags: readonly string[] }[]) => {
  const before: LibraryFile[] = [];
  const todo = changes.filter((c) => c.tags.some((t) => !c.page.tags.includes(t)));
  const n = todo.reduce((k, c) => k + c.tags.filter((t) => !c.page.tags.includes(t)).length, 0);
  const say = `${n} tag${n === 1 ? '' : 's'} added to ${todo.length} page${todo.length === 1 ? '' : 's'}.`;
  return session.task(
    'Tagging…',
    async () => {
      const files: LibraryFile[] = [];
      for (const { page, tags } of todo) {
        const was = await text(page.name);
        const r = withTags(was, [...page.tags, ...tags.filter((t) => !page.tags.includes(t))]);
        if ('problem' in r) throw new Error(`${page.title}: ${r.problem}`);
        before.push({ path: `${page.name}.md`, data: was });
        files.push({ path: `${page.name}.md`, data: r.text });
      }
      await session.write(files);
      session.status = say;
    },
    undoTo(before, say),
  );
};

export const makeNote = (title: string, body?: string) =>
  session.task('Making a note…', async () => {
    const f = newNote(title || 'Untitled', taken, now(), body);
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

/** A view saved (decision 035): a note whose body is a query block, its pages shown live; the query asked, then a title. */
export async function askView(start = 'recordings order by added desc limit 20'): Promise<void> {
  const q = await dialogs.text({
    title: 'A new view',
    body: 'A query, as SilverBullet writes them: what it reads, then where, order by, limit, select. It is kept in a note.',
    label: 'Query',
    value: start,
    check: (x) => {
      const r = parseQuery(x);
      return 'problem' in r ? r.problem : null;
    },
    confirm: 'Next',
  });
  if (!q) return;
  const t = await dialogs.text({ title: 'A new view', label: 'Title', value: q.split(/\s+where\s+/)[0]!.replace(/^./, (c) => c.toUpperCase()), confirm: 'Make' });
  if (t) await makeNote(t, `\`\`\`query\n${q.trim()}\n\`\`\`\n`);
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
  PROTECTED.has(key)
    ? Promise.reject(new Error(`${key} is the format's: it changes by its own control.`))
    : editPage('Saving…', page, (t) => withKey(t, key, value), value === undefined ? `${key} taken out of ${page.title}.` : `${page.title}: ${key} is ${value}.`);
