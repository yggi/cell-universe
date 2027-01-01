import { describe, expect, it } from 'vitest';
import { patchSysex, PATCH_BYTES } from '../engines/circuit';
import { readEntry, readLibrary, FORMAT, type LibraryPage } from '../format/library';
import {
  speaksMidi,
  SOUNDCARD_DRIVER,
  audioName,
  baseName,
  devicePage,
  discover,
  discoverAudio,
  pageOf,
  pageOfAudio,
  readCircuitTracks,
  readEp133,
  readIdentity,
  snapshotFiles,
  DRIVERS,
  EP_133_DRIVER,
  pageFor,
  type Link,
} from './index';

const sha256 = async (b: Uint8Array) => Buffer.from(await crypto.subtle.digest('SHA-256', b as BufferSource)).toString('hex');
const hex = (s: string) => Uint8Array.from(s.split(/\s+/).map((h) => parseInt(h, 16)));
/** The EP-133's reply to the inquiry, from yggi/ep133-sysex src/testing/fixtures.ts @ ca8d819 (a first-party trace). */
const EP133_REPLY = hex('F0 7E 33 06 02 00 20 76 20 00 01 00 00 00 00 00 F7');

/** A device that answers each request with what `answer` gives, recording what was sent. */
function fake(answer: (sent: Uint8Array) => Uint8Array | null): Link & { sent: number[][] } {
  const sent: number[][] = [];
  return {
    sent,
    send: (b) => void sent.push([...b]),
    async request(b, fits) {
      sent.push([...b]);
      const r = answer(b);
      return r && fits(r) ? r : null;
    },
    pause: async () => undefined,
  };
}

const patch = (name: string, category = 2) => {
  const body = new Uint8Array(PATCH_BYTES);
  body.set(new TextEncoder().encode(name));
  body[16] = category;
  body[17] = 3;
  return body;
};

