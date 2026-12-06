// What the context pane does to the library (decision 017): a page put into a crate or a pack or taken out, a crate
// made, a file downloaded. Each is a write of whole pages through the session, so the tree and the views follow.
import {
  adding,
  attachmentPath,
  bouncedPage,
  compositionOf,
  editPage,
  readWavInfo,
  peaksOfWav,
  bounced,
  BITS,
  slicePages,
  type Depth,
  slices,
  withRecipe,
  type ItemPage,
  type Recipe,
  compositionPage,
  firstEmpty,
  fitsSlot,
  isItem,
  membersOf,
  moving,
  newCrate,
  place,
  removing,
  SLOT_KINDS,
  withMembers,
  type BundlePage,
  type LibraryPage,
} from '../core';
import { sha256 } from '../web/codec';
import { keepPeaks } from '../web/peaks';
import { readBytes } from '../web/store';
import { route } from './route.svelte';
import { now, session } from './session.svelte';

const text = async (name: string) => new TextDecoder().decode(await readBytes(session.store!, `${name}.md`));

async function rewriteCrate(crate: string, change: (members: readonly string[]) => readonly string[]): Promise<void> {
  const t = await text(crate);
  const r = withMembers(t, change(membersOf(t)));
  if ('problem' in r) throw new Error(`${crate}: ${r.problem}`);
  await session.write([{ path: `${crate}.md`, data: r.text }]);
}

const titleOf = (name: string) => session.library?.pages.get(name)?.title ?? name;

export const inCrate = (crate: string, page: string, put: boolean) =>
  session.task(put ? 'Adding to the crate…' : 'Taking out of the crate…', async () => {
    await rewriteCrate(crate, (m) => (put ? adding(m, page) : removing(m, page)));
    session.status = `${titleOf(page)} ${put ? 'is in' : 'is out of'} ${titleOf(crate)}.`;
  });

export const moveInCrate = (crate: string, from: number, by: number) => session.task('Moving…', () => rewriteCrate(crate, (m) => moving(m, from, by)));

export const makeCrate = (title: string, members: readonly string[]) =>
  session.task('Making a crate…', async () => {
    const f = newCrate(title, members, (n) => !!session.library?.pages.has(n), now());
    await session.write([f]);
    session.status = `The crate ${title} is made.`;
  });

/** The pack slot lists a page fits: a WAV recording a sample, a Circuit instrument a patch, a project a project. */
export const packSlotsFor = (page: LibraryPage) => SLOT_KINDS.filter((what) => fitsSlot(page, what));

export const inPack = (pack: BundlePage, page: LibraryPage, put: boolean) =>
  session.task(put ? 'Placing in the pack…' : 'Taking out of the pack…', async () => {
    let c = compositionOf(pack);
    if (put) {
      const what = packSlotsFor(page)[0];
      if (!what) throw new Error(`${page.title} fits no slot of a pack.`);
      const slot = firstEmpty(c, what);
      if (slot < 0) throw new Error(`${pack.title} has no empty ${what} slot.`);
      c = place(c, what, slot, page.name);
      session.status = `${page.title} is in ${pack.title}, ${what} slot ${slot + 1}.`;
    } else {
      for (const what of SLOT_KINDS) c.slots[what].forEach((n, i) => n === page.name && (c = place(c, what, i, null)));
      session.status = `${page.title} is out of ${pack.title}.`;
    }
    await session.write([compositionPage(c, { previous: pack })]);
  });

function save(bytes: Uint8Array | string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** The page's file as it is kept (an item's or a bundle's attachment). */
export const downloadFile = (page: LibraryPage) =>
  session.task('Reading the file…', async () => {
    if (!('attachment' in page) || !page.attachment) return;
    save(
      await readBytes(session.store!, attachmentPath(page.name, page.attachment)),
      page.attachment,
      isItem(page) && page.format === 'wav' ? 'audio/wav' : 'application/octet-stream',
    );
    session.status = '';
  });

/** The page itself, its markdown. */
export const downloadPage = (page: LibraryPage) =>
  session.task('Reading the page…', async () => {
    save(await text(page.name), `${page.name.split('/').pop()}.md`, 'text/markdown');
    session.status = '';
  });

// --- a recording edited (decision 019): on a clone by default, the original overwritten only by choice ---

const titleTaken = (n: string) => !!session.library?.pages.has(n);

/** The edit saved as a new page beside the original, which is left as it is. */
export const saveEdit = (page: ItemPage, recipe: Recipe, title: string) =>
  session.task('Saving the edit…', async () => {
    const f = editPage(page, await text(page.name), recipe, { title, taken: titleTaken, added: now() });
    if ('problem' in f) throw new Error(f.problem);
    await session.write([f]);
    session.status = `Saved ${title} beside ${page.title}, which is unchanged.`;
    route.go('recordings', f.path.slice(0, -3));
  });

/** The original's own recipe overwritten: a choice the person makes, after a question. */
export const overwriteRecipe = (page: ItemPage, recipe: Recipe) =>
  session.task('Overwriting the recipe…', async () => {
    const r = withRecipe(await text(page.name), recipe, page.frames);
    if ('problem' in r) throw new Error(r.problem);
    await session.write([{ path: `${page.name}.md`, data: r.text }]);
    session.status = `${page.title}'s recipe is overwritten; its file is as it was.`;
  });

/** The recording chopped at the cuts: an edit per slice. */
export const chop = (page: ItemPage, recipe: Recipe, cuts: readonly number[], title: string) =>
  session.task('Chopping…', async () => {
    const parts = slices(recipe, page.frames ?? Infinity, cuts);
    const files = slicePages(page, await text(page.name), parts, { title, taken: titleTaken, added: now() });
    if ('problem' in files) throw new Error(files.problem);
    await session.write(files);
    session.status = `${page.title} chopped into ${files.length} recordings beside it; it is unchanged.`;
  });

/**
 * The edit bounced (decision 029): rendered mono at `rate` (the source's own by default; another resamples it, through
 * the renditions' resampler) and written at `depth` (32-bit float by default), as a new page with its own file.
 */
export const bounce = (page: ItemPage, recipe: Recipe, title: string, rate?: number, depth: Depth = 'float32') =>
  session.task(rate ? 'Resampling…' : 'Bouncing…', async () => {
    const source = await readBytes(session.store!, attachmentPath(page.name, page.attachment!));
    const info = readWavInfo(source);
    if ('problem' in info) throw new Error(info.problem);
    const to = rate ?? info.rate;
    const r = bounced(source, recipe, to, depth);
    if ('problem' in r) throw new Error(r.problem);
    const hash = `sha256:${await sha256(r.wav)}`;
    const files = bouncedPage(page, await text(page.name), { bytes: r.wav, hash, rate: to, frames: r.frames, bits: BITS[depth] }, { title, taken: titleTaken, added: now() });
    if ('problem' in files) throw new Error(files.problem);
    await session.write(files);
    const peaks = peaksOfWav(r.wav);
    if (!('problem' in peaks)) await keepPeaks(session.store!, hash, peaks); // decision 030
    const resampled = to !== info.rate ? `, resampled from ${info.rate} to ${to} Hz` : '';
    session.status = `Bounced ${title}: a file of its own${resampled}${r.clipped ? `, ${r.clipped} samples clipped` : ''}.`;
    route.go('recordings', files[1]!.path.slice(0, -3));
  });
