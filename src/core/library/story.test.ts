import { describe, expect, it } from 'vitest';
import { readEntry, type LibraryPage } from '../format/library';
import { storyOf } from './story';

const page = (name: string, fm: string): LibraryPage => {
  const r = readEntry(name, `---\n${fm}\n---\n`);
  if ('problems' in r) throw new Error(`${name}: ${JSON.stringify(r.problems)}`);
  return r.page;
};
const take = page(
  'recordings/take',
  'title: Take\nkind: recording\nformat: wav\nattachment: take.wav\nhash: sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\nrate: 48000\nframes: 96000\nadded: 2026-12-18T08:00:00Z\nsource: "[[devices/ct]]"',
);
const ct = page('devices/ct', 'title: Circuit Tracks\nkind: device\ndriver: circuit-tracks');
const kick = page(
  'recordings/kick',
  'title: Kick\nkind: recording\nformat: wav\nattachment: take.wav\nhash: sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\nrate: 48000\nframes: 96000\nsource: "[[recordings/take]]"\nadded: 2026-12-18T08:05:00Z\nrecipe:\n  end: 4800\n  fadeIn: 480',
);
const snare = page(
  'recordings/snare',
  'title: Snare\nkind: recording\nformat: wav\nattachment: take.wav\nhash: sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\nrate: 48000\nframes: 96000\nsource: "[[recordings/take]]"\nrecipe:\n  start: 4800',
);
const all = [take, ct, kick, snare];

describe("a page's story (decision 175)", () => {
  it('says a take recorded from a device, and the pages made from it', () => {
    const s = storyOf(take, all);
    expect(s[0]).toEqual({ at: '2026-12-18T08:00:00Z', says: 'Recorded from Circuit Tracks', refs: ['devices/ct'] });
    expect(s.at(-1)).toMatchObject({ says: '2 pages made from it', refs: ['recordings/snare', 'recordings/kick'] });
  });
  it('says a slice chopped with its siblings, and its recipe in the editor’s words', () => {
    const s = storyOf(kick, all);
    expect(s[0]).toEqual({ at: '2026-12-18T08:05:00Z', says: 'Chopped from Take, with 1 other slice', refs: ['recordings/take', 'recordings/snare'] });
    expect(s[1]!.says).toBe('Its recipe');
    expect(s[1]!.under!.map((l) => l.says)).toEqual(['End: 100.0 ms', 'Fade in: 10.0 ms']);
  });
  it('says an input by its name, and a page with no source added', () => {
    expect(
      storyOf(
        page(
          'recordings/mic',
          'title: Mic\nkind: recording\nformat: wav\nattachment: mic.wav\nhash: sha256:aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\nsource: "input: USB Mic"',
        ),
        [],
      )[0]!.says,
    ).toBe('Recorded from USB Mic');
    expect(storyOf(page('notes/n', 'title: N\nadded: 2026-12-01'), [])).toEqual([{ at: '2026-12-01', says: 'Added to the library', refs: [] }]);
  });
});
