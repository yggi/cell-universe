/**
 * The packs of a Circuit taken from it and put on it over USB (decision 225), by the file protocol (`files.ts`) a Circuit
 * Tracks and a Circuit Rhythm share: what a pack holds listed, files read, and files put, erased and named, each kept
 * before it is gone. The order of files is Circuit Hacks' (Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982, MIT):
 * a new pack begins with its meta file, a file is renamed once written, a pack last. Not yet run on the owner's unit.
 *
 * - Packs 1 to 31 are the card's folders `00_…` to `30_…`; pack 0 is the device's own memory, into which a project alone
 *   is put, as Components was recorded doing; Circuit Hacks writes nothing there.
 * - Where the loaded pack changes, the device loads it again as the session closes: what was not saved of its project is lost.
 */
import type { Held, Link } from '../devices/driver';
import { readWavInfo } from '../wav';
import { PROJECT_FORMAT } from './pack';
import type { CircuitModel } from './family';
import { crc32, crcText, FILE_TYPE, NAME_MAX, type CircuitFiles, type FileType } from './files';

/** The kinds of file a pack holds, as its slots are addressed: `packs/03/projects/08`. */
export const PACK_PARTS = {
  projects: { type: FILE_TYPE.project, ext: 'ncs', unnamed: 'SESSION', one: 'project' },
  banks: { type: FILE_TYPE.patches, ext: 'cpb', unnamed: 'PATCHBANK', one: 'patch bank' },
  samples: { type: FILE_TYPE.sample, ext: 'wav', unnamed: 'PCM', one: 'sample' },
  effects: { type: FILE_TYPE.effects, ext: 'bin', unnamed: '', one: 'effects file' },
  meta: { type: FILE_TYPE.meta, ext: 'ncm', unnamed: 'META', one: 'pack settings file' },
} as const satisfies Record<string, { type: FileType; ext: string; unnamed: string; one: string }>;
export type PackPart = keyof typeof PACK_PARTS;
const PARTS = Object.keys(PACK_PARTS) as PackPart[];

const two = (n: number) => String(n).padStart(2, '0');

/** A file's place on the device: its pack, what it is, and its number from 0. */
export interface PackPlace {
  readonly pack: number;
  readonly part: PackPart;
  readonly n: number;
}

/** A place as a snapshot names it, its number from 1 as the device's pads are counted. */
export const packSlot = (p: PackPlace): string => `packs/${two(p.pack)}/${p.part}/${two(p.n + 1)}`;
export const isPackSlot = (slot: string): boolean => slot.startsWith('packs/');

/** The place a snapshot's slot names, or null where it is none of a pack's. */
export function packPlace(slot: string): PackPlace | null {
  const m = /^packs\/(\d+)\/([a-z]+)\/(\d+)$/.exec(slot);
  return m && m[2]! in PACK_PARTS ? { pack: Number(m[1]), part: m[2] as PackPart, n: Number(m[3]) - 1 } : null;
}

/** A file's name past its number and without its ending: `07_Kick.wav` → `Kick`; empty where the device named it itself. */
export function fileLabel(part: PackPart, file: string): string {
  const name = file.replace(/^\d+_/, '').replace(/\.[^.]*$/, '');
  return name.toUpperCase() === PACK_PARTS[part].unnamed ? '' : name;
}
/** A pack's name past its number. */
export const packLabel = (folder: string): string => folder.replace(/^\d+_/, '');

