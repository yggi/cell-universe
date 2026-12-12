// The Circuit Tracks' samples read over USB (decision 047) by the file protocol as Circuit Hacks reads the stock firmware
// (Ghillermo/CIRCUIT-HACKS-RC tools/sd_app.html @ a8be982), against the driver's model; not yet run on hardware.
import { describe, expect, it } from 'vitest';
import { encodeWav16 } from '../../wav';
import type { Kept, Link } from '../driver';
import { modelLink, modelOf } from '../model';
import { CIRCUIT_TRACKS_DRIVER, readCircuitTracks } from './driver';
import { crc32, crcText, fromNibbles, nibbles, pack7, unpack7 } from './files';
import type { FileSessionLog } from './model';

const tone = (n: number, frames: number) =>
  encodeWav16(
    Float32Array.from({ length: frames }, (_, i) => Math.sin((i * n) / 10) * 0.5),
    48000,
  ).bytes;

/** The model with a loaded pack of samples, as a link that logs the commands of the file protocol it was sent. */
function fakeTracks(samples: Record<number, { file: string; bytes: Uint8Array }>, fileSession: FileSessionLog = { open: false, opened: 0, misuse: [] }) {
  const model = modelOf(CIRCUIT_TRACKS_DRIVER, { pack: 4, packName: 'Dusty', samples, fileSession })!;
  const inner = modelLink(model);
  const commands: string[] = [];
  const note = (b: Uint8Array) => b[6] === 0x03 && commands.push(b[7]!.toString(16).padStart(2, '0'));
  const link: Link = {
    send: (b) => (note(b), inner.send(b)),
    request: (b, fits, ms) => (note(b), inner.request(b, fits, ms)),
    gather: (b, take, first, gap) => (note(b), inner.gather!(b, take, first, gap)),
    pause: async () => {},
  };
  return { link, commands, fileSession };
}

const SAMPLES = { 0: { file: '00_Kick.wav', bytes: tone(1, 9000) }, 7: { file: '07_Hat~H.wav', bytes: tone(3, 300) } };

describe('the file protocol’s bytes', () => {
  it('packs 8 bytes to 7 and back, numbers as 8 nibbles, and sums CRC-32 as zip does', () => {
    const d = Uint8Array.from({ length: 300 }, (_, i) => (i * 37) & 255);
    expect([...unpack7(pack7(d))]).toEqual([...d]);
    expect(pack7(d).every((b) => b < 128)).toBe(true);
    expect(fromNibbles(nibbles(0xdeadbeef), 0)).toBe(0xdeadbeef);
    expect(crcText(crc32([...'123456789'].map((c) => c.charCodeAt(0))))).toBe('cbf43926');
  });
});

describe('the Circuit Tracks’ samples over USB', () => {
  it('lists the loaded pack’s samples in a session it opens and closes, and pulls each WAV as the card holds it', async () => {
    const { link, commands, fileSession } = fakeTracks(SAMPLES);
    const state = await readCircuitTracks(link, { samples: true, download: true });
    expect(state.problems).toEqual([]);
    expect(state.facts.filter((f) => !f.label.startsWith('MIDI template'))).toEqual([
      { label: 'Pack', value: '4 Dusty' },
      { label: 'Samples', value: '2' },
    ]);
    const pulled = state.held.filter((h) => h.kind === 'recording');
    expect(pulled.map((h) => [h.slot, h.name, h.audio?.frames, h.audio?.rate])).toEqual([
      ['01', 'Kick', 9000, 48000],
      ['08', 'Hat~H', 300, 48000],
    ]);
    expect([...pulled[0]!.bytes]).toEqual([...SAMPLES[0].bytes]);
    expect(state.placements.filter((p) => /^\d+$/.test(p.slot))).toEqual([
      { slot: '01', name: 'Kick', crc: crcText(crc32(SAMPLES[0].bytes)) },
      { slot: '08', name: 'Hat~H', crc: crcText(crc32(SAMPLES[7].bytes)) },
    ]);
    // asked whether a session is open, opened once, listed, summed, read, closed: never a 40 or 41 out of turn
    expect(commands).toEqual(['0b', '40', '0b', '0b', '0d', '0d', '01', '01', '41']);
    expect(fileSession).toEqual({ open: false, opened: 1, misuse: [] });
  });

  it('opens no session on a plain read: its transport would stop', async () => {
    const { link, commands } = fakeTracks(SAMPLES);
    const state = await readCircuitTracks(link);
    expect(commands).toEqual([]);
    expect(state.placements.map((p) => p.slot)).toEqual(['synth-1', 'synth-2', 'midi-templates']);
  });

  it('pulls nothing the library keeps with the same CRC, and lists without pulling', async () => {
    const { link, commands } = fakeTracks(SAMPLES);
    const kept: Kept[] = [{ slot: '01', item: 'kick-item', name: 'Kick', crc: crcText(crc32(SAMPLES[0].bytes)) }];
    const state = await readCircuitTracks(link, { samples: true, download: true, kept });
    expect(state.held.filter((h) => h.kind === 'recording').map((h) => h.slot)).toEqual(['08']);
    expect(state.placements.find((p) => p.slot === '01')).toMatchObject({ item: 'kick-item' });
    expect(commands.filter((c) => c === '01')).toHaveLength(1);
    const listed = fakeTracks(SAMPLES);
    const names = await readCircuitTracks(listed.link, { samples: true, download: false });
    expect(names.held.filter((h) => h.kind === 'recording')).toEqual([]);
    expect(listed.commands).not.toContain('01');
  });

  it('pulls only the slots asked for, every other placed as the last snapshot had it', async () => {
    const { link } = fakeTracks(SAMPLES);
    const placed = [{ slot: '01', name: 'Kick', item: 'old-kick' }];
    const state = await readCircuitTracks(link, { samples: true, download: true, only: ['08'], placed });
    expect(state.held.filter((h) => h.kind === 'recording').map((h) => h.slot)).toEqual(['08']);
    expect(state.placements.find((p) => p.slot === '01')).toEqual({ slot: '01', name: 'Kick', item: 'old-kick' });
  });

  it('reads within a session it finds open and leaves it open, never sending a second 40', async () => {
    const { link, commands, fileSession } = fakeTracks(SAMPLES, { open: true, opened: 0, misuse: [] });
    const state = await readCircuitTracks(link, { samples: true, download: false });
    expect(commands).not.toContain('40');
    expect(commands).not.toContain('41');
    expect(fileSession).toEqual({ open: true, opened: 0, misuse: [] });
    expect(state.problems).toEqual(['a file session was already open (Components?): read within it, and left open as it was found']);
  });

  it('says so where the connection cannot hear a list', async () => {
    const { link } = fakeTracks(SAMPLES);
    const { gather: _, ...deaf } = link;
    const state = await readCircuitTracks(deaf, { samples: true });
    expect(state.problems).toEqual(['this connection cannot hear the file protocol']);
  });
});
