import { describe, expect, it } from 'vitest';
import { addOutput, forwardsOf, removeOutput, withClock, withCrossing, withProfile } from '@yggi/webmidi/core';
import { readEntry, type LibraryPage, type SetupPage } from '../format/library';
import { writePage } from '../format/page';
import { setupFrontmatter } from './setup';
import { COMPUTER } from '../format/library';
import { bookOf, KEYS_ROW, PATCH_CONTEXT, patchFromBook, patchRow } from './patch';

const keys = { page: 'devices/keystep', title: 'KeyStep', port: 'in-1' };
const circuit = { page: 'devices/circuit-tracks', title: 'Circuit Tracks', port: 'out-1' };
const ep = { page: 'devices/ep-133', title: 'EP-133' };

describe("a setup's patch as webmidi's matrix reads it (decision 095)", () => {
  it('makes a book of one setup, its outputs by page, its inputs by title, its clock row the followers', () => {
    const book = bookOf([{ from: keys.page, to: circuit.page, channel: 1 }], [circuit.page, 'devices/gone'], [circuit, ep], [keys]);
    const s = book.setups[0]!;
    expect(s.outputs).toEqual([
      { key: circuit.page, id: 'out-1', name: 'Circuit Tracks' },
      { key: ep.page, id: `page:${ep.page}`, name: 'EP-133' },
    ]);
    expect(s.routes[PATCH_CONTEXT]).toEqual({ 'in:KeyStep': { [circuit.page]: 1 } });
    expect(s.clock).toEqual([circuit.page]);
  });

  it('reads back what the matrix changed, and forwards what is played as webmidi does', () => {
    let book = bookOf([], [], [circuit, ep], [keys]);
    book = withCrossing(book, PATCH_CONTEXT, patchRow(keys), ep.page, [3, 1]);
    book = withClock(book, ep.page, true);
    const back = patchFromBook(book, [circuit, ep], [keys]);
    expect(back.patch).toEqual([{ from: keys.page, to: ep.page, channel: [1, 3] }]);
    expect(back.clock).toEqual([ep.page]);
    const sent = forwardsOf(book, PATCH_CONTEXT, patchRow(keys), [0x90, 60, 100]);
    expect(sent.map((f) => [f.output, [...f.data]])).toEqual([
      [ep.page, [0x90, 60, 100]],
      [ep.page, [0x92, 60, 100]],
    ]);
    expect(forwardsOf(book, PATCH_CONTEXT, patchRow(keys), [0xf8])).toEqual([]);
  });
});

describe("a setup page's patch", () => {
  it('is kept as crossings from a device to a device on a channel, as played, or several, passing by what it can’t read', () => {
    const patch = [
      { from: 'devices/keystep', to: 'devices/ct', channel: 1 },
      { from: 'devices/keystep', to: 'devices/ep', channel: [1, 10] },
      { from: 'devices/pads', to: 'devices/ep', channel: 0 },
    ];
    const text = writePage({ frontmatter: setupFrontmatter('Jam', '2026-12-07T12:00:00Z', { devices: [], routes: [], patch }), body: '' });
    const read = (t: string) => ((readEntry('setups/jam', t) as { page: LibraryPage }).page as SetupPage).patch;
    expect(read(text)).toEqual(patch);
    const odd =
      '---\nkind: setup\npatch:\n  - from: "[[devices/a]]"\n    to: "[[devices/b]]"\n    channel: 17\n  - from: "[[devices/a]]"\n    to: "[[devices/b]]"\n    channel: [4]\n  - from: "[[devices/a]]"\n    to: "[[devices/b]]"\n    channel: 2\n  - 7\n---\n';
    expect(read(odd)).toEqual([{ from: 'devices/a', to: 'devices/b', channel: 4 }]);
  });
});

describe("the matrix's keys, outputs and profiles (decision 106)", () => {
  it('reads the keys row as the computer, an output added from those plugged in, one taken out, and a profile changed', () => {
    const circuitMidi = { ...circuit, midi: { latency: 12 } };
    let book = bookOf([{ from: COMPUTER, to: circuit.page, channel: 2 }], [], [circuitMidi], [keys]);
    expect(book.setups[0]!.routes[PATCH_CONTEXT]).toEqual({ [KEYS_ROW]: { [circuit.page]: 2 } });
    expect(book.devices['Circuit Tracks']!.latency).toBe(12);
    const plugged = { ...ep, port: 'out-2' };
    const { book: grown, key: added } = addOutput(book, { id: 'out-2', name: 'EP-133' });
    book = grown;
    book = withCrossing(book, PATCH_CONTEXT, KEYS_ROW, added, 10);
    book = withProfile(book, 'EP-133', { bend: 12, drums: { 36: 60 } });
    let read = patchFromBook(book, [circuitMidi, plugged], [keys]);
    expect(read.outputs).toEqual([circuit.page, ep.page]);
    expect(read.patch).toEqual([
      { from: COMPUTER, to: circuit.page, channel: 2 },
      { from: COMPUTER, to: ep.page, channel: 10 },
    ]);
    expect(read.midi).toEqual({ [circuit.page]: { latency: 12 }, [ep.page]: { bend: 12, drums: { 36: 60 } } });
    read = patchFromBook(removeOutput(book, circuit.page), [circuitMidi, plugged], [keys]);
    expect(read.outputs).toEqual([ep.page]);
    expect(read.patch).toEqual([{ from: COMPUTER, to: ep.page, channel: 10 }]);
    // the last output taken out leaves webmidi's output with no device under its key: none is read
    read = patchFromBook(removeOutput(removeOutput(book, circuit.page), added), [circuitMidi, plugged], [keys]);
    expect(read).toEqual({ patch: [], clock: [], outputs: [], midi: {} });
  });
});

describe("a device page's midi (decision 106)", () => {
  it('reads drums, bend, MPE and latency, passing by what it can’t read, and writes back only what it says', async () => {
    const { deviceMidiYaml } = await import('../format/library');
    const text =
      '---\nkind: device\ntitle: X\ndriver: generic\nmidi:\n  drums:\n    - gm: 36\n      note: 60\n    - gm: 38\n      note: 200\n  bend: 12\n  mpe: [2, 16]\n  latency: 14\n---\n';
    const entry = readEntry('devices/x', text);
    if (!('page' in entry)) throw new Error(JSON.stringify(entry));
    const p = entry.page as { midi?: unknown };
    expect(p.midi).toEqual({ drums: { 36: 60 }, bend: 12, mpe: [2, 16], latency: 14 });
    expect(deviceMidiYaml({ latency: 3 })).toEqual({ latency: 3 });
    expect(deviceMidiYaml({})).toBeUndefined();
    expect(deviceMidiYaml({ drums: { 36: 60 } })).toEqual({ drums: [{ gm: 36, note: 60 }] });
    const odd = '---\nkind: device\ntitle: X\ndriver: generic\nmidi:\n  bend: 0\n  mpe: [9, 2]\n  latency: -4\n---\n';
    expect(((readEntry('devices/y', odd) as { page: LibraryPage }).page as { midi?: unknown }).midi).toBeUndefined();
  });
});
