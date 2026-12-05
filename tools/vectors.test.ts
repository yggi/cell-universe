// fixtures/vectors/rendition.json, from src/core/audio/vectors.ts: numbers generated, never typed. `npm run vectors`
// writes it (VECTORS=write); otherwise this fails when the file differs from what the code makes.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { vectors } from '../src/core/audio/vectors';

const file = new URL('../fixtures/vectors/rendition.json', import.meta.url);
const sha256 = async (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

it('the rendition vectors are what the code makes', async () => {
  const text = JSON.stringify({ contract: 'rendition', version: 1, vectors: await vectors(sha256) }, null, 2) + '\n';
  if (process.env.VECTORS === 'write') writeFileSync(file, text);
  expect(readFileSync(file, 'utf8'), 'stale: run npm run vectors').toBe(text);
});
