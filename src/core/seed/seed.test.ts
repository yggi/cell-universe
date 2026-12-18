import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { FORMAT, isItem, readLibrary } from '../format/library';
import { decodeWav } from '../wav';
import { readMidi } from '../midi/smf';
import { engineCells, eventEngineOf } from '../events/processors';
import { runCellsProcessor } from '../cells/events';
import { featuresOf, suggestTags } from '../audio/features';
import { readCells } from '../cells/cells';
import { instrumentOf } from '../cells/through';
import { isPerformancePage } from '../perform/performance';
import { scorePartsOf } from '../midi/parts';
import { performanceOf } from '../perform/performance';
import {
  SEED_CELLS_PROCESSORS,
  SEED_DEFAULTS,
  SEED_INSTRUMENTS,
  SEED_PITCHED,
  SEED_KEYS_PROCESSORS,
  SEED_AUDIO_PROCESSORS,
  SEED_PIECES,
  SEED_PROCESSORS,
  SEED_RECORDINGS,
  SEED_SCORES,
  SEED_SOURCE,
  isSeed,
  seedFiles,
  seedToAdd,
} from '.';
import { seedFilesOnce } from '../../../tools/seed-files';

const sha256 = async (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** The seed as a library: what a test reads as a fixture. */
async function seedLibrary() {
  const files = await seedFilesOnce();
  const texts: Record<string, string> = { 'universe.md': `---\nformat: ${FORMAT}\ntitle: Seed\n---\n` };
  for (const f of files) if (typeof f.data === 'string') texts[f.path] = f.data;
  return {
    files,
    library: readLibrary(
      texts,
      files.map((f) => f.path),
    ),
  };
}

describe('the seed', () => {
  it('reads as a library with no problem: every recording, score and processor a page, its source what brought it', async () => {
    const { library } = await seedLibrary();
    expect(library.problems).toEqual([]);
    const pages = [...library.pages.values()];
    const kinds = (k: string) => pages.filter((p) => p.kind === k);
    expect(kinds('recording')).toHaveLength(SEED_RECORDINGS.length);
    expect(kinds('score')).toHaveLength(SEED_SCORES.length + SEED_PIECES.length);
    expect(kinds('processor')).toHaveLength(SEED_PROCESSORS.length + SEED_CELLS_PROCESSORS.length + SEED_KEYS_PROCESSORS.length + SEED_AUDIO_PROCESSORS.length);
    // (a piece's performance is a play, decision 184)
    expect(kinds('play')).toHaveLength(SEED_PIECES.length);
    expect(library.pages.get('processors/seed/tape-echo')?.meta).toMatchObject({ stream: 'audio', engine: 'cells' });
    expect(kinds('instrument')).toHaveLength(SEED_INSTRUMENTS.length);
    // (no crate gathers them: each page's source names what brought it, #272)
    expect(kinds('crate')).toEqual([]);
    // (a performance's source is the score it performs, decision 069: the seed's are of the seed's pieces)
    const performances = pages.filter((p) => isPerformancePage(p));
    expect(performances.map((p) => p.meta.source)).toEqual(SEED_PIECES.map((x) => `[[scores/seed/pieces/${x.slug}]]`));
    expect(pages.filter((p) => !performances.includes(p)).every((p) => isSeed(p) && String(p.meta.source).startsWith(`${SEED_SOURCE}, brought by `))).toBe(true);
    expect(library.pages.get('recordings/seed/drums/kick')?.meta.source).toBe(`${SEED_SOURCE}, brought by the samples engine`);
    expect(library.pages.get('instruments/seed/saw-bass')?.meta.source).toBe(`${SEED_SOURCE}, brought by the cells engine`);
  });

  it('its instruments are fragments of cells, each read by cells, an instrument of engine cells, filed by its id (decision 105)', async () => {
    const { files, library } = await seedLibrary();
    for (const i of SEED_INSTRUMENTS) {
      const text = files.find((f) => f.path === `instruments/seed/${i.slug}.md`)!.data as string;
      const read = readCells(text);
      expect('problems' in read ? read.problems : [], i.slug).toEqual([]);
      expect(instrumentOf(text)).toBe(i.id);
      const page = library.pages.get(`instruments/seed/${i.slug}`);
      expect(page && isItem(page) && [page.kind, page.engine, page.cells?.role]).toEqual(['instrument', 'cells', 'fragment']);
    }
  });

  it('performs each of its three pieces on its default instruments: every part on the one for what its voice’s instrument of cells plays, a piece that takes none by range (decision 105, #272)', async () => {
    const { files, library } = await seedLibrary();
    expect(SEED_PIECES.map((p) => p.key)).toEqual(['zell', 'ensemble', 'bwv847']);
    const defaults = new Set([...SEED_PITCHED, ...SEED_DEFAULTS].map((i) => `instruments/seed/${i.slug}`).concat('instruments/seed/seed-kit'));
    for (const p of SEED_PIECES) {
      const midi = readMidi(files.find((f) => f.path === `scores/seed/pieces/${p.slug}.mid`)!.data as Uint8Array);
      if ('problem' in midi) throw new Error(midi.problem);
      const parts = scorePartsOf(midi);
      expect(parts.length, p.slug).toBeGreaterThanOrEqual(3);
      const { voicings } = performanceOf(library.pages.get(`processors/seed/${p.slug}-performed`)!.meta);
      expect(
        voicings.map((v) => v.part),
        p.slug,
      ).toEqual(parts.map((x) => x.id));
      for (const v of voicings) expect(defaults.has(v.to), `${p.slug} ${v.part} on ${v.to}`).toBe(true);
      for (const x of parts.filter((x) => x.drums)) expect(voicings.find((v) => v.part === x.id)?.to).toBe('instruments/seed/drum-kit');
    }
    expect(performanceOf(library.pages.get('processors/seed/zellulaere-aktivitaet-performed')!.meta).voicings.map((v) => v.to.split('/').pop())).toEqual([
      'saw-bass',
      'stab',
      'square-lead',
      'drum-kit',
      'drum-kit',
    ]);
    // (no copy of cells' own instruments is left: cells' repository brings those)
    expect([...library.pages.keys()].some((n) => n.startsWith('instruments/seed/cells-'))).toBe(false);
  });

  it('has drums and a few of each other kind of sound, and each kind of score', () => {
    const folders = SEED_RECORDINGS.map((r) => r.folder);
    expect(folders.filter((f) => f === 'drums').length).toBeGreaterThanOrEqual(8);
    for (const f of ['leads', 'pads', 'basses', 'fx'] as const) expect(folders.filter((x) => x === f).length).toBeGreaterThanOrEqual(2);
    for (const t of ['melody', 'bassline', 'drums', 'arpeggio', 'chords']) expect(SEED_SCORES.filter((s) => s.tags.includes(t)).length).toBeGreaterThanOrEqual(2);
  });

  it('makes WAV files that decode, peak below full scale, and end in silence', async () => {
    const { files } = await seedLibrary();
    for (const r of SEED_RECORDINGS) {
      const f = files.find((x) => x.path.endsWith(`/${r.folder}/${r.slug}.wav`))!;
      const wav = decodeWav(f.data as Uint8Array);
      if ('problem' in wav) throw new Error(wav.problem);
      const s = wav.channels[0]!;
      expect(wav.rate, r.slug).toBe(44100);
      const peak = s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
      expect(peak, r.slug).toBeGreaterThan(0.5);
      expect(peak, r.slug).toBeLessThan(0.95);
      expect(Math.abs(s[s.length - 1]!), r.slug).toBeLessThan(0.001);
    }
  });

  it('its drums are heard as drums by the features’ guesses', () => {
    const guess = (slug: string) => suggestTags(featuresOf(SEED_RECORDINGS.find((x) => x.slug === slug)!.make(), 44100)).map((s) => s.tag);
    expect(guess('kick')).toContain('kick');
    expect(guess('snare')).toContain('snare');
    expect(guess('closed-hat')).toContain('hat');
    expect(guess('sub-bass-a1')).toContain('note/a1');
  });

  it('makes MIDI files that read back as their notes', async () => {
    const { files } = await seedLibrary();
    for (const s of SEED_SCORES) {
      const f = files.find((x) => x.path === `scores/seed/${s.slug}.mid`)!;
      const m = readMidi(f.data as Uint8Array);
      if ('problem' in m) throw new Error(m.problem);
      expect(m.notes.length, s.slug).toBe(s.notes.length);
      expect(m.end, s.slug).toBe(s.end);
    }
  });

  it('is the same bytes every time it is made', async () => {
    const a = await seedFilesOnce();
    const b = await seedFiles(sha256);
    expect(a.map((f) => f.data)).toEqual(b.map((f) => f.data));
  });

  it('adds only what a library lacks', async () => {
    const all = await seedFilesOnce();
    const kept = new Set(['recordings/seed/drums/kick.md', 'recordings/seed/drums/kick.wav']);
    const add = await seedToAdd(sha256, (p) => kept.has(p));
    expect(add).toHaveLength(all.length - 2);
    expect(add.some((f) => kept.has(f.path))).toBe(false);
  });

  it('its processors run over its chords: the arpeggiator in sixteenths, the sequence two octaves under', async () => {
    const { files, library } = await seedLibrary();
    const bytes = files.find((f) => f.path === 'scores/seed/chords-am-f-c-g.mid')!.data as Uint8Array;
    const chords = readMidi(bytes);
    if ('problem' in chords) throw new Error(chords.problem);
    for (const name of ['processors/seed/arpeggiator-up', 'processors/seed/step-sequencer-acid']) {
      const page = library.pages.get(name)!;
      if (!isItem(page)) throw new Error(name);
      const engine = eventEngineOf(page.engine)!;
      // (its engine's cells piece, decision 066)
      const out = runCellsProcessor(bytes, engineCells(engine, page.meta)!, chords);
      if ('problem' in out) throw new Error(out.problem);
      expect(out.notes.length, name).toBeGreaterThan(30);
      if (name.endsWith('arpeggiator-up')) expect(out.notes.slice(0, 6).map((n) => n.key)).toEqual([57, 60, 64, 69, 72, 76]);
      else expect(out.notes[0]!.key).toBe(57 - 24);
    }
  });
});
