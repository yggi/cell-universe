// What the context pane does to a page (decision 017): its file or its markdown downloaded, a recording's edit saved,
// chopped or bounced (decision 019). Each write is of whole pages through the session, so the tree and the views follow.
import { download } from './files';
import {
  attachmentPath,
  bouncedPage,
  editPage,
  readWavInfo,
  peaksOfWav,
  BITS,
  freeName,
  overwrittenPage,
  slicePages,
  type Depth,
  type NamedSlice,
  withRecipe,
  type ItemPage,
  type Recipe,
  isItem,
  type LibraryPage,
  pageHash,
} from '../core';
import { sha256 } from '../web/codec';
import { bouncedThrough } from '../web/effect';
import { keepPeaks } from '../web/peaks';
import { readBytes } from '../web/store';
import { route } from './route.svelte';
import { change } from './changes.svelte';
import { now, session } from './session.svelte';
import { fileOf } from './page-file';

const text = (name: string) => session.textOf(name);

/** The page's file as it is kept (an item's or a bundle's attachment). */
export const downloadFile = (page: LibraryPage) =>
  session.task('Reading the file…', async () => {
    if (!('attachment' in page) || !page.attachment) return;
    download(await fileOf(page), page.attachment, isItem(page) && page.format === 'wav' ? 'audio/wav' : 'application/octet-stream');
    session.said = '';
  });

/** The page itself, its markdown. */
export const downloadPage = (page: LibraryPage) =>
  session.task('Reading the page…', async () => {
    download(await text(page.name), `${page.name.split('/').pop()}.md`, 'text/markdown');
    session.said = '';
  });

// --- a recording edited (decision 019): on a clone by default, the original overwritten only by choice ---

const titleTaken = (n: string) => !!session.library?.pages.has(n);

/** The edit saved as a new page beside the original, which is left as it is, with the tags a person ticked for it. */
export const saveEdit = (page: ItemPage, recipe: Recipe, title: string, tags?: readonly string[]) => {
  let name = '';
  return change(
    'Saving the edit…',
    async () => {
      const f = editPage(page, await text(page.name), recipe, { title, taken: titleTaken, added: now(), ...(tags?.length ? { tags } : {}) });
      if ('problem' in f) throw new Error(f.problem);
      name = f.path.slice(0, -3);
      return { say: `Saved ${title} beside ${page.title}, which is unchanged.`, write: [f] };
    },
    { made: () => route.go('recordings', name) },
  );
};

/** The original's own recipe overwritten: a choice the person makes, after a question. */
export const overwriteRecipe = (page: ItemPage, recipe: Recipe) =>
  change('Overwriting the recipe…', async () => {
    const r = withRecipe(await text(page.name), recipe, page.frames);
    if ('problem' in r) throw new Error(r.problem);
    return { say: `${page.title}'s recipe is overwritten; its file is as it was.`, write: [{ path: `${page.name}.md`, data: r.text }] };
  });

/** The recording chopped (decision 082): an edit per slice, each its own title and tags. */
export const chop = (page: ItemPage, parts: readonly NamedSlice[]) =>
  change('Chopping…', async () => {
    const files = slicePages(page, await text(page.name), parts, { title: page.title, taken: titleTaken, added: now() });
    if ('problem' in files) throw new Error(files.problem);
    return { say: `${page.title} chopped into ${files.length} recordings beside it; it is unchanged.`, write: files };
  });

/**
 * The edit bounced (decision 029): rendered at `rate` (the source's own by default; another resamples it, through
 * the renditions' resampler) and written at `depth` (32-bit float by default), as a new page with its own file; its
 * effect rendered by cells first (decision 075); its channels the ones its recipe plays (decision 088).
 */
