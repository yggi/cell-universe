// A page made, renamed, retagged, copied or deleted (decision 023): each a change of whole files through the library's one
// history (decision 062), so the tree and the views follow and the toast's Undo, Ctrl Z and the bell undo it; a delete
// asks first when other pages link to what it takes (decision 022: a loss is told before it happens).
import {
  copyOf,
  driverOf,
  handedOver,
  deletionOf,
  filesOf,
  newNote,
  parseQuery,
  normalTags,
  releaseOf,
  withKey,
  withQuery,
  withTags,
  withTitle,
  withAuditions,
  auditionName,
  auditionPageOf,
  relinked,
  type DevicePage,
  type LibraryFile,
  type LibraryPage,
  type RepositoryPage,
} from '../core';
import { forgetMirror, readRecord, rememberMirror, writeRecord } from '../web/mirror';
import { change } from './changes.svelte';
import { dialogs } from './dialogs.svelte';
import { route, viewOf } from './route.svelte';
import { now, session } from './session.svelte';

const taken = (n: string) => !!session.library?.pages.has(n);
const text = (name: string) => session.textOf(name);

/**
 * A page the app draws where the library keeps none, as the current setup (`#/setups/now`): changed like any page, its
 * first change keeps it as a page of its own under a title the person gives, and goes on there, on the same tier.
 */
export interface Drawn {
  /** Its text as kept under a title, and the name no page has that it takes. */
  readonly kept: (title: string) => { readonly name: string; readonly data: string };
  /** The title offered. */
  readonly title: string;
  /** What keeping it means, in a sentence. */
  readonly about: string;
}

const drawn = new Map<string, Drawn>();

/** A drawn page's name, and how its first change keeps it. */
export const drawsPage = (name: string, d: Drawn): void => void drawn.set(name, d);

/** A drawn page kept as a page of its own with a change applied, in one change with one Undo; the person then on it. */
async function keepDrawn(what: string, d: Drawn, rule: (text: string) => { readonly text: string } | { readonly problem: string }, say: string): Promise<boolean> {
  const title = await dialogs.text({ title: 'Keep it as a page of its own?', body: d.about, label: 'Title', value: d.title, confirm: 'Keep' });
  if (!title?.trim()) return false;
  const { name, data } = d.kept(title.trim());
  const ok = await change(what, () => {
    const r = rule(data);
    if ('problem' in r) throw new Error(`${title}: ${r.problem}`);
    return { say: `Kept as ${title.trim()}; ${say}`, creates: [`${name}.md`], write: [{ path: `${name}.md`, data: r.text }] };
  });
  if (ok) route.go(route.view, name, route.tier);
  return ok;
}

/**
 * A page's text changed by a rule from core, as a change with an Undo; `say` is what the toast says, the change made. A
 * change that leaves the text as it was writes nothing and says nothing.
 */
export function editPage(
  what: string,
  page: { readonly name: string; readonly title: string },
  rule: (text: string) => { readonly text: string } | { readonly problem: string },
  say: string,
) {
  const d = taken(page.name) ? undefined : drawn.get(page.name);
  if (d) return keepDrawn(what, d, rule, say);
  return change(what, async () => {
    const r = rule(await text(page.name));
    if ('problem' in r) throw new Error(`${page.title}: ${r.problem}`);
    return { say, write: [{ path: `${page.name}.md`, data: r.text }] };
  });
}

