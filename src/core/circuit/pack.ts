/**
 * A Circuit Tracks pack, `.circuittrackspack`: a zip of `index.json`, `projects/project_N.ncs`, `samples/sample_N.wav`
 * and `patches/patch_N.syx`, N from 0. `index.json` is `{name, color, product: "circuit-tracks", version: "2.0",
 * projects[64], samples[64], patches[128]}`, each entry `{name, url}`, its place the slot; an empty slot is still listed
 * (projects and samples named "", patches "Initial Patch") and has no file. No checksum or manifest hash.
 * Facts read in spiffomatic64/circuit-tracks-to-og `src/circuitpack_convert/archive.py` @ 14290fa (MIT),
 * Ondrysak/ncstool `ncs_tool/src/pack.rs` @ 8d70299, and GuinanNo1/RosettaGM `circuitgm/docs/circuit-tracks-file-formats.md`
 * and `tools/make_pack.py` @ 7a0edce (said to have loaded on hardware); no code lifted. Samples are 48 kHz mono 16-bit
 * (Novation's Components guide); a project is 160,780 bytes and plays the pack's patches and samples by slot.
 */

import { embed, isItem, linked, linkTo, type ItemPage, type LibraryPage } from '../format/library';
import { writePage } from '../format/page';
import type { YamlValue } from '../format/yaml';
import { readWavInfo } from '../wav';
import { readZip, writeZip, type Deflate, type Inflate, type ZipEntry } from '../zip';
import { CIRCUIT_ENGINE, readPatchSysex, patchSysex, type CircuitPatch } from '../engines/circuit';
import { folderOf, freeName, slug, pageHash, type LibraryFile, type Sha256 } from '../format/names';

export const SLOTS = { projects: 64, samples: 64, patches: 128 } as const;
export const PRODUCT = 'circuit-tracks';
/** A Circuit Tracks project's format, its page a bundle with the project's layout. */
export const PROJECT_FORMAT = 'circuit-tracks-ncs';

/** Whether a page is a Circuit Tracks patch: an instrument of the Circuit engine kept as SysEx. */
export const isCircuitPatch = (p: LibraryPage): p is ItemPage => isItem(p) && p.engine === CIRCUIT_ENGINE && p.format === 'syx';
export const VERSION = '2.0';
export const SAMPLE_RATE = 48000;
export const PROJECT_BYTES = 160780;
/** Sample time a pack holds, as RosettaGM's notes record it (a claim, not measured here): warned past, never refused. */
export const SAMPLE_SECONDS = 196.6;

/** What a pack's sample time says when it is over what a pack holds: one warning, or none. */
export const sampleTimeWarnings = (seconds: number): string[] =>
  seconds > SAMPLE_SECONDS ? [`${seconds.toFixed(1)} s of samples; a pack is said to hold ${SAMPLE_SECONDS} s`] : [];

export interface PackSample {
  readonly name: string;
  readonly wav: Uint8Array;
}
export interface PackProject {
  readonly name: string;
  readonly ncs: Uint8Array;
}

/** A pack read: its name and colour, and each slot's contents or `null`. */
export interface Pack {
  readonly name: string;
  readonly color: string;
  readonly samples: readonly (PackSample | null)[];
  readonly patches: readonly (CircuitPatch | null)[];
  readonly projects: readonly (PackProject | null)[];
  /** What is odd but readable: a version not 2.0, a file no slot names, a project of another size. */
  readonly warnings: readonly string[];
}

type Entry = { readonly name?: unknown; readonly url?: unknown };

