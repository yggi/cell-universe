/**
 * Lifted from Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982 (MIT): its layout of the card (`banksOf`,
 * `recordOf`, `Nova.get`, `samplesOf`, `sessionsOf`), ported and typed, read only; nothing of the mod's own bytes.
 *
 * A Circuit Tracks' microSD card, or a copy of it: each pack a folder `Tracks/NN_Name`, NN 00 to 30 the device's packs
 * 1 to 31 (pack 0, the internal memory, is not on the card). Read here, not yet run on the owner's card.
 *
 * - **`Sessions/NN_Name.ncs`:** project NN (00 to 63), 160,780 bytes; named `NN_SESSION.ncs` when it was never named,
 *   its name then the 32 characters at byte 16.
 * - **`Patches/NN_PATCHBANK.cpb`:** bank NN of 16, 8 records of 512 bytes, patch `8 NN + r` the record's first 340
 *   bytes (the rest is padding, where Circuit Hacks keeps its own synth's patch); a record whose name is 16 bytes of
 *   `FF` is empty.
 * - **`PCM/NN_Name.wav`:** sample NN (00 to 63).
 * - The firmware finds a file by its `NN_` alone; the first of two with one number is the one read here.
 */
import { patchOf, PATCH_BYTES, type CircuitPatch } from '../engines/circuit';
import { PROJECT_BYTES, SLOTS, type Pack, type PackProject, type PackSample } from './pack';
import { projectName } from './project';
import { readWavInfo } from '../wav';

const RECORD = 512;
const PER_BANK = 8;
/** The packs a card holds. */
export const CARD_PACKS = 31;

type Kind = 'Sessions' | 'Patches' | 'PCM';

/** One of a pack's files on the card: its path as given, what it holds and in which slot (a bank, for patches). */
export interface CardFile {
  readonly path: string;
  readonly kind: Kind;
  readonly slot: number;
  /** Its name after `NN_`, without its extension. */
  readonly name: string;
}

/** A pack found on the card: its number on the device (1 to 31), its name and its files. */
export interface CardPack {
  readonly number: number;
  readonly name: string;
  /** The folder's path, as given. */
  readonly folder: string;
  readonly files: readonly CardFile[];
}

const FILE = /^(?:(.*)\/)?(\d\d)_([^/]+)\/(Sessions|Patches|PCM)\/(\d\d)_([^/]+)\.(ncs|cpb|wav)$/i;
const KINDS: Record<string, { kind: Kind; ext: string; slots: number }> = {
  sessions: { kind: 'Sessions', ext: 'ncs', slots: SLOTS.projects },
  patches: { kind: 'Patches', ext: 'cpb', slots: SLOTS.patches / PER_BANK },
  pcm: { kind: 'PCM', ext: 'wav', slots: SLOTS.samples },
};

/**
 * The packs among a folder's files, by their paths alone: the card's root, its `Tracks` folder or one pack's folder.
 * Packs in the device's order; a file of a slot already taken is left out.
 */
export function cardPacks(paths: readonly string[]): CardPack[] {
  const packs = new Map<string, { number: number; name: string; folder: string; files: CardFile[]; seen: Set<string> }>();
  for (const path of [...paths].sort()) {
    const m = FILE.exec(path);
    if (!m) continue;
    const [, parent, nn = '', packName = '', dir = '', slot = '', name = '', ext = ''] = m;
    const kind = KINDS[dir.toLowerCase()] as (typeof KINDS)[string] | undefined;
    if (!kind || ext.toLowerCase() !== kind.ext || Number(slot) >= kind.slots || Number(nn) >= CARD_PACKS) continue;
    if (kind.kind === 'Patches' && name.toUpperCase() !== 'PATCHBANK') continue;
    const folder = `${parent ? `${parent}/` : ''}${nn}_${packName}`;
    const pack = packs.get(folder) ?? { number: Number(nn) + 1, name: packName, folder, files: [] as CardFile[], seen: new Set<string>() };
    packs.set(folder, pack);
    const key = `${kind.kind}/${Number(slot)}`;
    if (pack.seen.has(key)) continue;
    pack.seen.add(key);
    pack.files.push({ path, kind: kind.kind, slot: Number(slot), name });
  }
  return [...packs.values()]
    .sort((a, b) => a.number - b.number || a.folder.localeCompare(b.folder))
    .map((p) => ({ number: p.number, name: p.name, folder: p.folder, files: p.files }));
}

const isEmpty = (record: Uint8Array) => record.subarray(0, 16).every((b) => b === 0xff);

/** A card's pack read into its slots, as a pack's archive reads: what is odd is a warning, a slot that can't be read a problem. */
export async function readCardPack(card: CardPack, read: (path: string) => Promise<Uint8Array>): Promise<Pack | { readonly problems: readonly string[] }> {
  const samples: (PackSample | null)[] = Array.from({ length: SLOTS.samples }, () => null);
  const patches: (CircuitPatch | null)[] = Array.from({ length: SLOTS.patches }, () => null);
  const projects: (PackProject | null)[] = Array.from({ length: SLOTS.projects }, () => null);
  const warnings: string[] = [];
  const problems: string[] = [];
  for (const f of card.files) {
    const bytes = await read(f.path);
    if (f.kind === 'PCM') {
      const info = readWavInfo(bytes);
      if ('problem' in info) problems.push(`${f.path}: ${info.problem}`);
      else samples[f.slot] = { name: f.name, wav: bytes };
    } else if (f.kind === 'Sessions') {
      if (bytes.length !== PROJECT_BYTES) warnings.push(`${f.path}: ${bytes.length} bytes, not ${PROJECT_BYTES}`);
      projects[f.slot] = { name: f.name.toUpperCase() === 'SESSION' ? projectName(bytes) : f.name, ncs: bytes };
    } else {
      if (bytes.length !== RECORD * PER_BANK) warnings.push(`${f.path}: ${bytes.length} bytes, not ${RECORD * PER_BANK}`);
      for (let r = 0; r < PER_BANK; r++) {
        const record = bytes.subarray(RECORD * r, RECORD * r + PATCH_BYTES);
        if (record.length < PATCH_BYTES || isEmpty(record)) continue;
        const patch = patchOf(record.slice());
        if ('problem' in patch) problems.push(`${f.path}, record ${r}: ${patch.problem}`);
        else patches[f.slot * PER_BANK + r] = patch;
      }
    }
  }
  if (problems.length) return { problems };
  return { name: card.name, color: '', samples, patches, projects, warnings };
}
