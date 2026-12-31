import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { modelLink } from '../model';
import type { Link } from '../sdk';
import { FILE } from './files';
import { cardOf, cardPlace, cardRoom, eraseCardFile, FIFTH_DRIVER, FIFTH_MANIFEST_TEXT, fifthModel, heldFile, listCard, readCardFile, writeCardFile, type Manifest } from './index';

/** fifth's manifest as a firmware that gives its files says it (yggi/microcell devices/fifth/src/controls.h). */
const FOLDERS = ['/sets', '/patterns', '/patches', '/touch', '/layouts'];
const TEXT = JSON.stringify({ ...(JSON.parse(FIFTH_MANIFEST_TEXT) as Manifest), files: { folders: FOLDERS, largest: 262144 } });
const fifth = FIFTH_DRIVER.learn!(TEXT)!;
/** microcell's receiver in conversation, as its own native test writes it (test/test_files/transcript.txt). */
const transcript = readFileSync(new URL('../../../../fixtures/microcell/files-transcript.txt', import.meta.url), 'utf8')
  .trim()
  .split('\n')
  .map((l) => ({ way: l[0]!, bytes: l.slice(2) }));
const hex = (b: ArrayLike<number>) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(' ');
const bytes = (s: string) => new TextEncoder().encode(s);
const file = (format: string, name: string, more: object = {}) =>
  `{"format":"microcell-${format}","version":1,"name":"${name}"${Object.entries(more)
    .map(([k, v]) => `,"${k}":${JSON.stringify(v)}`)
    .join('')}}`;
const ok = <T>(x: T | string): T => {
  if (typeof x === 'string') throw new Error(x);
  return x;
};

/** A unit that says what the transcript says, and nothing but to the bytes it was asked with. */
function scripted(): Link & { readonly left: () => number } {
  let at = 0;
  return {
    send: () => {
      throw new Error('every message here is answered');
    },
    request: async (sent, fits) => {
      expect(hex(sent)).toBe(transcript[at]?.bytes);
      const reply = Uint8Array.from(transcript[at + 1]!.bytes.split(' '), (h) => parseInt(h, 16));
      at += 2;
      expect(fits(reply)).toBe(true);
      return reply;
    },
    pause: async () => {},
    close: () => {},
    left: () => transcript.length - at,
  } as Link & { readonly left: () => number };
}
/** The bytes the transcript's host sent as the file begun at `path`. */
async function sentIn(path: string): Promise<Uint8Array> {
  const all: number[] = [];
  let on = false;
  for (const l of transcript.filter((x) => x.way === '>')) {
    const m = l.bytes.split(' ').map((h) => parseInt(h, 16));
    if (m[4] === FILE.BEGIN) on = String.fromCharCode(...m.slice(13, -2)) === path;
    if (on && m[4] === FILE.DATA) all.push(...(await import('./update')).unpack7(m.slice(8, -1)));
  }
  return Uint8Array.from(all);
}
const linked = (options: Record<string, unknown> = {}) => modelLink(fifthModel(fifth, { manifest: TEXT, ...options }));

