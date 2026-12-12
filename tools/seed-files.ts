// The seed's files made once per test worker and shared by every test file that reads them (vitest's `isolate: false`
// keeps this module's cache across files): the seed takes about 0.6 s to make, and seven files made it seventeen times.
// Read only: a test that changes a file it is handed changes it for every other.
import { createHash } from 'node:crypto';
import type { LibraryFile } from '../src/core/format/names';
import { seedFiles } from '../src/core/seed';

export const sha256 = async (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

let made: Promise<LibraryFile[]> | undefined;

/** The seed's files, as `seedFiles(sha256)` makes them, made at most once. */
export const seedFilesOnce = (): Promise<LibraryFile[]> => (made ??= seedFiles(sha256));