describe('the device framework', () => {
  it('reads an identity reply as the MIDI spec lays it out', () =>
    expect(readIdentity(EP133_REPLY)).toEqual({ manufacturer: [0x00, 0x20, 0x76], family: 0x20, model: 1, version: [0, 0, 0, 0] }));

  it('pairs an input and an output of one device, and finds each driver by its ports', () => {
    expect(baseName('EP-133 KO II MIDI 1')).toBe('EP-133 KO II');
    // a name ending in its model's number keeps it (cell-universe#60: the owner's EP-133 was named `ep-`)
    expect(baseName('EP-133')).toBe('EP-133');
    expect(baseName('NTS-1 digital kit mkII')).toBe('NTS-1 digital kit mkII');
    // and its page, added while the name was cut, is still found for it
    const cut = { kind: 'device', name: 'devices/ep', driver: 'ep-133', port: 'EP-' } as unknown as LibraryPage;
    expect(pageFor(EP_133_DRIVER, 'port', 'EP-133', [cut])?.name).toBe('devices/ep');
    expect(baseName('Circuit Tracks MIDI')).toBe('Circuit Tracks');
    expect(baseName('2- Circuit Tracks')).toBe('Circuit Tracks');
    expect(baseName('Circuit Tracks:Circuit Tracks MIDI 1 24:0')).toBe('Circuit Tracks:Circuit Tracks');
    const found = discover({
      inputs: [
        { id: 'i1', name: 'Circuit Tracks MIDI' },
        { id: 'i2', name: 'EP-133 KO II MIDI 1' },
        { id: 'i3', name: 'IAC Bus 1' },
      ],
      outputs: [
        { id: 'o2', name: 'EP-133 KO II MIDI 1' },
        { id: 'o1', name: 'Circuit Tracks MIDI' },
      ],
    });
    expect(found.map((f) => [f.driver.id, f.name, f.input?.id, f.output?.id])).toEqual([
      ['circuit-tracks', 'Circuit Tracks', 'i1', 'o1'],
      ['ep-133', 'EP-133 KO II', 'i2', 'o2'],
      // what no driver knows, the generic driver's (decision 081)
      ['midi-device', 'IAC Bus', 'i3', undefined],
    ]);
  });

  it('every MIDI driver names where its ports were seen', () => {
    for (const d of DRIVERS) for (const p of d.ports) expect(p.seen, d.id).toMatch(/@|macOS|desktop|Android|decision 081/);
  });

  it('reads the EP-133 by the inquiry alone', async () => {
    const link = fake((b) => (b[1] === 0x7e ? EP133_REPLY : null));
    const state = await readEp133(link);
    expect(link.sent).toEqual([[0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7]]);
    expect(state.problems).toEqual([]);
    expect(state.facts[0]).toEqual({ label: 'Manufacturer id', value: '00 20 76' });
  });

  it("reads the Circuit Tracks' two current patches by the documented dump request, then its MIDI templates and its mod's build as Circuit Hacks does, and nothing else", async () => {
    const link = fake((b) => (b[6] === 0x40 ? patchSysex(patch(b[7] ? 'Pad Two' : 'Bass One'), b[7] as 0 | 1) : null));
    const state = await readCircuitTracks(link);
    expect(link.sent).toEqual([
      [0xf0, 0x00, 0x20, 0x29, 0x01, 0x64, 0x40, 0x00, 0xf7],
      [0xf0, 0x00, 0x20, 0x29, 0x01, 0x64, 0x40, 0x01, 0xf7],
      // the first template asked for, unanswered here: no other
      [0xf0, 0x00, 0x20, 0x29, 0x01, 0x64, 0x07, 0x00, 0x40, 0x42, 0x00, 0xf7],
      // whether it runs Circuit Hacks (decision 225): a stock unit says nothing
      [0xf0, 0x7d, 0x43, 0x54, 0x00, 0x23, 0, 0, 0, 0, 0, 0, 0, 0xf7],
    ]);
    expect(state.held.map((h) => [h.slot, h.name, h.bytes.length])).toEqual([
      ['synth-1', 'Bass One', 350],
      ['synth-2', 'Pad Two', 350],
    ]);
    expect((await readCircuitTracks(fake(() => null))).problems).toEqual([expect.stringContaining('synth 1'), expect.stringContaining('synth 2'), 'MIDI template 1: no answer']);
  });

  it('finds a Circuit Tracks on its main port only, as Components does', () => {
    const names = ['Circuit Tracks MIDI', 'Circuit Tracks DAW', 'Circuit Tracks MIDI 2', 'Circuit Tracks Bootloader'];
    const ports = names.map((name, i) => ({ id: String(i), name }));
    expect(discover({ inputs: ports, outputs: ports }).map((f) => f.name)).toEqual(['Circuit Tracks']);
  });

  it('adds a found device as a page, finds it again, and snapshots what it holds, keeping what the library lacks', async () => {
    const [found] = discover({ inputs: [{ id: 'i', name: 'Circuit Tracks MIDI' }], outputs: [{ id: 'o', name: 'Circuit Tracks MIDI' }] });
    const page = devicePage({ midi: found! }, '2026-12-05T15:00:00Z');
    expect(page.path).toBe('devices/circuit-tracks.md');
    const device = readEntry('devices/circuit-tracks', page.data as string);
    if (!('page' in device) || device.page.kind !== 'device') throw new Error('device');
    expect(pageOf(found!, [device.page])).toBe(device.page);

    const state = await readCircuitTracks(fake((b) => patchSysex(patch(b[7] ? 'Pad Two' : 'Bass One'), b[7] as 0 | 1)));
    const known = new Set([`sha256:${await sha256(state.held[1]!.bytes)}`]);
    const snap = await snapshotFiles(device.page, state, { taken: '2026-12-05T15:01:02Z', sha256, known, keep: true });
    expect(snap.name).toBe('snapshots/circuit-tracks-2026-12-05t150102z');
    expect(snap.files.map((f) => f.path)).toEqual([
      expect.stringMatching(/^instruments\/circuit-tracks\/bass-one-[0-9a-f]{8}\.syx$/),
      expect.stringMatching(/^instruments\/circuit-tracks\/bass-one-[0-9a-f]{8}\.md$/),
      'snapshots/circuit-tracks-2026-12-05t150102z.md',
    ]);
    const texts = Object.fromEntries([
      ['universe.md', `---\nformat: ${FORMAT}\n---\n`],
      [page.path, page.data],
      ...snap.files.filter((f) => typeof f.data === 'string').map((f) => [f.path, f.data]),
    ]);
    const library = readLibrary(
      texts as Record<string, string>,
      snap.files.filter((f) => typeof f.data !== 'string').map((f) => f.path),
    );
    expect(library.problems).toEqual([]);
    const kept = snap.files.find((f) => f.path.endsWith('.md') && f.path.startsWith('instruments/'))!;
    expect(library.pages.get(kept.path.slice(0, -3))).toMatchObject({
      kind: 'instrument',
      engine: 'circuit',
      title: 'Bass One',
      added: '2026-12-05T15:01:02Z',
      source: { page: 'devices/circuit-tracks' },
      meta: { category: 2, genre: 3 },
    });
    expect(kept.data).toContain('source: "[[devices/circuit-tracks]]"');
    expect(library.pages.get(snap.name)).toMatchObject({
      kind: 'bundle',
      device: 'devices/circuit-tracks',
      taken: '2026-12-05T15:01:02Z',
      placements: [
        { slot: 'synth-1', name: 'Bass One' },
        { slot: 'synth-2', name: 'Pad Two' },
      ],
    });
  });
});

