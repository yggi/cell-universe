import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readEntry, readLibrary, FORMAT } from '../format/library';
import { readWavInfo } from '../wav';
import { crc32, readZip, writeZip } from '../zip';
import { packPages, readPack, writePack, PROJECT_BYTES, type Pack } from './pack';
import { patchOf, patchSysex, readPatchSysex, PATCH_BYTES } from '../engines/circuit';

const inflate = async (b: Uint8Array) => new Uint8Array(inflateRawSync(b));
const deflate = async (b: Uint8Array) => new Uint8Array(deflateRawSync(b));
const sha256 = async (b: Uint8Array) => Buffer.from(await crypto.subtle.digest('SHA-256', b as BufferSource)).toString('hex');
const FIXTURE = new Uint8Array(readFileSync(join(import.meta.dirname, '../../../fixtures/circuit/tiny.circuittrackspack')));

async function fixturePack(): Promise<Pack> {
  const pack = await readPack(FIXTURE, inflate);
  if ('problems' in pack) throw new Error(pack.problems.join('; '));
  return pack;
}

describe('zip', () => {
  it("computes CRC-32 as zip does (the check value of '123456789')", () => expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926));

  it('reads back what it writes, directories and empty files among them', async () => {
    const entries = [
      { name: 'a/', data: new Uint8Array() },
      { name: 'a/b.txt', data: new TextEncoder().encode('hello '.repeat(100)) },
      { name: 'c.bin', data: new Uint8Array([1, 2, 3]) },
    ];
    const read = await readZip(await writeZip(entries, deflate), inflate);
    expect(read).toEqual({ entries });
  });

  it('writes what another reader reads: unzip tests every entry', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'zip-'));
    const file = join(dir, 'x.zip');
    writeFileSync(file, await writeZip([{ name: 'x.txt', data: new TextEncoder().encode('x'.repeat(1000)) }], deflate));
    expect(execFileSync('unzip', ['-t', file], { encoding: 'utf8' })).toContain('No errors detected');
  });

  it('refuses a file that is no zip', async () => expect(await readZip(new Uint8Array(40), inflate)).toEqual({ problem: expect.stringContaining('not a zip') }));
});

describe('a patch', () => {
  const body = new Uint8Array(PATCH_BYTES);
  body.set(new TextEncoder().encode('Wobble'), 0);
  body[16] = 4;
  body[17] = 9;

  it('goes into the 350-byte message and comes back', () => {
    const syx = patchSysex(body, 1);
    expect(syx.length).toBe(350);
    expect([...syx.subarray(0, 9)]).toEqual([0xf0, 0x00, 0x20, 0x29, 0x01, 0x64, 0x00, 0x01, 0x00]);
    expect(readPatchSysex(syx)).toMatchObject({ name: 'Wobble', category: 4, genre: 9, body });
  });

  it('refuses a message of another size, and a byte over 7 bits', () => {
    expect(readPatchSysex(new Uint8Array([0xf0, 0x00, 0x20, 0x29, 0x01, 0x64, 0xf7]))).toEqual({ problem: expect.stringContaining('7 bytes') });
    const bad = body.slice();
    bad[40] = 0x80;
    expect(patchOf(bad)).toEqual({ problem: "byte 40 is 128: a patch's bytes are 7-bit" });
  });
});

