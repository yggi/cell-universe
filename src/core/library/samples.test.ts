import { describe, expect, it } from 'vitest';
import { FORMAT, readLibrary } from '../format/library';
import { encodeWavFloat32 } from '../wav';
import { samplePages } from './samples';

const sha256 = async (b: Uint8Array) => Buffer.from(await crypto.subtle.digest('SHA-256', b as BufferSource)).toString('hex');

describe('a take as a recording page', () => {
  it('keeps the file raw, its gain in the recipe, its source and note, and reads back with no problem', async () => {
    const bytes = encodeWavFloat32([Float32Array.of(0, 0.25, -0.25, 0), Float32Array.of(0, 0.1, -0.1, 0)], 48000);
    const got = await samplePages(
      { name: 'take.wav', bytes },
      {
        dir: 'recordings/takes',
        sha256,
        added: '2026-12-05T12:00:00Z',
        tags: ['recorded'],
        title: 'Take 2026-12-05 12.00',
        recipe: { gain: 6 },
        source: 'input: USB Audio',
        note: 'Recorded from USB Audio.',
        taken: () => false,
      },
    );
    if ('problem' in got) throw new Error(got.problem);
    const [wav, page] = got.files;
    expect(wav!.data).toBe(bytes);
    const texts = { 'universe.md': `---\nformat: ${FORMAT}\n---\n`, [page!.path]: page!.data as string };
    const library = readLibrary(texts, [wav!.path]);
    expect(library.problems).toEqual([]);
    const item = [...library.pages.values()].find((p) => p.title === 'Take 2026-12-05 12.00');
    expect(item).toMatchObject({ kind: 'recording', recipe: { gain: 6 }, source: { text: 'input: USB Audio' }, bits: 32, channels: 2, frames: 4 });
    expect(page!.data).toContain('Recorded from USB Audio.');
  });

  it('keeps the note an instrument was sampled at (decision 128)', async () => {
    const bytes = encodeWavFloat32([Float32Array.of(0, 0.25)], 48000);
    const got = await samplePages({ name: 'c2.wav', bytes }, { dir: 'recordings/rendered/saw-bass', sha256, title: 'Saw bass C2', pitch: 36, taken: () => false });
    if ('problem' in got) throw new Error(got.problem);
    const page = got.files[1]!;
    expect(page.data).toContain('note: 36');
    const library = readLibrary({ 'universe.md': `---\nformat: ${FORMAT}\n---\n`, [page.path]: page.data as string }, [got.files[0]!.path]);
    expect(library.problems).toEqual([]);
    expect([...library.pages.values()].find((p) => p.title === 'Saw bass C2')?.meta.note).toBe(36);
  });

  it('takes a free name when given what is taken: two takes in one second', async () => {
    const bytes = encodeWavFloat32([Float32Array.of(0, 0.25)], 48000);
    const options = { dir: 'recordings/takes', sha256, title: 'Take 2026-12-06 14.03.22', taken: () => false };
    const first = await samplePages({ name: 't.wav', bytes }, options);
    const second = await samplePages({ name: 't.wav', bytes }, { ...options, taken: (n) => n === 'recordings/takes/take-2026-12-06-14-03-22' });
    if ('problem' in first || 'problem' in second) throw new Error('no page');
    expect(first.files.map((f) => f.path)).toEqual(['recordings/takes/take-2026-12-06-14-03-22.wav', 'recordings/takes/take-2026-12-06-14-03-22.md']);
    expect(second.files.map((f) => f.path)).toEqual(['recordings/takes/take-2026-12-06-14-03-22-2.wav', 'recordings/takes/take-2026-12-06-14-03-22-2.md']);
  });
});
