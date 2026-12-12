// fixtures/vectors/rendition.json, from src/core/audio/vectors.ts: numbers generated, never typed; and fixtures/vectors/seed.json,
// the seed's files by their hashes. `npm run vectors` writes them (VECTORS=write); otherwise this fails when a file differs
// from what the code makes.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { vectors } from '../src/core/audio/vectors';
import { SEED_VERSION } from '../src/core/seed';
import { seedFilesOnce } from './seed-files';

const file = new URL('../fixtures/vectors/rendition.json', import.meta.url);
const sha256 = async (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

it('the rendition vectors are what the code makes', async () => {
  const text = JSON.stringify({ contract: 'rendition', version: 1, vectors: await vectors(sha256) }, null, 2) + '\n';
  if (process.env.VECTORS === 'write') writeFileSync(file, text);
  expect(readFileSync(file, 'utf8'), 'stale: run npm run vectors').toBe(text);
});

// fixtures/vectors/seed.json: every file of the seed by its hash, so the same bytes are made on every machine and a
// change to one is seen (decision 049); a change is a new SEED_VERSION.

const seedFile = new URL('../fixtures/vectors/seed.json', import.meta.url);

it('the seed is the bytes its vectors name, and a change to them a new version', async () => {
  const files = Object.fromEntries((await seedFilesOnce()).map((f) => [f.path, `sha256:${createHash('sha256').update(f.data).digest('hex')}`]));
  const text = JSON.stringify({ contract: 'seed', version: SEED_VERSION, files }, null, 2) + '\n';
  if (process.env.VECTORS === 'write') {
    const before = JSON.parse(readFileSync(seedFile, { encoding: 'utf8', flag: 'a+' }) || 'null') as { version: number; files: object } | null;
    if (before && before.version === SEED_VERSION && JSON.stringify(before.files) !== JSON.stringify(files))
      throw new Error(`the seed's files changed: bump SEED_VERSION from ${SEED_VERSION}`);
    writeFileSync(seedFile, text);
  }
  expect(readFileSync(seedFile, 'utf8'), 'stale: run npm run vectors').toBe(text);
});