/** A pack's archive read into its slots, or why it isn't a pack this reads. */
export async function readPack(bytes: Uint8Array, inflate: Inflate): Promise<Pack | { readonly problems: readonly string[] }> {
  const zip = await readZip(bytes, inflate);
  if ('problem' in zip) return { problems: [zip.problem] };
  const files = new Map(zip.entries.filter((e) => !e.name.endsWith('/')).map((e) => [e.name, e.data]));
  const indexBytes = files.get('index.json');
  if (!indexBytes) return { problems: ['no index.json: not a Circuit Tracks pack'] };
  let index: { [key: string]: unknown };
  try {
    index = JSON.parse(new TextDecoder().decode(indexBytes)) as { [key: string]: unknown };
  } catch {
    return { problems: ['index.json is not JSON'] };
  }
  const problems: string[] = [];
  const warnings: string[] = [];
  if (index.product !== PRODUCT) problems.push(`index.json's product is ${JSON.stringify(index.product)}, not "${PRODUCT}"`);
  if (index.version !== VERSION) warnings.push(`index.json's version is ${JSON.stringify(index.version)}; this reads ${VERSION}`);
  const used = new Set<string>(['index.json']);

  const slots = <T>(what: keyof typeof SLOTS, read: (data: Uint8Array, name: string, slot: number) => T | { problem: string }): (T | null)[] => {
    const list = index[what];
    if (!Array.isArray(list) || list.length !== SLOTS[what]) {
      problems.push(`index.json's ${what} is not a list of ${SLOTS[what]}`);
      return [];
    }
    return (list as Entry[]).map((entry, slot) => {
      const url = typeof entry?.url === 'string' ? entry.url : undefined;
      const data = url !== undefined ? files.get(url) : undefined;
      if (!url || !data) return null;
      used.add(url);
      const got = read(data, typeof entry.name === 'string' ? entry.name : '', slot);
      if (typeof got === 'object' && got !== null && 'problem' in got) {
        problems.push(`${what} slot ${slot} (${url}): ${(got as { problem: string }).problem}`);
        return null;
      }
      return got as T;
    });
  };

  const samples = slots<PackSample>('samples', (wav, name) => {
    const info = readWavInfo(wav);
    if ('problem' in info) return info;
    if (info.rate !== SAMPLE_RATE || info.channels !== 1 || info.bits !== 16)
      warnings.push(`sample "${name}": ${info.rate} Hz, ${info.channels} channels, ${info.bits} bits; a pack's are 48 kHz mono 16-bit`);
    return { name, wav };
  });
  const patches = slots<CircuitPatch>('patches', (syx) => readPatchSysex(syx));
  const projects = slots<PackProject>('projects', (ncs, name, slot) => {
    if (ncs.length !== PROJECT_BYTES) warnings.push(`project ${slot}: ${ncs.length} bytes, not ${PROJECT_BYTES}`);
    return { name, ncs };
  });
  for (const f of files.keys()) if (!used.has(f)) warnings.push(`${f}: in the archive, named by no slot`);
  if (problems.length) return { problems };
  return { name: typeof index.name === 'string' ? index.name : '', color: typeof index.color === 'string' ? index.color : '', samples, patches, projects, warnings };
}

/** What a pack is built from: up to 64 samples, 128 patches and 64 projects, each slot's contents or `null`. */
export interface PackSpec {
  readonly name: string;
  readonly color?: string;
  readonly samples?: readonly (PackSample | null)[];
  /** A patch's 340 bytes. */
  readonly patches?: readonly (Uint8Array | null)[];
  readonly projects?: readonly (PackProject | null)[];
}