describe('the files on a microcell device’s card (decision 218)', () => {
  it('speaks as the firmware’s own test has it, byte for byte', async () => {
    const link = scripted();
    const pattern = await sentIn('/patterns/new.json');
    const patch = await sentIn('/patches/chip/a.json');
    expect(await cardRoom(link)).toEqual({ there: true, receiving: false, busy: false, next: 0, largest: 262144, free: 3000000000 });
    expect(ok(await listCard(link, ['/patterns'])).files.map((f) => f.path)).toEqual(['/patterns/old.json']);
    expect(await writeCardFile(link, '/patterns/new.json', pattern)).toBeNull();
    expect(await writeCardFile(link, '/patches/chip/a.json', patch)).toBe("a patch for cells in another's folder");
    expect(ok(await listCard(link, ['/patches'])).files).toEqual([]);
    expect(ok(await readCardFile(link, '/patterns/new.json'))).toEqual(pattern);
    expect(await eraseCardFile(link, '/patterns/new.json')).toBeNull();
    expect(await readCardFile(link, '/patterns/new.json')).toBe('it is not on the card');
    expect(await readCardFile(link, '/cells/064.celb')).toMatch(/no such folder/);
    expect(link.left()).toBe(0);
  });

  it('its model answers that conversation alike', async () => {
    const old = transcript.length && file('pattern', 'old');
    const model = linked({ card: { '/patterns/old.json': old } });
    const pattern = await sentIn('/patterns/new.json');
    expect(await writeCardFile(model, '/patterns/new.json', pattern)).toBeNull();
    expect(await writeCardFile(model, '/patches/chip/a.json', await sentIn('/patches/chip/a.json'))).toBe("a patch for cells in another's folder");
    expect(ok(await readCardFile(model, '/patterns/new.json'))).toEqual(pattern);
    expect(await eraseCardFile(model, '/patterns/new.json')).toBeNull();
    expect(await readCardFile(model, '/patterns/new.json')).toBe('it is not on the card');
    expect(await readCardFile(model, '/cells/064.celb')).toMatch(/no such folder/);
  });

  it('lists every folder and those inside, in parts; a lost part is sent again', async () => {
    const card = Object.fromEntries([
      ...Array.from({ length: 40 }, (_, i) => [`/sets/2026-12-31 ${1000 + i}.json`, file('set', `${i}`)] as const),
      ['/patches/cells/soft.json', file('patch', 'soft', { for: 'cells' })],
      ['/sets/.playing.json', '{}'],
    ]);
    const link = linked({ card, dropPiece: 3 });
    const { files, leftOut } = ok(await listCard(link, FOLDERS));
    expect(files).toHaveLength(41);
    expect(leftOut).toBe(0);
    expect(files[0]).toEqual({ path: '/patches/cells/soft.json', size: card['/patches/cells/soft.json']!.length });
    const long = bytes(file('set', 'long', { about: 'x'.repeat(2000) }));
    expect(await writeCardFile(link, '/sets/long.json', long)).toBeNull();
    expect(ok(await readCardFile(link, '/sets/long.json'))).toEqual(long);
  });

  it('no card: said, and nothing written', async () => {
    const link = linked({ card: null });
    expect(ok(await cardRoom(link)).there).toBe(false);
    expect(await writeCardFile(link, '/sets/a.json', bytes(file('set', 'a')))).toMatch(/its card refused it: none is in/);
  });

  it('a file as a snapshot keeps it: its path its slot, its format what it says', () => {
    const held = heldFile('/patches/cells/soft keys.json', bytes(file('patch', 'soft keys')));
    expect(held).toMatchObject({ slot: '/patches/cells/soft keys.json', name: 'soft keys', kind: 'data', format: 'microcell-patch', ext: 'json' });
    expect(cardPlace(held.slot, FOLDERS)).toEqual({ folder: '/patches', name: 'cells/soft keys' });
    expect([...cardOf([{ slot: held.slot, item: 'sha256:1' }, { slot: 'program-64', item: 'sha256:2' }, { slot: '/sets/x.json' }], FOLDERS)]).toEqual([[held.slot, 'sha256:1']]);
  });

  it('only a firmware that says it gives files has the tool, and a plain read keeps what was backed up', async () => {
    const has = (d: typeof fifth) => (d.tools ?? []).some((t) => t.id === 'card-files');
    expect(has(fifth)).toBe(true);
    expect(has(FIFTH_DRIVER.learn!(JSON.stringify({ ...JSON.parse(TEXT), files: undefined }))!)).toBe(false);
    const placed = [{ slot: '/sets/a.json', item: 'sha256:1' }];
    expect((await fifth.read!(linked(), { placed })).placements).toEqual(placed);
  });
});
