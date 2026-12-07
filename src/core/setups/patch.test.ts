import { describe, expect, it } from 'vitest';
import { forwardsOf, withClock, withCrossing } from '@yggi/webmidi/core';
import { readEntry, type LibraryPage, type SetupPage } from '../format/library';
import { writePage } from '../format/page';
import { setupFrontmatter } from './setup';
import { bookOf, PATCH_CONTEXT, patchFromBook, patchRow } from './patch';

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
