/**
 * A Circuit Tracks pack between what the library makes of one and the files a device keeps it as (decision 225): its files
 * read into a pack's slots, as a card's folder is (`card.ts`), and a composed pack as the files that would be it, each
 * patch in its bank, whose padding stays as the bank on the device has it.
 */
import { putPatch, PER_BANK } from './bank';
import { readCardPack } from './card';
import type { Pack, PackSpec } from './pack';
import { SLOTS } from './pack';
import { fileLabel, fileNameOf, type PackIndex, type PackPart, type Wanted } from './usb';

/** A file of a pack as it was read: what it is, its number, its whole name and its bytes. */
export interface PackFileRead {
  readonly part: PackPart;
  readonly n: number;
  readonly file: string;
  readonly bytes: Uint8Array;
}

const KIND = { projects: 'Sessions', banks: 'Patches', samples: 'PCM' } as const;

/** A pack's files read into its slots, or why they aren't a pack this reads. */
export function packOfFiles(number: number, name: string, files: readonly PackFileRead[]): Promise<Pack | { readonly problems: readonly string[] }> {
  const key = (f: { part: PackPart; n: number }) => `${f.part}/${f.n}`;
  const bytes = new Map(files.map((f) => [key(f), f.bytes]));
  const card = {
    number,
    name,
    folder: name,
    files: files.flatMap((f) =>
      f.part === 'projects' || f.part === 'banks' || f.part === 'samples' ? [{ path: key(f), kind: KIND[f.part], slot: f.n, name: fileLabel(f.part, f.file) || 'SESSION' }] : [],
    ),
  };
  return readCardPack(card, async (path) => bytes.get(path)!);
}

/** The banks of 8 patches a pack has, by number, whose bytes on the device a composed pack is laid over. */
export const BANKS = SLOTS.patches / PER_BANK;

/**
 * A composed pack as the files it would be on a device, over what is there: every slot of it written, one it leaves empty
 * erased; `banks` what the pack's patch banks hold now, each laid over and none made where neither has a patch.
 */
export function wantedOf(spec: PackSpec, there: PackIndex | null, banks: ReadonlyMap<number, Uint8Array>): Wanted[] {
  const out: Wanted[] = [];
  const has = (part: PackPart, n: number) => there?.files[part].find((f) => f.n === n);
  const slot = (part: 'projects' | 'samples', n: number, x: { name: string; bytes: Uint8Array } | null) => {
    if (x) out.push({ part, n, file: fileNameOf(part, n, x.name), bytes: x.bytes });
    else {
      const was = has(part, n);
      if (was) out.push({ part, n, file: was.file, bytes: null });
    }
  };
  for (let n = 0; n < SLOTS.samples; n++) {
    const s = spec.samples?.[n];
    slot('samples', n, s ? { name: s.name, bytes: s.wav } : null);
  }
  for (let b = 0; b < BANKS; b++) {
    const was = banks.get(b) ?? null;
    const patches = Array.from({ length: PER_BANK }, (_, r) => spec.patches?.[b * PER_BANK + r] ?? null);
    if (!was && patches.every((p) => !p)) continue;
    const bytes = patches.reduce<Uint8Array | null>((bank, p, r) => putPatch(bank, r, p), was)!;
    out.push({ part: 'banks', n: b, file: has('banks', b)?.file ?? fileNameOf('banks', b, ''), bytes });
  }
  for (let n = 0; n < SLOTS.projects; n++) {
    const p = spec.projects?.[n];
    slot('projects', n, p ? { name: p.name, bytes: p.ncs } : null);
  }
  return out;
}