describe('a pack', () => {
  it('reads the fixture, written by Python as Components lays packs out', async () => {
    const pack = await fixturePack();
    expect(pack).toMatchObject({ name: 'Fixture Pack', color: 'orange', warnings: [] });
    expect(pack.samples.map((s) => s?.name ?? null).slice(0, 3)).toEqual(['Fixture Kick', null, 'Fixture Hat']);
    expect(pack.samples.length).toBe(64);
    expect(pack.patches.length).toBe(128);
    expect(pack.patches[0]).toMatchObject({ name: 'Fixture Bass', category: 3, genre: 1 });
    expect(pack.patches[5]).toMatchObject({ name: 'Fixture Pad', category: 7, genre: 2 });
    expect(pack.projects[1]?.ncs.length).toBe(PROJECT_BYTES);
    expect(pack.patches.filter(Boolean).length + pack.samples.filter(Boolean).length + pack.projects.filter(Boolean).length).toBe(5);
  });

  it('becomes pages of the library that read with no problem, in their slots', async () => {
    const files = await packPages(await fixturePack(), { slug: 'fixture-pack', sha256, added: '2026-12-05T13:00:00Z', source: 'tiny.circuittrackspack' });
    const texts = Object.fromEntries(files.filter((f) => typeof f.data === 'string').map((f) => [f.path, f.data as string]));
    texts['universe.md'] = `---\nformat: ${FORMAT}\n---\n`;
    const library = readLibrary(
      texts,
      files.filter((f) => typeof f.data !== 'string').map((f) => f.path),
    );
    expect(library.problems).toEqual([]);
    const set = library.pages.get('packs/fixture-pack');
    expect(set?.kind === 'bundle' && set.slots.samples?.slice(0, 3)).toEqual(['recordings/fixture-pack/00-fixture-kick', null, 'recordings/fixture-pack/02-fixture-hat']);
    expect(set?.kind === 'bundle' && set.slots.patches?.[5]).toBe('instruments/fixture-pack/005-fixture-pad');
    expect(library.pages.get('instruments/fixture-pack/005-fixture-pad')).toMatchObject({
      kind: 'instrument',
      engine: 'circuit',
      format: 'syx',
      title: 'Fixture Pad',
      meta: { category: 7, genre: 2 },
    });
    expect(library.pages.get('recordings/fixture-pack/00-fixture-kick')).toMatchObject({ kind: 'recording', format: 'wav', rate: 48000, channels: 1, bits: 16, frames: 480 });
    expect(library.pages.get('projects/fixture-pack/01-fixture-song')).toMatchObject({ kind: 'bundle', layout: 'circuit-tracks/project', format: 'circuit-tracks-ncs' });
  });

  it('writes the 352-byte patch back in the 350-byte form', async () => {
    const files = await packPages(await fixturePack(), { slug: 'p', sha256 });
    const syx = files.find((f) => f.path === 'instruments/p/005-fixture-pad.syx')?.data as Uint8Array;
    expect(syx.length).toBe(350);
  });

  it('is built again from its parts, and reads the same', async () => {
    const pack = await fixturePack();
    const built = await writePack(
      { name: pack.name, color: pack.color, samples: pack.samples, patches: pack.patches.map((p) => p?.body ?? null), projects: pack.projects },
      deflate,
    );
    if ('problems' in built) throw new Error(built.problems.join('; '));
    const again = await readPack(built.bytes, inflate);
    if ('problems' in again) throw new Error(again.problems.join('; '));
    expect(again.warnings).toEqual([]);
    expect(again.samples).toEqual(pack.samples);
    expect(again.projects).toEqual(pack.projects);
    expect(again.patches.map((p) => p?.name ?? null)).toEqual(pack.patches.map((p) => p?.name ?? null));
  });

  it("lists every slot in index.json, as Components' packs do", async () => {
    const built = await writePack({ name: 'Mine', patches: [new Uint8Array(PATCH_BYTES)] }, deflate);
    if ('problems' in built) throw new Error(built.problems.join('; '));
    const zip = await readZip(built.bytes, inflate);
    if ('problem' in zip) throw new Error(zip.problem);
    const index = JSON.parse(new TextDecoder().decode(zip.entries.find((e) => e.name === 'index.json')!.data));
    expect([index.projects.length, index.samples.length, index.patches.length]).toEqual([64, 64, 128]);
    expect(index.patches[1]).toEqual({ name: 'Initial Patch', url: 'patches/patch_1.syx' });
    expect(zip.entries.map((e) => e.name)).toEqual(['index.json', 'projects/', 'samples/', 'patches/', 'patches/patch_0.syx']);
  });

  it('refuses a sample not 48 kHz mono 16-bit, naming the rendition it needs', async () => {
    const pack = await fixturePack();
    const wav = pack.samples[0]!.wav.slice();
    new DataView(wav.buffer).setUint32(24, 46875, true);
    expect(readWavInfo(wav)).toMatchObject({ rate: 46875 });
    expect(await writePack({ name: 'x', samples: [{ name: 'ep', wav }] }, deflate)).toEqual({ problems: [expect.stringContaining('make a rendition first')] });
  });

  it('refuses an archive with no index.json', async () => {
    const zip = await writeZip([{ name: 'a.txt', data: new Uint8Array([1]) }], deflate);
    expect(await readPack(zip, inflate)).toEqual({ problems: [expect.stringContaining('no index.json')] });
  });
});

it('a page written for a pack reads as its kind alone, too', async () => {
  const files = await packPages(await fixturePack(), { slug: 'x', sha256 });
  const page = files.find((f) => f.path === 'recordings/x/00-fixture-kick.md')!;
  expect(readEntry('recordings/x/00-fixture-kick', page.data as string)).toMatchObject({ page: { kind: 'recording', source: { page: 'packs/x' } } });
});