/** A pack's archive, as Components writes one: every slot listed, files for the used ones, patches in the 350-byte form. */
export async function writePack(
  spec: PackSpec,
  deflate: Deflate,
): Promise<{ readonly bytes: Uint8Array; readonly warnings: readonly string[] } | { readonly problems: readonly string[] }> {
  const problems: string[] = [];
  const warnings: string[] = [];
  const samples = spec.samples ?? [];
  const patches = spec.patches ?? [];
  const projects = spec.projects ?? [];
  for (const [what, list] of [
    ['samples', samples],
    ['patches', patches],
    ['projects', projects],
  ] as const)
    if (list.length > SLOTS[what]) problems.push(`${list.length} ${what}: a pack holds ${SLOTS[what]}`);

  let seconds = 0;
  samples.forEach((s, i) => {
    if (!s) return;
    const info = readWavInfo(s.wav);
    if ('problem' in info) problems.push(`sample ${i} "${s.name}": ${info.problem}`);
    else if (info.encoding !== 1 || info.rate !== SAMPLE_RATE || info.channels !== 1 || info.bits !== 16)
      problems.push(`sample ${i} "${s.name}": ${info.rate} Hz, ${info.channels} channels, ${info.bits} bits; a pack takes 48 kHz mono 16-bit PCM (make a rendition first)`);
    else seconds += info.frames / SAMPLE_RATE;
  });
  warnings.push(...sampleTimeWarnings(seconds));
  const patchNames = patches.map((p, i) => {
    if (!p) return 'Initial Patch';
    const read = readPatchSysex(patchSysex(p));
    if ('problem' in read) {
      problems.push(`patch ${i}: ${read.problem}`);
      return '';
    }
    return read.name;
  });
  projects.forEach((p, i) => {
    if (p && p.ncs.length !== PROJECT_BYTES) problems.push(`project ${i} "${p.name}": ${p.ncs.length} bytes, not ${PROJECT_BYTES}`);
  });
  if (problems.length) return { problems };

  const url = { projects: (i: number) => `projects/project_${i}.ncs`, samples: (i: number) => `samples/sample_${i}.wav`, patches: (i: number) => `patches/patch_${i}.syx` };
  const range = (n: number) => Array.from({ length: n }, (_, i) => i);
  const index = {
    name: spec.name,
    color: spec.color ?? 'blue',
    product: PRODUCT,
    version: VERSION,
    projects: range(SLOTS.projects).map((i) => ({ name: projects[i]?.name ?? '', url: url.projects(i) })),
    samples: range(SLOTS.samples).map((i) => ({ name: samples[i]?.name ?? '', url: url.samples(i) })),
    patches: range(SLOTS.patches).map((i) => ({ name: patchNames[i] ?? 'Initial Patch', url: url.patches(i) })),
  };
  const enc = new TextEncoder();
  const entries: ZipEntry[] = [
    { name: 'index.json', data: enc.encode(JSON.stringify(index, null, 2)) },
    { name: 'projects/', data: new Uint8Array() },
    { name: 'samples/', data: new Uint8Array() },
    { name: 'patches/', data: new Uint8Array() },
  ];
  projects.forEach((p, i) => p && entries.push({ name: url.projects(i), data: p.ncs }));
  samples.forEach((s, i) => s && entries.push({ name: url.samples(i), data: s.wav }));
  patches.forEach((p, i) => p && entries.push({ name: url.patches(i), data: patchSysex(p) }));
  return { bytes: await writeZip(entries, deflate), warnings };
}

/** A file to write into the library: a page's text or an attachment's bytes, by its path from the library's root. */

/** What a pack's slots hold, by kind: a slot's place in its pack, and what was read from it. */
type PackPiece =
  | { readonly what: 'samples'; readonly slot: number; readonly of: PackSample }
  | { readonly what: 'patches'; readonly slot: number; readonly of: CircuitPatch }
  | { readonly what: 'projects'; readonly slot: number; readonly of: PackProject };

const padded = (n: number, width: number) => String(n).padStart(width, '0');
const ONE = { samples: 'Sample', patches: 'Patch', projects: 'Project' } as const;

/**
 * One slot of a pack as a page beside its file: a sample a recording, a patch an instrument of the Circuit engine, a
 * project a bundle whose `.ncs` plays with its pack. `dir` is its folder past its kind's (`recordings/<dir>`), `source` and
 * `from` where it came from, as frontmatter and as words.
 */