describe('audio interfaces (decision 046)', () => {
  const port = (id: string, label: string, kind: 'input' | 'output') => ({ id, label, kind });

  it('names an audio port as its interface, without what systems add', () => {
    expect(audioName('EP-133 (2367:0008)')).toBe('EP-133');
    expect(audioName('Speakers (EP-133 KO II)')).toBe('EP-133 KO II');
    expect(audioName('Microphone (ZOOM L6)')).toBe('ZOOM L6');
    expect(audioName('EP-133 Analog Stereo')).toBe('EP-133');
    expect(audioName('Built-in Audio Analog Stereo')).toBe('Built-in Audio');
    expect(audioName('MacBook Pro Speakers')).toBe('MacBook Pro Speakers');
    expect(audioName('MacBook Pro Microphone')).toBe('MacBook Pro Microphone');
    expect(audioName('Default - Microphone (EP-133) (2367:0008)')).toBe('EP-133');
  });

  it("pairs an interface's input and output, the EP-133 its own driver's and the rest the soundcard's", () => {
    const found = discoverAudio(
      [
        port('default', 'Default - Speakers (EP-133)', 'output'),
        port('a', 'Microphone (EP-133)', 'input'),
        port('b', 'Speakers (EP-133)', 'output'),
        port('c', 'Scarlett 2i2 USB', 'input'),
        port('d', 'Scarlett 2i2 USB', 'output'),
        port('e', 'Monitor of Scarlett 2i2 USB', 'input'),
        port('f', '', 'output'),
      ],
      DRIVERS,
    );
    expect(found.map((f) => [f.driver.id, f.name, f.input?.id, f.output?.id])).toEqual([
      ['ep-133', 'EP-133', 'a', 'b'],
      ['soundcard', 'Scarlett 2i2 USB', 'c', 'd'],
    ]);
  });

  it('a page found by audio keeps its name as `audio`, and is matched back by it', () => {
    const [ep] = discoverAudio([port('a', 'EP-133', 'input')], DRIVERS);
    const file = devicePage({ audio: ep! }, '2026-12-06T00:00:00Z');
    const text = String(file.data);
    expect(text).toContain('audio: EP-133');
    expect(text).not.toContain('port:');
    const page = (readEntry(file.path.slice(0, -3), text) as { page: LibraryPage }).page;
    expect(page.kind === 'device' && page.audio).toBe('EP-133');
    expect(pageOfAudio(ep!, [page])).toBe(page);
  });

  it('a device found on both writes both names', () => {
    const [midi] = discover({ inputs: [{ id: 'i', name: 'EP-133 KO II MIDI 1' }], outputs: [] });
    const [audio] = discoverAudio([port('a', 'EP-133 KO II', 'output')], DRIVERS);
    const text = String(devicePage({ midi, audio }, '2026-12-06T00:00:00Z').data);
    expect(text).toContain('port: EP-133 KO II');
    expect(text).toContain('audio: EP-133 KO II');
  });

  it('the soundcard is reached by its audio ports alone, the EP-133 by both', () => {
    expect(speaksMidi(SOUNDCARD_DRIVER)).toBe(false);
    expect(speaksMidi(DRIVERS.find((d) => d.id === 'ep-133'))).toBe(true);
  });

  it('every audio driver names where its labels were seen or read', () => {
    for (const d of DRIVERS) for (const p of d.audio ?? []) expect(p.seen, d.id).toBeTruthy();
  });
});
