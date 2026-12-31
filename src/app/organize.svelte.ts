// The library organised from the app (decision 026): pages put into crates and bundles, a crate ordered, a bundle's
// slots set, a bundle made in a layout, a page moved to another name. Each a write of whole pages through the session.
import {
  readEntry,
  withBelow,
  filesOf,
  layoutOf,
  LAYOUTS,
  membersOf,
  movePlan,
  newBundle,
  newComposition,
  compositionPage,
  newCrate,
  normalName,
  ordered,
  PACK_LAYOUT,
  putIn,
  referencesTo,
  slotsOf,
  withMembers,
  withKey,
  orderOf,
  takenOut,
  withSlots,
  type BundlePage,
  type CratePage,
  type LibraryPage,
  type Order,
  type SlotMap,
  LIBRARY_PAGE,
  isEditableBundle,
} from '../core';
import { readBytes } from '../web/store';
import { change } from './changes.svelte';
import { dialogs } from './dialogs.svelte';
import { editPage } from './pages.svelte';
import { lengthOf } from './kinds';
import { route, viewOf } from './route.svelte';
import { now, session } from './session.svelte';

const text = (name: string) => session.textOf(name);
const get = (name: string) => session.library?.pages.get(name);
const taken = (n: string) => !!session.library?.pages.has(n);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** What can go in a crate: anything but a device. */
export const crateable = (p: LibraryPage) => p.kind !== 'device';

/** A crate's members set as given, in this order. */
/** A crate's members set by hand, as given: an order it kept is let go, since the hand chose this one. */
export const setMembers = (crate: CratePage, members: readonly string[], say = `${crate.title} saved.`) =>
  editPage(
    'Saving the crate…',
    crate,
    (t) => {
      const r = withMembers(t, members);
      return 'problem' in r || !orderOf(crate) ? r : withKey(r.text, 'order', undefined);
    },
    orderOf(crate) ? `${say} It is no longer kept by ${orderOf(crate)}.` : say,
  );

/** Pages added at a crate's end, each once; a crate that keeps an order puts them in it. */
export async function addToCrate(crate: CratePage, names: readonly string[]): Promise<boolean> {
  const members = membersOf(await text(crate.name));
  const fresh = names.filter((n) => !members.includes(n) && n !== crate.name);
  if (!fresh.length) return true;
  const kept = orderOf(crate);
  const next = kept ? ordered([...members, ...fresh], kept, get, lengthOf) : [...members, ...fresh];
  return editPage('Saving the crate…', crate, (t) => withMembers(t, next), `${plural(fresh.length, 'page')} added to ${crate.title}.`);
}

/** Pages taken out of a crate; the order it keeps, if any, stays, since what is left is still in it. */
export async function takeOutOfCrate(crate: CratePage, names: readonly string[], say?: string): Promise<boolean> {
  const out = new Set(names);
  const members = membersOf(await text(crate.name));
  if (!members.some((m) => out.has(m))) return true;
  return editPage(
    'Saving the crate…',
    crate,
    (t) =>
      withMembers(
        t,
        members.filter((m) => !out.has(m)),
      ),
    say ?? `${names.length === 1 ? (get(names[0]!)?.title ?? names[0]) : plural(names.length, 'page')} taken out of ${crate.title}.`,
  );
}

/** A new crate under `crates/` holding the pages given, opened when `open` is said. */
export const makeCrate = (title: string, names: readonly string[], open = false) => {
  let name = '';
  return change(
    'Making a crate…',
    () => {
      const f = newCrate(title, names, taken, now());
      name = f.path.slice(0, -3);
      return { say: names.length ? `The crate ${title} is made with ${plural(names.length, 'page')}.` : `The crate ${title} is made.`, write: [f] };
    },
    { made: () => open && route.go('crates', name) },
  );
};