export const bounce = (page: ItemPage, recipe: Recipe, title: string, rate?: number, depth: Depth = 'float32', tags?: readonly string[]) => {
  let after = () => {};
  return change(
    rate ? 'Resampling…' : 'Bouncing…',
    async () => {
      const source = await readBytes(session.store!, attachmentPath(page.name, page.attachment!));
      const info = readWavInfo(source);
      if ('problem' in info) throw new Error(info.problem);
      const to = rate ?? info.rate;
      const r = await bouncedThrough(source, recipe, to, depth);
      if ('problem' in r) throw new Error(r.problem);
      const hash = await pageHash(sha256, r.wav);
      const files = bouncedPage(
        page,
        await text(page.name),
        { bytes: r.wav, hash, rate: to, frames: r.frames, bits: BITS[depth] },
        { title, taken: titleTaken, added: now(), ...(tags?.length ? { tags } : {}) },
      );
      if ('problem' in files) throw new Error(files.problem);
      after = () => {
        const peaks = peaksOfWav(r.wav);
        if (!('problem' in peaks)) void keepPeaks(session.store!, hash, peaks); // decision 030
        route.go('recordings', files[1]!.path.slice(0, -3));
      };
      const resampled = to !== info.rate ? `, resampled from ${info.rate} to ${to} Hz` : '';
      return { say: `Bounced ${title}: a file of its own${resampled}${r.clipped ? `, ${r.clipped} samples clipped` : ''}.`, write: files };
    },
    { made: () => after() },
  );
};

/**
 * The recording chopped into files of their own (decision 075): each slice's recipe (the edit trimmed to its stretch,
 * the effect over each) bounced at `rate` (the source's own by default) and `depth`, a page and a file per slice,
 * each its own title and tags (decision 082); one change in the history, the original as it was.
 */
export const chopBounced = (page: ItemPage, parts: readonly NamedSlice[], rate?: number, depth: Depth = 'float32') => {
  let after = () => {};
  return change(
    'Chopping into files…',
    async () => {
      const source = await readBytes(session.store!, attachmentPath(page.name, page.attachment!));
      const info = readWavInfo(source);
      if ('problem' in info) throw new Error(info.problem);
      const to = rate ?? info.rate;
      const original = await text(page.name);
      const made = new Set<string>();
      const write: { path: string; data: string | Uint8Array }[] = [];
      const kept: { hash: string; wav: Uint8Array }[] = [];
      let clipped = 0;
      for (const [i, part] of parts.entries()) {
        const r = await bouncedThrough(source, part.recipe, to, depth);
        if ('problem' in r) throw new Error(`slice ${i + 1}: ${r.problem}`);
        clipped += r.clipped;
        const hash = await pageHash(sha256, r.wav);
        const files = bouncedPage(
          page,
          original,
          { bytes: r.wav, hash, rate: to, frames: r.frames, bits: BITS[depth] },
          { title: part.title, tags: part.tags, taken: (n) => titleTaken(n) || made.has(n), added: now() },
        );
        if ('problem' in files) throw new Error(files.problem);
        made.add(files[1]!.path.slice(0, -3));
        write.push(...files);
        kept.push({ hash, wav: r.wav });
      }
      after = () => {
        for (const k of kept) {
          const peaks = peaksOfWav(k.wav);
          if (!('problem' in peaks)) void keepPeaks(session.store!, k.hash, peaks); // decision 030
        }
      };
      const resampled = to !== info.rate ? ` at ${to} Hz` : '';
      return { say: `${page.title} chopped into ${parts.length} files of their own${resampled}${clipped ? `, ${clipped} samples clipped` : ''}; it is unchanged.`, write };
    },
    { made: () => after() },
  );
};

/**
 * A stereo recording's edit split (decision 086): its left and its right each bounced into a mono file of its own, two
 * pages titled for their side, one change in the history, the original as it was. For two voices recorded on two sides
 * (two microphones, two instruments), not a stereo picture of one sound.
 */