export async function piecePage(
  piece: PackPiece,
  options: {
    readonly dir: string;
    readonly sha256: Sha256;
    readonly added?: string;
    readonly source: string;
    readonly from: string;
    readonly taken?: (name: string) => boolean;
  },
): Promise<{ readonly name: string; readonly files: readonly LibraryFile[] }> {
  const { what, slot } = piece;
  const named = piece.of.name;
  const title = named || `${ONE[what]} ${slot + 1}`;
  const [folder, ext, data] =
    what === 'samples'
      ? (['recordings', 'wav', piece.of.wav] as const)
      : what === 'patches'
        ? (['instruments', 'syx', patchSysex(piece.of.body)] as const)
        : (['projects', 'ncs', piece.of.ncs] as const);
  const stem = `${folder}/${options.dir}/${padded(slot, what === 'patches' ? 3 : 2)}-${slug(named, ONE[what].toLowerCase())}`;
  const name = options.taken ? freeName(stem, options.taken) : stem;
  const attachment = `${name.slice(name.lastIndexOf('/') + 1)}.${ext}`;
  const hash = await pageHash(options.sha256, data);
  const common: { [key: string]: YamlValue } = { title, tags: ['circuit-tracks'], ...(options.added ? { added: options.added } : {}), source: options.source };
  const at = `slot ${slot} of ${options.from}`;
  let frontmatter: { [key: string]: YamlValue };
  let body: string;
  if (piece.what === 'samples') {
    const info = readWavInfo(piece.of.wav);
    const audio: { [key: string]: YamlValue } = 'problem' in info ? {} : { rate: info.rate, channels: info.channels, bits: info.bits, frames: info.frames };
    frontmatter = { kind: 'recording', ...common, format: 'wav', attachment, hash, ...audio };
    body = `${embed(title, attachment)}\n\nSample ${at}.\n`;
  } else if (piece.what === 'patches') {
    frontmatter = { kind: 'instrument', ...common, engine: CIRCUIT_ENGINE, format: 'syx', attachment, hash, category: piece.of.category, genre: piece.of.genre };
    body = `Patch ${at}, as a 350-byte Replace Current Patch message.\n`;
  } else {
    frontmatter = { kind: 'bundle', ...common, layout: 'circuit-tracks/project', format: PROJECT_FORMAT, attachment, hash };
    body = `Project ${at}: it plays the pack's patches and samples by their slots.\n`;
  }
  return {
    name,
    files: [
      { path: `${folderOf(name)}${attachment}`, data },
      { path: `${name}.md`, data: writePage({ frontmatter, body }) },
    ],
  };
}

/**
 * A pack as pages of the library (docs/format.md, decision 012): a recording per sample, an instrument per patch (engine
 * `circuit`), a bundle per project (layout `circuit-tracks/project`, its `.ncs` attached, played with its pack), each beside
 * its file, and a bundle for the pack (layout `circuit-tracks/pack`) holding them in their slots. `sha256` gives a file's hex digest.
 */
export async function packPages(
  pack: Pack,
  options: { readonly slug: string; readonly sha256: Sha256; readonly added?: string; readonly source?: string },
): Promise<readonly LibraryFile[]> {
  const out: LibraryFile[] = [];
  const set = `packs/${options.slug}`;
  const each = async (what: PackPiece['what'], of: readonly (PackPiece['of'] | null)[]): Promise<(string | null)[]> => {
    const names: (string | null)[] = [];
    for (const [slot, x] of of.entries()) {
      if (!x) {
        names.push(null);
        continue;
      }
      const made = await piecePage({ what, slot, of: x } as PackPiece, {
        dir: options.slug,
        sha256: options.sha256,
        ...(options.added ? { added: options.added } : {}),
        source: linkTo(set),
        from: `the pack [[${set}]]`,
      });
      out.push(...made.files);
      names.push(made.name);
    }
    return names;
  };
  const samples = await each('samples', pack.samples);
  const patches = await each('patches', pack.patches);
  const projects = await each('projects', pack.projects);
  const frontmatter: { [key: string]: YamlValue } = {
    kind: 'bundle',
    title: pack.name || options.slug,
    tags: ['circuit-tracks', 'pack'],
    ...(options.added ? { added: options.added } : {}),
    ...(options.source ? { source: options.source } : {}),
    layout: 'circuit-tracks/pack',
    color: pack.color,
    slots: { samples: samples.map(linked), patches: patches.map(linked), projects: projects.map(linked) },
  };
  const counted = (l: readonly (string | null)[]) => l.filter(Boolean).length;
  out.push({
    path: `${set}.md`,
    data: writePage({ frontmatter, body: `A Circuit Tracks pack: ${counted(samples)} samples, ${counted(patches)} patches, ${counted(projects)} projects, each in its slot.\n` }),
  });
  return out;
}