/** A crate put in an order once, or kept in it (`order:` on its page) as pages join. */
export const sortCrate = (crate: CratePage, by: Order, keep = false) =>
  editPage(
    'Sorting…',
    crate,
    (t) => {
      const r = withMembers(t, ordered(crate.members, by, get, lengthOf));
      return 'problem' in r ? r : withKey(r.text, 'order', keep && by !== 'reverse' ? by : undefined);
    },
    keep ? `${crate.title} is kept by ${by}.` : `${crate.title} put in order: ${by}.`,
  );

/** A crate asked for (one of the library's, or a new one), then the pages put in it. */
export async function askCrate(names: readonly string[]): Promise<void> {
  const crates = session.pages.filter((p): p is CratePage => p.kind === 'crate').sort((a, b) => a.title.localeCompare(b.title));
  const id = await dialogs.choose({
    title: `Put ${names.length === 1 ? (get(names[0]!)?.title ?? names[0]) : plural(names.length, 'page')} in a crate`,
    choices: [...crates.map((c) => ({ id: c.name, label: c.title, hint: plural(c.members.length, 'page') })), { id: '', label: 'A new crate…', hint: 'named next' }],
    confirm: 'Put in',
  });
  if (id === null) return;
  if (id) {
    await addToCrate(get(id) as CratePage, names);
    return;
  }
  const title = await dialogs.text({ title: 'A new crate', label: 'Title', value: '', placeholder: 'Favourites', confirm: 'Make' });
  if (!title) return;
  await makeCrate(title, names, true);
}

/** A bundle's slots set as given. */
export const setSlots = (bundle: BundlePage, slots: SlotMap, say = `${bundle.title} saved.`) => editPage('Saving the bundle…', bundle, (t) => withSlots(t, slots), say);

/** Pages put in a bundle, each in the first empty slot that takes it; what fits nowhere is said. */
export function placed(bundle: BundlePage, names: readonly string[]) {
  const layout = layoutOf(bundle);
  let slots: SlotMap = slotsOf(bundle);
  const left: string[] = [];
  for (const n of names) {
    const page = get(n);
    const list = layout.lists.find((l) => l.fits(page) && (l.count === undefined || slots[l.key]!.includes(null)));
    if (!list) {
      left.push(page?.title ?? n);
      continue;
    }
    const at = list.count === undefined ? slots[list.key]!.length : slots[list.key]!.indexOf(null);
    slots = putIn(slots, list.key, at, n);
  }
  return { slots, left };
}

export async function addToBundle(bundle: BundlePage, names: readonly string[]): Promise<boolean> {
  const { slots, left } = placed(bundle, names);
  const ok = await setSlots(bundle, slots, `${plural(names.length - left.length, 'page')} put in ${bundle.title}.`);
  if (ok && left.length)
    await dialogs.ask({ title: 'Some found no slot', body: `${bundle.title} has no empty slot that takes these:`, list: left, confirm: 'OK', cancel: 'Close' });
  return ok;
}

/** Pages taken out of a bundle. */
export const takeOutOfBundle = (bundle: BundlePage, names: readonly string[]) =>
  setSlots(bundle, takenOut(bundle, names), `${names.length === 1 ? (get(names[0]!)?.title ?? names[0]) : plural(names.length, 'page')} taken out of ${bundle.title}.`);

/** Bundles a person makes (not snapshots, not a project's own file). */
export const editableBundles = () => session.pages.filter(isEditableBundle).sort((a, b) => a.title.localeCompare(b.title));

