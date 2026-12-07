// The library as one archive (cell-universe#104): exported here and taken in by the app at another address, such as
// the local stack's from GitHub Pages', whose browser storage isn't this one's (decision 060).
import { takeArchive, writeArchive, type LibraryFile } from '../core';
import { deflate, inflate } from '../web/codec';
import { FRESH_LIBRARY_PAGE, readBytes, walkFiles } from '../web/store';
import { keep } from './changes.svelte';
import { download } from './files';
import { session } from './session.svelte';

/** Every file of the library, those left in the backend's space fetched, downloaded as `library.zip`. */
export const exportLibrary = () =>
  session.task('Archiving the library…', async () => {
    const store = session.store;
    if (!store) return;
    const paths = new Set<string>(session.lazy.keys());
    await walkFiles(store.root, async (path) => void paths.add(path));
    const files: LibraryFile[] = [];
    for (const path of [...paths].sort()) files.push({ path, data: await readBytes(store, path) });
    const got = await writeArchive(files, deflate);
    if ('problem' in got) {
      session.problems = [`Not archived: ${got.problem}.`];
      return;
    }
    download(got.bytes, 'library.zip', 'application/zip');
    session.said = `Archived the library: ${files.length} files, ${(got.bytes.length / 1024 / 1024).toFixed(1)} MB, as library.zip.`;
  });

/** A library's archive taken in: what this library lacks written as one change with an Undo, what it has left and named. */
export const takeLibrary = (file: File) =>
  session.task('Taking the archive in…', async () => {
    const store = session.store;
    if (!store) return;
    const fresh = new TextEncoder().encode(FRESH_LIBRARY_PAGE);
    const got = await takeArchive(
      new Uint8Array(await file.arrayBuffer()),
      inflate,
      async (path) => readBytes(store, path).catch(() => null),
      (page) => page.length === fresh.length && page.every((b, i) => b === fresh[i]),
    );
    if ('problem' in got) {
      session.problems = [`${file.name}: ${got.problem}.`];
      return;
    }
    const left = got.same.length + got.differ.length;
    await keep({
      say: `Took ${got.write.length} file${got.write.length === 1 ? '' : 's'} in from ${file.name}${left ? `; ${left} left as this library has them` : ''}.`,
      write: got.write,
    });
    session.problems = [
      ...(got.differ.length ? [`Left as this library has them, though the archive's differ: ${got.differ.join(', ')}.`] : []),
      ...(got.skipped.length ? [`Passed over, no library's files: ${got.skipped.join(', ')}.`] : []),
    ];
  });
