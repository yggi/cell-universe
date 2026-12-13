import { describe, expect, it } from 'vitest';
import { modelLink, modelOf } from '../index';
import {
  appDescription,
  CHIPCELL_DRIVER,
  CHROMAFIELD_DRIVER,
  CHUNK,
  confirmUpdate,
  joinUrl,
  MICROCELL_RELEASES,
  microcellOffers,
  pack7,
  readChipcell,
  sendUpdate,
  SOUNDPAL_DRIVER,
  unpack7,
  updateStatus,
  WINDOW,
} from './index';

/** An app image as an ESP32 builds one, as far as its app description: `size` bytes, its version and project at their places. */
function image(version: string, size = 5000, project = 'chipcell'): Uint8Array {
  const b = new Uint8Array(size).map((_, i) => (i * 37 + 11) & 0xff);
  b[0] = 0xe9;
  b.set([0x32, 0x54, 0xcd, 0xab], 32);
  b.fill(0, 48, 112);
  b.set(
    [...version].map((c) => c.charCodeAt(0)),
    48,
  );
  b.set(
    [...project].map((c) => c.charCodeAt(0)),
    80,
  );
  return b;
}
const SHA = 'ab'.repeat(32);
const SIG = 'cd'.repeat(64);
const chip = (options?: Record<string, unknown>) => modelLink(modelOf(CHIPCELL_DRIVER, options)!);

describe('an update over SysEx (decision 161)', () => {
  it('packs 8 bits into 7 and back, as the firmware unpacks them', () => {
    const data = Uint8Array.from({ length: 200 }, (_, i) => (i * 73) & 0xff);
    const packed = pack7(data);
    expect(packed.every((b) => b < 0x80)).toBe(true);
    expect(packed).toHaveLength(200 + Math.ceil(200 / 7));
    expect(unpack7(packed)).toEqual(data);
  });

  it('reads an app image’s version from its app description', () => {
    expect(appDescription(image('0.2.0'))).toEqual({ version: '0.2.0', project: 'chipcell' });
    expect(appDescription(new Uint8Array(300))).toBeNull();
  });

  it('sends an image a window at a time, the unit boots it pending, and keeps it once confirmed', async () => {
    const link = chip({ version: '0.1.0' });
    const before = await updateStatus(link);
    expect(before).toMatchObject({ state: 0, pending: false, device: 'chipcell', version: '0.1.0', slotSize: 1310720 });
    const seen: number[] = [];
    const bytes = image('0.2.0');
    expect(await sendUpdate(link, { bytes, sha256: SHA, signature: SIG }, 2, (sent) => seen.push(sent))).toBeNull();
    // one answer awaited for every window of four chunks
    expect(seen).toHaveLength(Math.ceil(Math.ceil(bytes.length / CHUNK) / WINDOW));
    expect(seen.at(-1)).toBe(bytes.length);
    expect(await updateStatus(link)).toMatchObject({ pending: true, version: '0.2.0' });
    expect((await readChipcell(link)).firmware).toBe('microcell-chipcell@0.2.0');
    expect(await confirmUpdate(link)).toBeNull();
    expect(await updateStatus(link)).toMatchObject({ pending: false, version: '0.2.0' });
  });

  it('sends a window again from where the unit stands when chunks are lost', async () => {
    const link = chip({ drop: 7 });
    expect(await sendUpdate(link, { bytes: image('0.2.1', 4000), sha256: SHA, signature: SIG }, 2)).toBeNull();
    expect(await updateStatus(link)).toMatchObject({ pending: true, version: '0.2.1' });
  });

  it('is refused before a byte is sent: a running release not yet kept, another model, too big a file, no updates', async () => {
    const im = { bytes: image('0.2.0'), sha256: SHA, signature: SIG };
    expect(await sendUpdate(chip({ pending: true }), im, 2)).toMatch(/still waiting to be kept/);
    expect(await sendUpdate(chip(), im, 1)).toMatch(/another model/);
    expect(await sendUpdate(chip({ slot: 1000 }), im, 2)).toMatch(/does not fit/);
    expect(await updateStatus(chip({ updates: false }))).toMatch(/takes no updates over MIDI/);
    expect(await CHIPCELL_DRIVER.updates!.status(chip({ updates: false }))).toMatch(/takes no updates/);
    expect(await sendUpdate(chip(), { ...im, signature: 'cd' }, 2)).toMatch(/64 bytes/);
  });

  it('says each model’s route, its way back, and a unit’s updates in common words', async () => {
    for (const d of [CHROMAFIELD_DRIVER, CHIPCELL_DRIVER, SOUNDPAL_DRIVER]) {
      expect(d.updates?.index).toBe(MICROCELL_RELEASES);
      expect(d.updates?.keys.dev).toMatch(/^04[0-9a-f]{128}$/);
      expect(d.capabilities.some((c) => c.what.startsWith('Its firmware updated from here'))).toBe(true);
      expect(d.recovery).toMatch(/flasher/);
    }
    expect(await CHIPCELL_DRIVER.updates!.status(chip())).toEqual({ device: 'chipcell', version: '0.1.0', pending: false, receiving: false, slot: 1310720 });
  });
});

