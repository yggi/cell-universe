import { describe, expect, it } from 'vitest';
import { isItem, readLibrary, type ItemPage } from '../format/library';
import { bouncedPage, editPage, overwrittenPage, slicePages, slices, withRecipe } from './editing';

const A = `sha256:${'a'.repeat(64)}`;
const B = `sha256:${'b'.repeat(64)}`;
const KICK = `---\nkind: recording\ntitle: Kick\ntags: [drum]\nformat: wav\nattachment: kick.wav\nhash: "${A}"\nrate: 48000\nchannels: 1\nbits: 16\nframes: 1000\nadded: 2026-01-01\n---\n\n![Kick](kick.wav)\n\nDeep.\n`;

const read = (files: Record<string, string>) =>
  readLibrary({ 'universe.md': '---\nformat: cell-universe/2\n---\n', ...files }, ['recordings/kick.wav', 'recordings/kick-short.wav']);
const kick = () => read({ 'recordings/kick.md': KICK }).pages.get('recordings/kick') as ItemPage;
const text = (f: { data: string | Uint8Array }) => f.data as string;

describe('an edit of a recording', () => {
  it('is a new page beside it, the same file, its own recipe, its source the original', () => {
    const f = editPage(kick(), KICK, { start: 100, end: 900, gain: -3 }, { title: 'Kick short', taken: () => false, added: '2026-12-05' });
    if ('problem' in f) throw new Error(f.problem);
    expect(f.path).toBe('recordings/kick-short.md');
    const lib = read({ 'recordings/kick.md': KICK, [f.path]: text(f) });
    expect(lib.problems).toEqual([]);
    const edit = lib.pages.get('recordings/kick-short');
    expect(edit).toMatchObject({
      kind: 'recording',
      title: 'Kick short',
      attachment: 'kick.wav',
      hash: A,
      source: { page: 'recordings/kick' },
      recipe: { start: 100, end: 900, gain: -3 },
      added: '2026-12-05',
      tags: ['drum'],
    });
    // the same file with its own recipe is another item, not one kept twice
    expect(lib.duplicates.size).toBe(0);
  });

  it('takes a free name, and writes no recipe that changes nothing', () => {
    const f = editPage(kick(), KICK, { start: 0, end: 1000 }, { title: 'Kick', taken: (n) => n === 'recordings/kick' });
    if ('problem' in f) throw new Error(f.problem);
    expect(f.path).toBe('recordings/kick-2.md');
    expect(text(f)).not.toContain('recipe:');
    // the same file and no recipe: one item, kept twice
    expect(read({ 'recordings/kick.md': KICK, [f.path]: text(f) }).duplicates.size).toBe(1);
  });
});

describe('the original overwritten', () => {
  it('keeps its other keys and its prose, its recipe replaced or gone', () => {
    const r = withRecipe(KICK, { reverse: true });
    if ('problem' in r) throw new Error(r.problem);
    expect(r.text).toContain('reverse: true');
    expect(r.text).toContain('Deep.');
    const back = withRecipe(r.text, {});
    if ('problem' in back) throw new Error(back.problem);
    expect(back.text).not.toContain('recipe:');
  });
});

describe('an effect in a recipe', () => {
  it('is written as a map in a fixed order and read back by version 5', () => {
    const r = withRecipe(KICK, { gain: -3, effect: { room: 0.4, lpf: 800 } });
    if ('problem' in r) throw new Error(r.problem);
    expect(r.text).toContain('recipe:\n  gain: -3\n  effect:\n    lpf: 800\n    room: 0.4\n');
    const lib = readLibrary({ 'universe.md': '---\nformat: cell-universe/5\n---\n', 'recordings/kick.md': r.text }, ['recordings/kick.wav']);
    expect(lib.problems).toEqual([]);
    expect(lib.pages.get('recordings/kick')).toMatchObject({ recipe: { gain: -3, effect: { lpf: 800, room: 0.4 } } });
  });
});

