// What the context pane does to the library (decision 017): a page put into a crate or a pack or taken out, a crate
// made, a file downloaded. Each is a write of whole pages through the session, so the tree and the views follow.
import {
  adding,
  attachmentPath,
  compositionOf,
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
import { readBytes } from '../web/store';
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