export const splitSides = (page: ItemPage, recipe: Recipe, title: string, rate?: number, depth: Depth = 'float32') => {
  let after = () => {};
  return change(
    'Splitting left and right…',
    async () => {
      const source = await readBytes(session.store!, attachmentPath(page.name, page.attachment!));
      const info = readWavInfo(source);
      if ('problem' in info) throw new Error(info.problem);
      if (info.channels < 2) throw new Error(`${page.title} has one channel: nothing to split`);
      const to = rate ?? info.rate;
      const original = await text(page.name);
      const made = new Set<string>();
      const write: { path: string; data: string | Uint8Array }[] = [];
      const kept: { hash: string; wav: Uint8Array }[] = [];
      const names: string[] = [];
      for (const [side, word] of [
        ['left', 'L'],
        ['right', 'R'],
      ] as const) {
        const { channels: _c, pan: _p, ...rest } = recipe;
        const r = await bouncedThrough(source, { ...rest, channels: side }, to, depth);
        if ('problem' in r) throw new Error(`the ${side}: ${r.problem}`);
        const hash = await pageHash(sha256, r.wav);
        const files = bouncedPage(
          page,
          original,
          { bytes: r.wav, hash, rate: to, frames: r.frames, bits: BITS[depth] },
          { title: `${title} ${word}`, taken: (n) => titleTaken(n) || made.has(n), added: now() },
        );
        if ('problem' in files) throw new Error(files.problem);
        const name = files[1]!.path.slice(0, -3);
        made.add(name);
        names.push(name);
        write.push(...files);
        kept.push({ hash, wav: r.wav });
      }
      after = () => {
        for (const k of kept) {
          const peaks = peaksOfWav(k.wav);
          if (!('problem' in peaks)) void keepPeaks(session.store!, k.hash, peaks); // decision 030
        }
        route.go('recordings', names[0]!);
      };
      return { say: `${page.title} split into ${title} L and ${title} R, a mono file each; it is unchanged.`, write };
    },
    { made: () => after() },
  );
};

/** Whether another page plays a recording's file: an edit of it, its own recipe over the same file. */
const shared = (page: ItemPage): boolean =>
  [...(session.library?.pages.values() ?? [])].some(
    (p) => p.name !== page.name && isItem(p) && !!p.attachment && attachmentPath(p.name, p.attachment) === attachmentPath(page.name, page.attachment!),
  );

/**
 * The recording overwritten by its edit bounced (decision 075): its file the edit made into bytes at its own rate (or
 * `rate`) and `depth`, its recipe gone, its page otherwise as it was; one change in the history, the file's before kept,
 * so Undo brings it back (decision 062). Where an edit of it plays the same file, the bytes go to a file of their own
 * beside it, and that edit sounds as it did.
 */
export const overwriteFile = (page: ItemPage, recipe: Recipe, rate?: number, depth: Depth = 'float32') => {
  let after = () => {};
  return change(
    'Overwriting the file…',
    async () => {
      const source = await readBytes(session.store!, attachmentPath(page.name, page.attachment!));
      const info = readWavInfo(source);
      if ('problem' in info) throw new Error(info.problem);
      const to = rate ?? info.rate;
      const r = await bouncedThrough(source, recipe, to, depth);
      if ('problem' in r) throw new Error(r.problem);
      const hash = await pageHash(sha256, r.wav);
      const inFolder = (f: string) =>
        [...(session.library?.pages.values() ?? [])].some((p) => isItem(p) && !!p.attachment && attachmentPath(p.name, p.attachment) === attachmentPath(page.name, f));
      const file = shared(page) ? `${freeName(`${page.name.split('/').pop()}-edited`, (n) => inFolder(`${n}.wav`))}.wav` : undefined;
      const files = overwrittenPage(page, await text(page.name), { bytes: r.wav, hash, rate: to, frames: r.frames, bits: BITS[depth] }, file);
      if ('problem' in files) throw new Error(files.problem);
      after = () => {
        const peaks = peaksOfWav(r.wav);
        if (!('problem' in peaks)) void keepPeaks(session.store!, hash, peaks); // decision 030
      };
      const kept = file ? `; its edits still play the old file, so this is ${file}` : '';
      return { say: `${page.title}'s file is overwritten by the edit${r.clipped ? `, ${r.clipped} samples clipped` : ''}${kept}. Undo brings it back.`, write: files };
    },
    { made: () => after() },
  );
};
