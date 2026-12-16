// The sync of microcell's manifests from its Pages (tools/microcell/manifests.ts), against a site held in memory.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FILE, fnv1a, render, summary, sync, type KeptFile } from './manifests';

const kept = JSON.parse(readFileSync(FILE, 'utf8')) as KeptFile;
const BASE = 'https://pages.test/firmware/';
const sha = (t: string): string => createHash('sha256').update(t, 'utf8').digest('hex');
const as = (text: string, version: string): string => text.replace(/"version":"[^"]*"/, `"version":"${version}"`);

/** A site whose `next` build carries these manifests, by device, each on the board kept. */
function site(version: string, texts: Record<string, string>, tamper?: string): Record<string, string> {
  const files: Record<string, string> = {};
  const targets = Object.entries(texts).map(([device, text]) => {
    const path = `${device}/${kept.manifests[device]!.board}/manifest.json`;
    files[`${BASE}next/${path}`] = device === tamper ? text + ' ' : text;
    return { device, board: kept.manifests[device]!.board, manifest: { hash: fnv1a(text), path, sha256: sha(text) }, files: [] };
  });
  files[`${BASE}index.json`] = JSON.stringify({ schema: 1, family: 'microcell', latest: null, releases: [], next: { version, path: 'next/release.json' } });
  files[`${BASE}next/release.json`] = JSON.stringify({ schema: 1, family: 'microcell', version, channel: 'next', commit: 'abcdef0123456789', date: '2026-12-16', targets });
  return files;
}
const getter = (files: Record<string, string>) => async (url: string) => {
  const f = files[url];
  if (f === undefined) throw new Error(`${url}: 404`);
  return f;
};

describe('microcell manifests from its Pages', () => {
  it('keeps the file as it writes it, each text by its hash', () => {
    expect(render(kept)).toBe(readFileSync(FILE, 'utf8'));
    for (const m of Object.values(kept.manifests)) expect(fnv1a(m.text)).toBe(m.hash);
  });

  it('leaves a manifest the same but for its version as it is', async () => {
    const v = '0.0.0-next.99';
    const texts = Object.fromEntries(Object.entries(kept.manifests).map(([d, m]) => [d, as(m.text, v)]));
    const { file, outcomes } = await sync(getter(site(v, texts)), kept, { base: BASE });
    expect(outcomes.map((o) => o.status)).toEqual(Object.keys(kept.manifests).map(() => 'same'));
    expect(file).toEqual(kept);
  });

  it('writes one whose controls or face changed, with the build that changed it', async () => {
    const v = '0.0.0-next.100';
    const fifth = as(kept.manifests.fifth!.text, v).replace('"label":"Tempo"', '"label":"BPM"');
    const { file, outcomes, read } = await sync(getter(site(v, { fifth })), kept, { base: BASE });
    expect(outcomes.find((o) => o.device === 'fifth')!.status).toBe('changed');
    expect(outcomes.find((o) => o.device === 'chipcell')!.status).toBe('missing');
    expect(file.manifests.fifth).toMatchObject({ version: v, commit: 'abcdef0', hash: fnv1a(fifth), text: fifth, board: 'tab5' });
    expect(file.manifests.chipcell).toEqual(kept.manifests.chipcell);
    expect(summary(read, outcomes)).toContain('**changed**: fifth');
  });

  it('refuses a manifest that is not the one release.json describes', async () => {
    const v = '0.0.0-next.101';
    const fifth = as(kept.manifests.fifth!.text, v).replace('"label":"Tempo"', '"label":"BPM"');
    const { file, outcomes } = await sync(getter(site(v, { fifth }, 'fifth')), kept, { base: BASE });
    expect(outcomes.find((o) => o.device === 'fifth')!.status).toBe('bad');
    expect(file.manifests.fifth).toEqual(kept.manifests.fifth);
  });
});