/** Pages' texts each changed by a rule, as one change with one Undo; a page the rule leaves as it was is left out. */
export function editPages(
  what: string,
  pages: readonly LibraryPage[],
  rule: (text: string, page: LibraryPage) => { readonly text: string } | { readonly problem: string },
  say: string,
) {
  return change(what, async () => {
    const write: LibraryFile[] = [];
    for (const p of pages) {
      const was = await text(p.name);
      const r = rule(was, p);
      if ('problem' in r) throw new Error(`${p.title}: ${r.problem}`);
      if (r.text !== was) write.push({ path: `${p.name}.md`, data: r.text });
    }
    return write.length ? { say, write } : null;
  });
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
export const tagAll = (pages: readonly LibraryPage[], tag: string, put: boolean) =>
  editPages(
    put ? 'Tagging…' : 'Untagging…',
    pages,
    (t, p) => withTags(t, put ? [...p.tags, tag] : p.tags.filter((x) => x !== tag)),
    `${tag} ${put ? 'added to' : 'taken from'} ${pages.length} page${pages.length === 1 ? '' : 's'}.`,
  );

/** Tags added to many pages, each its own, at once with one Undo (decision 033's suggestions taken). */
export const addTags = (changes: readonly { readonly page: LibraryPage; readonly tags: readonly string[] }[]) => {
  const todo = changes.filter((c) => c.tags.some((t) => !c.page.tags.includes(t)));
  const own = new Map(todo.map((c) => [c.page.name, c.tags]));
  const n = todo.reduce((k, c) => k + c.tags.filter((t) => !c.page.tags.includes(t)).length, 0);
  return editPages(
    'Tagging…',
    todo.map((c) => c.page),
    (t, p) => withTags(t, [...p.tags, ...(own.get(p.name) ?? []).filter((x) => !p.tags.includes(x))]),
    `${n} tag${n === 1 ? '' : 's'} added to ${todo.length} page${todo.length === 1 ? '' : 's'}.`,
  );
};

/** A note made, and opened unless `open` is false; `made` is told its name. */
export function makeNote(title: string, body?: string) {
  let name = '';
  return change(
    'Making a note…',
    () => {
      const f = newNote(title || 'Untitled', taken, now(), body);
      name = f.path.slice(0, -3);
      return { say: `The note ${title || 'Untitled'} is made.`, write: [f] };
    },
    { made: () => route.go('data', name) },
  );
}

export const duplicate = (page: LibraryPage) => {
  let name = '';
  return change(
    'Copying…',
    async () => {
      const f = copyOf(page, await text(page.name), taken, now());
      if ('problem' in f) throw new Error(f.problem);
      name = f.path.slice(0, -3);
      // (its audition with it, decision 210: how the copy is heard is its own from here)
      const heard = auditionPageOf(page.name, (n) => session.library?.pages.get(n));
      const as = heard && (await text(heard.name));
      return { say: `Copied ${page.title}.`, write: [f, ...(as !== undefined ? [{ path: `${auditionName(name)}.md`, data: relinked(as, page.name, name) ?? as }] : [])] };
    },
    { made: () => route.go(viewOf(page.kind), name) },
  );
};

/** What a delete takes and leaves, as the question lists it (#229): the files that go, what stays, the links left dangling. */
function deletionList(pages: readonly LibraryPage[]): { body: string; list: string[] } {
  const d = session.library ? deletionOf(session.library, pages) : { files: pages.flatMap(filesOf), stays: [], dangling: [] };
  const list = [
    ...d.files.map((f) => `Goes: ${f}`),
    ...d.stays.map((s) => `Stays: ${s.page.title} (${s.key})`),
    ...d.dangling.map((r) => `Links to nothing: ${r.from.title} (${r.key})`),
  ];
  const bits = [
    d.stays.length ? `${d.stays.length} page${d.stays.length === 1 ? '' : 's'} it holds or names stay${d.stays.length === 1 ? 's' : ''} in the library` : '',
    d.dangling.length ? `${d.dangling.length === 1 ? 'a link' : `${d.dangling.length} links`} from other pages will point at nothing` : '',
  ].filter(Boolean);
  const body = `${d.files.length === 1 ? 'Its file goes' : `${d.files.length} files go`}${bits.length ? `; ${bits.join(', and ')}` : ''}. Undo takes it back, from the toast, Ctrl Z or the bell.`;
  return { body, list };
}

/** A delete asked first, saying what goes and what stays (decision 022, #229), then done, with an Undo. */
export async function askDelete(page: LibraryPage): Promise<boolean> {
  const yes = await dialogs.ask({ title: `Delete ${page.title}?`, ...deletionList([page]), confirm: 'Delete', danger: true });
  if (!yes) return false;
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

/** Several pages deleted at once, after a question that lists what goes and what stays, with one Undo for all. */
export async function removeAll(pages: readonly LibraryPage[]): Promise<boolean> {
  if (!pages.length) return false;
  const names = new Set(pages.map((p) => p.name));
  const yes = await dialogs.ask({ title: `Delete ${pages.length} page${pages.length === 1 ? '' : 's'}?`, ...deletionList(pages), confirm: 'Delete', danger: true });
  if (!yes) return false;
  return change('Deleting…', () => ({ say: `Deleted ${pages.length} page${pages.length === 1 ? '' : 's'}.`, remove: withAuditions(session.library, pages).flatMap(filesOf) }), {
    made: () => route.page && names.has(route.page) && route.go(route.view),
  });
}

/** The page and its attachment deleted, kept in the history for its Undo. */
export function remove(page: LibraryPage): Promise<boolean> {
  const paths = withAuditions(session.library, [page]).flatMap(filesOf);
  return change('Deleting…', () => ({ say: `Deleted ${page.title}${filesOf(page).length > 1 ? ' and its file' : ''}.`, remove: paths }), {
    made: () => route.page === page.name && route.go(route.view),
  });
}

/**
 * A repository removed: its page goes; the mirror's also stops this browser syncing with its folder, which keeps its
 * files, and undoing it connects the folder again as it was.
 */
export async function removeRepository(page: RepositoryPage): Promise<boolean> {
  const store = session.store;
  if (!store) return false;
  const mirror = session.mirrorPage?.name === page.name ? session.mirror : null;
  const yes = await dialogs.ask({
    title: `Remove ${page.title}?`,
    body: mirror ? `Its page goes, and this browser stops syncing with ${mirror.folder.name}; the folder keeps its files.` : 'Its page goes; what it holds stays where it is.',
    confirm: 'Remove',
    danger: true,
  });
  if (!yes) return false;
  return change(`Removing ${page.title}…`, async () => {
    const record = mirror ? await readRecord(store) : null;
    if (mirror) {
      await forgetMirror(store);
      session.mirror = null;
    }
    return {
      say: `${page.title} is removed${mirror ? `; ${mirror.folder.name} keeps its files` : ''}.`,
      remove: [`${page.name}.md`],
      ...(mirror
        ? {
            also: async () => {
              await rememberMirror(mirror.folder);
              if (record) await writeRecord(store, record);
              session.mirror = { folder: mirror.folder, granted: mirror.granted, ...(record ? { synced: record.synced } : {}) };
            },
          }
        : {}),
    };
  });
}

/** A tag renamed on every page that carries it (merged into the new one where a page has both). */
export const renameTag = (from: string, to: string) => {
  const pages = session.pages.filter((p) => p.tags.includes(from));
  return editPages(
    'Renaming the tag…',
    pages,
    (t, p) =>
      withTags(
        t,
        p.tags.map((x) => (x === from ? to : x)),
      ),
    `${from} is now ${to} on ${pages.length} page${pages.length === 1 ? '' : 's'}.`,
  );
};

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
  'firmware',
  'roles',
  'set',
]);

