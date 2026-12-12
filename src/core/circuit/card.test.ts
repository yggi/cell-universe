import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { cardPacks, readCardPack } from './card';
import { PROJECT_BYTES, readPack, type Pack } from './pack';

const inflate = async (b: Uint8Array) => new Uint8Array(inflateRawSync(b));
const FIXTURE = new Uint8Array(readFileSync(join(import.meta.dirname, '../../../fixtures/circuit/tiny.circuittrackspack')));

async function fixture(): Promise<Pack> {
  const pack = await readPack(FIXTURE, inflate);
  if ('problems' in pack) throw new Error(pack.problems.join('; '));
  return pack;
}

/** A card's files built from the fixture pack: its first sample in slot 3, its first patch as bank 1's record 2, a project never named. */
async function card(): Promise<Map<string, Uint8Array>> {
  const pack = await fixture();
  const sample = pack.samples.find(Boolean)!;
  const patch = pack.patches.find(Boolean)!;
  const bank = new Uint8Array(512 * 8).fill(0xff);
  bank.set(patch.body, 512 * 2);
  const ncs = new Uint8Array(PROJECT_BYTES);
  ncs.set(new TextEncoder().encode('Night drive'.padEnd(32, ' ')), 0x10);
  return new Map([
    ['SD/Tracks/02_Mine/PCM/03_Kick.wav', sample.wav],
    ['SD/Tracks/02_Mine/PCM/03_Other.wav', sample.wav],
    ['SD/Tracks/02_Mine/Patches/01_PATCHBANK.cpb', bank],
    ['SD/Tracks/02_Mine/Sessions/05_SESSION.ncs', ncs],
    ['SD/Tracks/02_Mine/meta/00_META.ncm', new Uint8Array([0, 7])],
    ['SD/Tracks/00_Factory/Sessions/00_Intro.ncs', ncs],
    ['SD/Tracks/notes.txt', new Uint8Array()],
  ]);
}

describe('a Circuit Tracks card', () => {
  it('finds its packs by their paths, in the device order, the first file of a slot taken', async () => {
    const packs = cardPacks([...(await card()).keys()]);
    expect(packs.map((p) => [p.number, p.name, p.folder])).toEqual([
      [1, 'Factory', 'SD/Tracks/00_Factory'],
      [3, 'Mine', 'SD/Tracks/02_Mine'],
    ]);
    expect(packs[1]!.files.map((f) => [f.kind, f.slot, f.name])).toEqual([
      ['PCM', 3, 'Kick'],
      ['Patches', 1, 'PATCHBANK'],
      ['Sessions', 5, 'SESSION'],
    ]);
  });

  it('reads a pack into its slots: a patch at 8 × bank + record, empty records left out, a project never named by its own name', async () => {
    const files = await card();
    const [, mine] = cardPacks([...files.keys()]);
    const pack = await readCardPack(mine!, async (p) => files.get(p)!);
    if ('problems' in pack) throw new Error(pack.problems.join('; '));
    const want = await fixture();
    expect(pack.name).toBe('Mine');
    expect(pack.samples.flatMap((s, i) => (s ? [[i, s.name]] : []))).toEqual([[3, 'Kick']]);
    expect(pack.patches.flatMap((p, i) => (p ? [[i, p.name]] : []))).toEqual([[10, want.patches.find(Boolean)!.name]]);
    expect(pack.projects.flatMap((p, i) => (p ? [[i, p.name]] : []))).toEqual([[5, 'Night drive']]);
    expect(pack.warnings).toEqual([]);
  });

  it('says why a pack is not read: a sample that is not a WAV', async () => {
    const [pack] = cardPacks(['Tracks/04_Bad/PCM/00_x.wav']);
    expect(await readCardPack(pack!, async () => new Uint8Array(10))).toHaveProperty('problems');
  });
});