/** Text as a name the device takes: printable ASCII a FAT card takes, no space or dot at its ends, `most` characters. */
const safe = (text: string, most: number): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^ -~]|[\\/:*?"<>|]/g, '_')
    .slice(0, most)
    .replace(/^[\s.]+|[\s.]+$/g, '');

/** A file's whole name for its slot, its label cut to what the device's 31 characters leave. */
export function fileNameOf(part: PackPart, n: number, label: string): string {
  const { ext, unnamed } = PACK_PARTS[part];
  const [prefix, ending] = [`${two(n)}_`, `.${ext}`];
  return `${prefix}${safe(label, NAME_MAX - prefix.length - ending.length) || unnamed || 'FILE'}${ending}`;
}
/** A pack's whole name, its folder's on the card: pack 3 is `02_…`. */
export const packNameOf = (pack: number, label: string): string => `${two(pack - 1)}_${safe(label, NAME_MAX - 4) || 'PACK'}`;

export interface PackFile {
  readonly n: number;
  /** Its name on the device, whole. */
  readonly file: string;
  readonly label: string;
}

/** What a pack holds, by kind: its files' numbers and names. */
export interface PackIndex {
  readonly pack: number;
  readonly files: Readonly<Record<PackPart, readonly PackFile[]>>;
}

/** What `pack` holds, listed within an open session; or why not. */
export async function readPackIndex(link: Link, files: CircuitFiles, pack: number): Promise<PackIndex | string> {
  const out = {} as Record<PackPart, readonly PackFile[]>;
  for (const part of PARTS) {
    const got = await files.listFiles(link, PACK_PARTS[part].type, pack);
    // (its settings and its effects are not every pack's: a refusal to list them is none of them)
    if (typeof got === 'string' && part !== 'effects' && part !== 'meta') return got;
    out[part] = typeof got === 'string' ? [] : got.map((f) => ({ n: f.slot, file: f.name, label: fileLabel(part, f.name) }));
  }
  return { pack, files: out };
}

/** A pack's file as the library keeps it: a sample a recording, anything else data, its slot its place. */
export function heldOf(place: PackPlace, file: string, bytes: Uint8Array): Held {
  const { ext, one } = PACK_PARTS[place.part];
  const base = { slot: packSlot(place), name: fileLabel(place.part, file) || `${one[0]!.toUpperCase()}${one.slice(1)} ${place.n + 1}`, ext, bytes };
  if (place.part === 'samples') {
    const wav = readWavInfo(bytes);
    if (!('problem' in wav)) return { ...base, kind: 'recording', format: 'wav', audio: { rate: wav.rate, channels: wav.channels, bits: wav.bits, frames: wav.frames } };
  }
  return { ...base, kind: 'data', format: place.part === 'projects' ? PROJECT_FORMAT : `circuit-${ext}` };
}

/** A session open for the time `run` takes, and closed however it ends; one found open is another's, and nothing is done in it. */
export async function inSession<T>(link: Link, files: CircuitFiles, run: () => Promise<T>, warn: (problem: string) => void = () => {}): Promise<T | string> {
  if (!link.gather) return 'this connection cannot hear the file protocol';
  const opened = await files.openSession(link);
  if (!opened.ok) return opened.problem;
  if (opened.adopted) return OPEN_ELSEWHERE;
  try {
    return await run();
  } finally {
    const closed = await files.closeSession(link);
    if (closed) warn(`${closed}: its panel may stay locked until it is switched off and on`);
  }
}
/** What is said where a session is open already: Components', or one of this app's cut off. */
export const OPEN_ELSEWHERE = 'a file session is open on it already, Novation Components’ or one that was cut off';

/** A session left open closed: asked for first, since closing none harms the project it plays. Whether one was. */
export async function endSession(link: Link, files: CircuitFiles): Promise<boolean | string> {
  if (!(await files.sessionOpen(link))) return false;
  return (await files.closeSession(link)) ?? true;
}

/** A file to be in a place, its bytes or null for none, and its whole name. */
export interface Wanted {
  readonly part: PackPart;
  readonly n: number;
  readonly file: string;
  readonly bytes: Uint8Array | null;
}

/** A place as it was before it was changed: null where it held nothing. */
export interface Was {
  readonly part: PackPart;
  readonly n: number;
  readonly file: string;
  readonly bytes: Uint8Array | null;
}

/** What putting files came to: the places changed and what each held, those that were so already, the pack's name before. */
export interface Put {
  readonly changed: readonly Was[];
  readonly same: number;
  readonly named?: string;
  /** Whether the pack was made by it. */
  readonly made: boolean;
  readonly problem?: string;
}

export interface PutOptions {
  /** The pack's whole name to be. */
  readonly name?: string;
  /** What will be overwritten or erased, handed over before anything is: nothing is written unless it returns. */
  readonly keep: (was: readonly Was[]) => Promise<void>;
  readonly onProgress?: (doing: 'comparing' | 'writing', done: number, total: number, what: string) => void;
}

/** Why a file can't go where it is wanted, in words, or null: found before anything is sent. */
export function putProblem(model: CircuitModel, pack: number, w: Pick<Wanted, 'part' | 'n' | 'file' | 'bytes'>): string | null {
  const most = { projects: model.slots.projects, samples: model.slots.samples, banks: model.slots.patches / 8, effects: 64, meta: 1 }[w.part];
  if (w.n < 0 || w.n >= most) return `a pack of a ${model.label} has ${most} ${w.part}`;
  if (pack < 0 || pack > 31) return `its packs are 1 to 31`;
  if (pack === 0 && w.part !== 'projects') return 'only a project is put in its internal memory';
  if (w.part === 'projects' && w.bytes) {
    const head = String.fromCharCode(...w.bytes.subarray(0, 4));
    if (w.bytes.length < model.project.bytes || !model.project.heads.includes(head)) return `${w.file} is no project of a ${model.label}`;
  }
  if (w.part === 'samples' && w.bytes) {
    const wav = readWavInfo(w.bytes);
    if ('problem' in wav) return `${w.file}: ${wav.problem}`;
    if (wav.encoding !== 1 || wav.rate !== 48000 || wav.channels !== 1 || wav.bits !== 16) return `${w.file}: a sample is 48 kHz, mono, 16-bit`;
  }
  return w.file.length > NAME_MAX || !/^[ -~]+$/.test(w.file) ? `${w.file}: a name is ${NAME_MAX} plain characters at most` : null;
}

/**
 * Files put in a pack within an open session, a place wanted empty erased: what stands there already is left, what
 * differs is read and kept (`keep`) before the first write, and each is checked by the CRC-32 the device gives of it once
 * it is written. It stops at the first that fails, and that one's place is given back what it held.
 */
export async function putFiles(link: Link, files: CircuitFiles, model: CircuitModel, pack: number, wanted: readonly Wanted[], options: PutOptions): Promise<Put | string> {
  for (const w of wanted) {
    const why = putProblem(model, pack, w);
    if (why) return why;
  }
  const packs = await files.listPacks(link);
  if (typeof packs === 'string') return packs;
  const there = packs.find((p) => p.pack === pack);
  const making = !there && pack > 0;
  const index = making ? null : await readPackIndex(link, files, pack);
  if (typeof index === 'string') return index;
  const at = (part: PackPart, n: number) => index?.files[part].find((f) => f.n === n);

  // what differs, and what it holds now
  const todo: { w: Wanted; was: Was; rename: boolean }[] = [];
  let same = 0;
  for (const [i, w] of wanted.entries()) {
    options.onProgress?.('comparing', i, wanted.length, w.file);
    const { type } = PACK_PARTS[w.part];
    const now = at(w.part, w.n);
    if (!now) {
      if (w.bytes) todo.push({ w, was: { part: w.part, n: w.n, file: w.file, bytes: null }, rename: false });
      else same++;
      continue;
    }
    const size = w.bytes ? await files.fileSize(link, type, pack, w.n) : -1;
    const alike = !!w.bytes && size === w.bytes.length && (await files.fileCrc(link, type, pack, w.n)) === crc32(w.bytes);
    if (alike && now.file === w.file) {
      same++;
      continue;
    }
    const bytes = await files.readFile(link, type, pack, w.n);
    if (typeof bytes === 'string') return `${now.file} could not be read to be kept (${bytes}), so nothing was written`;
    todo.push({ w, was: { part: w.part, n: w.n, file: now.file, bytes }, rename: alike });
  }
  const lost = todo.filter((t) => t.was.bytes).map((t) => t.was);
  if (lost.length) await options.keep(lost);

  const put = async (w: Wanted): Promise<string | null> => {
    const { type, unnamed, ext } = PACK_PARTS[w.part];
    if (!w.bytes) return files.eraseFile(link, type, pack, w.n);
    const why = await files.writeFile(link, type, pack, w.n, w.bytes);
    if (why) return why;
    if (w.file !== `${two(w.n)}_${unnamed}.${ext}`) {
      const named = await files.renameFile(link, type, pack, w.n, w.file);
      if (named) return named;
    }
    const crc = await files.fileCrc(link, type, pack, w.n);
    return crc === crc32(w.bytes) ? null : `it reads back otherwise (${typeof crc === 'string' ? crc : crcText(crc)})`;
  };

  const changed: Was[] = [];
  const done = (more: Partial<Put> = {}): Put => ({ changed, same, made: making, ...more });
  // over USB it is the meta file's write that makes a pack
  if (making && !todo.some((t) => t.w.part === 'meta')) {
    const why = await files.writeFile(link, FILE_TYPE.meta, pack, 0, Uint8Array.of(0, 7));
    if (why) return `pack ${pack} could not be made: ${why}`;
  }
  const order = making ? [...todo].sort((a, b) => Number(b.w.part === 'meta') - Number(a.w.part === 'meta')) : todo;
  for (const [i, { w, was, rename }] of order.entries()) {
    options.onProgress?.('writing', i, todo.length, w.file);
    const why = rename ? await files.renameFile(link, PACK_PARTS[w.part].type, pack, w.n, w.file) : await put(w);
    if (!why) {
      changed.push(was);
      continue;
    }
    // (one that held nothing is emptied of what was begun, and an answer that there is none is as good)
    const back = rename ? null : was.bytes ? await put(was) : (await files.eraseFile(link, PACK_PARTS[w.part].type, pack, w.n), null);
    return done({ problem: `${w.file} was not written: ${why}${back ? `; what was there could not be put back (${back}), and is kept in the library` : ''}` });
  }
  if (options.name && pack > 0 && options.name !== there?.name) {
    const why = await files.renamePack(link, pack, options.name);
    if (why) return done({ problem: `the pack was not named: ${why}` });
    if (there) return done({ named: there.name });
  }
  return done();
}