describe('the file overwritten', () => {
  const wav = { bytes: new Uint8Array([1, 2, 3]), hash: B, rate: 44100, frames: 700, bits: 32 };
  it('writes the bytes where the file was, the audio keys as they are now, no recipe, the rest kept', () => {
    const withR = withRecipe(KICK, { start: 100, effect: { room: 0.3 } });
    if ('problem' in withR) throw new Error(withR.problem);
    const files = overwrittenPage(kick(), withR.text, wav);
    if ('problem' in files) throw new Error(files.problem);
    expect(files.map((f) => f.path)).toEqual(['recordings/kick.wav', 'recordings/kick.md']);
    expect(files[0]!.data).toBe(wav.bytes);
    const md = text(files[1]!);
    expect(md).not.toContain('recipe:');
    expect(md).toContain('Deep.');
    expect(read({ 'recordings/kick.md': md }).pages.get('recordings/kick')).toMatchObject({
      title: 'Kick',
      tags: ['drum'],
      attachment: 'kick.wav',
      hash: B,
      rate: 44100,
      bits: 32,
      frames: 700,
      channels: 1,
      recipe: {},
    });
  });

  it('writes a file of its own beside, its embed following, where another page plays the same file', () => {
    const files = overwrittenPage(kick(), KICK, wav, 'kick-edited.wav');
    if ('problem' in files) throw new Error(files.problem);
    expect(files.map((f) => f.path)).toEqual(['recordings/kick-edited.wav', 'recordings/kick.md']);
    expect(text(files[1]!)).toContain('![Kick](kick-edited.wav)');
    expect(text(files[1]!)).toContain('attachment: kick-edited.wav');
  });
});

describe('a recording chopped', () => {
  it('slices the stretch the recipe keeps at the cuts inside it, keeping its other edits', () => {
    expect(slices({ start: 100, end: 900, gain: -2, fadeOut: 500 }, 1000, [50, 300, 600, 300, 950])).toEqual([
      { start: 100, end: 300, gain: -2, fadeOut: 200 },
      { start: 300, end: 600, gain: -2, fadeOut: 300 },
      { start: 600, end: 900, gain: -2, fadeOut: 300 },
    ]);
    expect(slices({}, 1000, [])).toEqual([{ start: 0, end: 1000 }]);
  });

  it('leaves a dead band out, its edges the slices either side, and lays `each` over every slice', () => {
    expect(slices({ start: 100, end: 900 }, 1000, [[300, 400], 600, [550, 650], [50, 150]], { normalise: true, fadeIn: 30 })).toEqual([
      { start: 150, end: 300, normalise: true, fadeIn: 30 },
      { start: 400, end: 550, normalise: true, fadeIn: 30 },
      { start: 650, end: 900, normalise: true, fadeIn: 30 },
    ]);
    expect(
      slices({}, 1000, [
        [0, 200],
        [800, 1000],
      ]),
    ).toEqual([{ start: 200, end: 800 }]);
  });

  it("takes each slice's own title and tags", () => {
    const files = slicePages(kick(), KICK, [{ recipe: { end: 500 }, title: 'Kick 1 kick', tags: ['drum', 'kick'] }], { title: 'Kick', taken: () => false });
    if ('problem' in files) throw new Error(files.problem);
    expect(files[0]!.path).toBe('recordings/kick-1-kick.md');
    expect(text(files[0]!)).toMatch(/tags:[\s\S]*drum[\s\S]*kick/);
  });

  it('becomes an edit per slice, numbered, none named twice', () => {
    const files = slicePages(kick(), KICK, slices({}, 1000, [500]), { title: 'Kick', taken: (n) => n === 'recordings/kick' });
    if ('problem' in files) throw new Error(files.problem);
    expect(files.map((f) => f.path)).toEqual(['recordings/kick-1.md', 'recordings/kick-2.md']);
    const lib = read(Object.fromEntries([['recordings/kick.md', KICK], ...files.map((f) => [f.path, text(f)])]));
    expect([...lib.pages.values()].filter(isItem).map((p) => p.recipe)).toEqual([{}, { end: 500 }, { start: 500 }]);
  });
});

describe('an edit bounced', () => {
  it('is a page with a file of its own, no recipe, its source the original', () => {
    const bytes = new Uint8Array([1, 2, 3]);
    const files = bouncedPage(kick(), KICK, { bytes, hash: B, rate: 48000, frames: 800 }, { title: 'Kick short', taken: () => false });
    if ('problem' in files) throw new Error(files.problem);
    expect(files.map((f) => f.path)).toEqual(['recordings/kick-short.wav', 'recordings/kick-short.md']);
    expect(files[0]!.data).toBe(bytes);
    const page = read({ 'recordings/kick-short.md': text(files[1]!) }).pages.get('recordings/kick-short');
    expect(page).toMatchObject({ attachment: 'kick-short.wav', hash: B, frames: 800, channels: 1, recipe: {}, source: { page: 'recordings/kick' } });
  });

  it("records a resampled bounce's rate and bits, and says it was resampled", () => {
    const files = bouncedPage(kick(), KICK, { bytes: new Uint8Array(8), hash: B, rate: 46875, frames: 977, bits: 32 }, { title: 'Kick EP', taken: () => false });
    if ('problem' in files) throw new Error(files.problem);
    const md = text(files[1]!);
    expect(read({ 'recordings/kick-ep.md': md }).pages.get('recordings/kick-ep')).toMatchObject({ rate: 46875, bits: 32, frames: 977 });
    expect(md).toContain('resampled to 46875 Hz');
  });
});