/** A bundle made: its layout and title asked; the pages given placed in it. */
export async function askNewBundle(names: readonly string[] = []): Promise<void> {
  const layout = await dialogs.choose({
    title: 'A new bundle',
    body: 'Parts in slots, loaded or played as one. Its layout says what its slots take.',
    choices: [
      { id: '', label: 'Plain bundle', hint: 'one list of any pages, growing as it fills; lists of your own naming added later' },
      ...LAYOUTS.map((l) => ({ id: l.id, label: l.title, hint: l.lists.map((x) => `${x.count ?? '∞'} ${x.key}`).join(' · ') })),
    ],
    confirm: 'Next',
  });
  if (layout === null) return;
  const title = await dialogs.text({ title: 'Its title', label: 'Title', value: '', placeholder: layout ? 'My pack' : 'Live set', confirm: 'Make' });
  if (!title) return;
  const f = layout === PACK_LAYOUT ? compositionPage(newComposition(title), { added: now() }) : newBundle(title, [], taken, now());
  const name = f.path.slice(0, -3);
  await change(
    'Making a bundle…',
    () => {
      if (taken(name)) throw new Error(`${name} is taken.`);
      // its first members placed by its layout, read from the page as the library would read it
      const as = names.length ? readEntry(name, f.data as string) : null;
      const filled = as && !('problems' in as) && as.page.kind === 'bundle' ? withSlots(f.data as string, placed(as.page as BundlePage, names).slots) : null;
      return { say: `The bundle ${title} is made.`, write: [filled && !('problem' in filled) ? { path: f.path, data: filled.text } : f] };
    },
    { made: () => route.go('bundles', name) },
  );
}

/** A bundle asked for (or a new one), then the pages put in it. */
export async function askBundle(names: readonly string[]): Promise<void> {
  const list = editableBundles();
  const id = await dialogs.choose({
    title: `Put ${names.length === 1 ? (get(names[0]!)?.title ?? names[0]) : plural(names.length, 'page')} in a bundle`,
    body: 'Each goes in the first empty slot that takes it.',
    choices: [...list.map((b) => ({ id: b.name, label: b.title, hint: layoutOf(b).title })), { id: '', label: 'A new bundle…' }],
    confirm: 'Put in',
  });
  if (id === null) return;
  if (id) await addToBundle(get(id) as BundlePage, names);
  else await askNewBundle(names);
}

/** Every file the library keeps, to tell a free name from a taken one. */
const files = () => new Set(session.pages.flatMap(filesOf));

/** A page moved to a new name: its file renamed or put in another folder, and every link to it rewritten. Undo moves it back. */
export async function move(page: LibraryPage, to: string): Promise<boolean> {
  const there = normalName(to);
  return change(
    'Moving…',
    async () => {
      const refs = session.library ? referencesTo(session.library, page.name) : [];
      const linking = new Map<string, string>();
      for (const r of refs) if (!linking.has(r.from.name)) linking.set(r.from.name, await text(r.from.name));
      const known = files();
      const below = new Map<string, string>();
      for (const p of withBelow(session.library, [page])) if (p !== page) below.set(p.name, await text(p.name));
      const plan = movePlan(page, there, { own: await text(page.name), linking, below }, (p) => known.has(p));
      if ('problem' in plan) throw new Error(`Not moved: ${plan.problem}.`);
      const out = [];
      for (const w of plan.write) out.push({ path: w.path, data: typeof w.data === 'string' ? w.data : await readBytes(session.store!, w.data.copyOf) });
      return { say: `${page.title} is now at ${there}${plan.relinked.length ? `; ${plural(plan.relinked.length, 'link')} followed it` : ''}.`, write: out, remove: plan.remove };
    },
    { made: () => route.page === page.name && route.go(viewOf(page.kind), there) },
  );
}

/** A page's name asked: its path in the library, a folder and a file name. */
export async function askMove(page: LibraryPage): Promise<void> {
  const known = files();
  const to = await dialogs.text({
    title: `Move or rename ${page.title}`,
    body: 'Its name is its path in the library: a folder, then its file’s name. Links to it follow; its title stays.',
    label: 'Name',
    value: page.name,
    check: (t) => {
      const n = normalName(t);
      if (!n) return 'A name needs a letter or a digit.';
      if (n === page.name) return null;
      if (n === LIBRARY_PAGE) return `${LIBRARY_PAGE} is the library’s own page.`;
      return known.has(`${n}.md`) ? `${n} is taken.` : null;
    },
    shows: (t) => `${normalName(t)}.md`,
    confirm: 'Move',
  });
  if (to && normalName(to) !== page.name) await move(page, to);
}