/** A key of the page's own set, changed or taken out (undefined); quiet, since the field shows it. */
export const setProperty = (page: LibraryPage, key: string, value: string | number | boolean | undefined) =>
  PROTECTED.has(key)
    ? Promise.reject(new Error(`${key} is the format's: it changes by its own control.`))
    : editPage('Saving…', page, (t) => withKey(t, key, value), value === undefined ? `${key} taken out of ${page.title}.` : `${page.title}: ${key} is ${value}.`);

/** What a device runs kept on its page (decision 077), said or as read, or taken out so its driver's own is assumed again; with an Undo. */
export const setFirmware = (page: DevicePage, release: string | undefined, say: string) =>
  release === page.firmware ? Promise.resolve(true) : editPage('Saving…', page, (t) => withKey(t, 'firmware', release), say);

/** The driver a device page names, handed over from the generic driver by the identity it answered with (decision 126); with an Undo. */
export const setDriver = (page: DevicePage, driver: string, say: string) =>
  driver === page.driver
    ? Promise.resolve(true)
    : editPage(
        'Saving…',
        page,
        (t) => {
          // its prose's first words, the generic driver's, say its driver now (decision 126); words the person wrote stay
          const own = driverOf(driver);
          const d = withKey(own ? handedOver(t, own) : t, 'driver', driver);
          // the tag it was added with, its driver's id, follows its driver; the person's own tags stay
          const tags = page.tags.map((x) => (x === page.driver ? driver : x));
          return 'problem' in d || !page.tags.includes(page.driver) ? d : withKey(d.text, 'tags', [...new Set(tags)]);
        },
        say,
      );

/** What a device runs, said by the person: a release `<line>@<version>`, those its driver knows offered; empty, its driver's own assumed. */
export async function askFirmware(page: DevicePage, known: readonly string[]): Promise<void> {
  const t = await dialogs.text({
    title: `What ${page.title} runs`,
    body: 'Its firmware release, as <line>@<version>. What it can do is its driver’s, and a release its driver doesn’t know is shown as taken for one it does. Left empty, its driver’s own is assumed.',
    label: 'Firmware',
    value: page.firmware ?? '',
    ...(known[0] ? { placeholder: known[0] } : {}),
    suggestions: known,
    empty: true,
    check: (s) => (!s.trim() || releaseOf(s) ? null : 'a release is <line>@<version>, as novation-circuit-tracks@1.2'),
    confirm: 'Say',
  });
  if (t === null) return;
  const release = t.trim() || undefined;
  await setFirmware(page, release, release ? `${page.title} runs ${release}, as you said.` : `${page.title}’s firmware is assumed again.`);
}