describe('microcell’s releases on its Pages (decision 161)', () => {
  const app = (device: string, board: string) => ({
    device,
    name: device,
    model: device === 'chipcell' ? 2 : 1,
    board,
    chip: board.startsWith('c3') ? 'esp32c3' : 'esp32s3',
    files: [
      { role: 'bootloader', path: `${device}/${board}/bootloader.bin`, offset: 0, size: 10, sha256: '00' },
      { role: 'app', path: `${device}/${board}/app.bin`, offset: 65536, size: 5000, sha256: SHA, signature: { key: 'dev', ecdsa_p256: SIG } },
    ],
  });
  const docs: Record<string, unknown> = {
    [`${MICROCELL_RELEASES}index.json`]: {
      schema: 1,
      family: 'microcell',
      latest: '0.1.0',
      releases: [{ version: '0.1.0', date: '2026-12-14T10:00:00Z', commit: 'abcdef0123', path: 'v0.1.0/release.json', targets: [] }],
      next: { version: '0.0.0-next.7', date: '2026-12-13T09:00:00Z', commit: 'ec1680f000', path: 'next/release.json' },
    },
    [`${MICROCELL_RELEASES}v0.1.0/release.json`]: {
      schema: 1,
      family: 'microcell',
      version: '0.1.0',
      channel: 'release',
      commit: 'abcdef0123',
      date: '2026-12-14T10:00:00Z',
      targets: [app('chipcell', 's3-devkitc'), app('chipcell', 's3-supermini'), app('chromafield', 's3-devkitc')],
    },
    [`${MICROCELL_RELEASES}next/release.json`]: {
      schema: 1,
      family: 'microcell',
      version: '0.0.0-next.7',
      channel: 'next',
      commit: 'ec1680f000',
      date: '2026-12-13T09:00:00Z',
      targets: [app('chipcell', 'c3-devkitm')],
    },
  };
  const get = async (url: string) => {
    if (!(url in docs)) throw new Error('404');
    return docs[url];
  };

  it('lists a device’s releases, one a board, its app’s address, hash and signature', async () => {
    const offers = await microcellOffers(get, 'chipcell');
    expect(offers).toEqual([
      expect.objectContaining({ line: 'microcell-chipcell', version: '0.1.0', channel: 'release', date: '2026-12-14', board: 's3-devkitc', chip: 'esp32s3' }),
      expect.objectContaining({ version: '0.1.0', board: 's3-supermini' }),
    ]);
    expect(typeof offers !== 'string' && offers[0]!.file).toEqual({
      url: `${MICROCELL_RELEASES}v0.1.0/chipcell/s3-devkitc/app.bin`,
      size: 5000,
      sha256: SHA,
      signature: { key: 'dev', value: SIG },
    });
    expect(await CHIPCELL_DRIVER.updates!.offers(get, 'chipcell', { next: true })).toHaveLength(3);
    expect(await SOUNDPAL_DRIVER.updates!.offers(get, 'soundpal_color')).toEqual([]);
  });

  it('says why where its index can’t be read', async () => {
    expect(await microcellOffers(async () => ({ schema: 2 }), 'chipcell')).toMatch(/schema 2/);
    expect(await microcellOffers(async () => Promise.reject(new Error('offline')), 'chipcell')).toMatch(/could not be read.*offline/);
    expect(joinUrl('https://x.io/a/index.json', 'v1/r.json')).toBe('https://x.io/a/v1/r.json');
    expect(joinUrl('https://x.io/a/', 'https://y.io/b')).toBe('https://y.io/b');
  });
});
