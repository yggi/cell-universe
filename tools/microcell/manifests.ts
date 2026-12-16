// microcell's manifests, kept in src/core/devices/microcell/manifests.json, from what its CI publishes on its Pages
// (yggi/microcell tools/release/release.py `site`): the index names the latest build of main (`next`) and each release;
// a release.json names, for every device on every board, its manifest's path, size, SHA-256 and FNV-1a hash.
//
//   node tools/microcell/manifests.ts [--base <url or folder>] [--release <version>] [--check] [--summary <file>]
//
// Reads `next` (or the release named), and for each device kept, its board's manifest. A manifest that differs from the
// one kept in anything but its version is written, with the build's version and commit; one the same but for its version
// is left as it is, so a build of main that changed no control or face changes nothing here. Every manifest read is
// checked against release.json's SHA-256 and its own hash. --check writes nothing and exits 1 when one would change
// (2 when one can't be read). --summary writes the changes as markdown (the workflow's pull request body). Node alone:
// run as it is by Node's type stripping, imported by its test.
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const PAGES = 'https://yggi.github.io/microcell/firmware/';
export const FILE = join(import.meta.dirname, '../../src/core/devices/microcell/manifests.json');

export interface Kept {
  board: string;
  version: string;
  commit: string;
  hash: string;
  seen: string;
  text: string;
}
export interface KeptFile {
  manifests: Record<string, Kept>;
}

/** What one read of the Pages found, a device at a time. */
export interface Outcome {
  device: string;
  status: 'changed' | 'same' | 'missing' | 'bad';
  note: string;
}

/** Reads a path under the base: text, as the Pages serve it. */
export type Get = (url: string) => Promise<string>;

export const fnv1a = (text: string): string => {
  let h = 0x811c9dc5;
  for (const b of Buffer.from(text, 'utf8')) {
    h ^= b;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
};

/** The text with its version left out: what a build of another version of the same table shares with it. */
const unversioned = (text: string): string => text.replace(/"version":"[^"]*"/, '"version":""');

const versionOf = (text: string): string => /"version":"([^"]*)"/.exec(text)?.[1] ?? '';

const joinUrl = (at: string, path: string): string => (/^[a-z]+:\/\//i.test(path) ? path : at.slice(0, at.lastIndexOf('/') + 1) + path.replace(/^\.\//, ''));

interface Index {
  schema: number;
  releases: { version: string; path: string }[];
  next?: { version: string; path: string };
}
interface ReleaseTarget {
  device: string;
  board: string;
  manifest?: { hash: string; path: string; sha256: string };
}
interface Release {
  schema: number;
  version: string;
  commit: string;
  targets: ReleaseTarget[];
}

/** Reads the Pages and works out the kept file anew; `kept` is not changed. */
export async function sync(get: Get, kept: KeptFile, options: { base?: string; release?: string } = {}): Promise<{ file: KeptFile; outcomes: Outcome[]; read: string }> {
  const base = options.base ?? PAGES;
  const index = JSON.parse(await get(joinUrl(base, 'index.json'))) as Index;
  if (index.schema !== 1) throw new Error(`its index is schema ${String(index.schema)}: this tool reads 1`);
  const entry = options.release ? index.releases.find((r) => r.version === options.release) : (index.next ?? index.releases[0]);
  if (!entry) throw new Error(options.release ? `no release ${options.release} in its index` : 'its index names no build');
  const at = joinUrl(base, entry.path);
  const release = JSON.parse(await get(at)) as Release;
  if (release.schema !== 1) throw new Error(`${at} is schema ${String(release.schema)}: this tool reads 1`);

  const manifests: Record<string, Kept> = {};
  const outcomes: Outcome[] = [];
  for (const [device, was] of Object.entries(kept.manifests)) {
    manifests[device] = was;
    const t = release.targets.find((x) => x.device === device && x.board === was.board);
    if (!t?.manifest) {
      outcomes.push({ device, status: 'missing', note: `no manifest for ${device} on ${was.board} in ${release.version}` });
      continue;
    }
    const url = joinUrl(at, t.manifest.path);
    const text = await get(url);
    const sha = createHash('sha256').update(text, 'utf8').digest('hex');
    if (sha !== t.manifest.sha256 || fnv1a(text) !== t.manifest.hash || versionOf(text) !== release.version) {
      outcomes.push({ device, status: 'bad', note: `${url} is not the manifest release.json describes (its SHA-256, hash or version differ)` });
      continue;
    }
    if (unversioned(text) === unversioned(was.text)) {
      outcomes.push({ device, status: 'same', note: `${device}: the same controls and face as kept (${was.version} @ ${was.commit})` });
      continue;
    }
    const commit = release.commit.slice(0, 7);
    manifests[device] = { board: was.board, version: release.version, commit, hash: t.manifest.hash, seen: `${url}, built from yggi/microcell @ ${commit}`, text };
    outcomes.push({ device, status: 'changed', note: `${device}: ${was.version} @ ${was.commit} (${was.hash}) → ${release.version} @ ${commit} (${t.manifest.hash})` });
  }
  return { file: { manifests }, outcomes, read: `${at} (${release.version}, yggi/microcell @ ${release.commit.slice(0, 7)})` };
}

/** The file as it is written: JSON, two spaces, a newline at its end (Prettier's way with it). */
export const render = (file: KeptFile): string => JSON.stringify(file, null, 2) + '\n';

/** Markdown for a pull request: what was read, what changed, what could not be read. */
export function summary(read: string, outcomes: readonly Outcome[]): string {
  const lines = [`Read ${read}.`, ''];
  for (const o of outcomes) lines.push(`- ${o.status === 'changed' ? '**changed**' : o.status}: ${o.note}`);
  return lines.join('\n') + '\n';
}

async function main(argv: string[]): Promise<number> {
  const arg = (name: string): string | undefined => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const base = arg('--base') ?? PAGES;
  const get: Get = /^[a-z]+:\/\//i.test(base)
    ? async (url) => {
        const r = await fetch(url, { cache: 'no-store' });
        if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
        return r.text();
      }
    : (url) => readFile(url, 'utf8');
  const kept = JSON.parse(await readFile(FILE, 'utf8')) as KeptFile;
  const { file, outcomes, read } = await sync(get, kept, { base: /^[a-z]+:\/\//i.test(base) || base.endsWith('/') ? base : base + '/', release: arg('--release') });
  const text = summary(read, outcomes);
  process.stdout.write(text);
  const summaryFile = arg('--summary');
  if (summaryFile) await writeFile(summaryFile, text);
  const changed = outcomes.some((o) => o.status === 'changed');
  if (argv.includes('--check')) return outcomes.some((o) => o.status === 'bad') ? 2 : changed ? 1 : 0;
  if (changed) await writeFile(FILE, render(file));
  return outcomes.some((o) => o.status === 'bad') ? 2 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e: unknown) => {
      process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
      process.exit(2);
    },
  );
}
