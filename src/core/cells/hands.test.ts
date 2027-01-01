import { createPlayer, writePiece } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { describe, expect, it } from 'vitest';
import { SEED_PITCHED, seedKit } from '../seed/instruments';
import { SEED_CELLS_PROCESSORS } from '../seed';
import { layerOf } from './cells';
import { codeShifts, compileSource, pieceMidi } from '@yggi/cells';
import { HANDS_VOICE, HELD_ARP, handsKnobCell, handsPiece, handsPress, heldPiece, mixedVoices } from './hands';
import { membersOf } from './perform';

const kit = seedKit(
  (r) =>
    `sha256:${r
      .padEnd(64, '0')
      .replace(/[^0-9a-f]/g, '0')
      .slice(0, 64)}`,
);
const all = [...SEED_PITCHED, kit];
const filed = layerOf(
  all.map((i) => ({ name: `instruments/seed/${i.slug}`, text: writePiece({ frontmatter: { id: i.id, kind: 'instrument', engine: 'cells' }, text: i.text, prose: i.about }) })),
);
const resolve = resolverOf(filed.layer);
const peak = (x: Float32Array) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0);

describe('an instrument of cells played by hand (#202 rung 3, cells decision 129)', () => {
  it('plays one head of an instrument of several, renamed its voice: cells’ synthfx by its siren', () => {
    const piece = handsPiece({ instrument: 'synthfx', drums: false, head: 'siren' });
    expect(piece.text).toMatch(new RegExp(`^&${HANDS_VOICE}=siren loop=C4 from synthfx$`, 'm'));
    const player = createPlayer({ sampleRate: 48000, compile: { resolve } });
    expect(player.load(piece.text).ok).toBe(true);
    const press = handsPress(piece, 72, 100)[0]!;
    expect(player.press(press.voice, press.key, press.velocity).ok).toBe(true);
    expect(peak(player.render(24000).mix[0])).toBeGreaterThan(0.005);
  });

  it('presses every voice a head mixes, each as far from the key as it is tuned', () => {
    expect(mixedVoices('seed_saw_bass', { resolve })).toEqual([]);
    const voices = mixedVoices('ensemble_keys', { resolve });
    expect(voices).toEqual([
      { voice: `${HANDS_VOICE}_keysBody`, semitones: expect.closeTo(0, 2) },
      { voice: `${HANDS_VOICE}_keysShine`, semitones: expect.closeTo(12, 2) },
    ]);
    const piece = handsPiece({ instrument: 'ensemble_keys', drums: false, voices });
    const player = createPlayer({ sampleRate: 48000, compile: { resolve } });
    expect(player.load(piece.text).ok).toBe(true);
    const presses = handsPress(piece, 48, 127);
    expect(presses.map((p) => Math.round(p.key!))).toEqual([-12, 0]);
    for (const p of presses) expect(player.press(p.voice, p.key, p.velocity).ok).toBe(true);
    expect(peak(player.render(24000).mix[0])).toBeGreaterThan(0.005);
  });

  it('is its from line alone, silent until a key is pressed, the key sounding from C4 and let go as a note', () => {
    const piece = handsPiece({ instrument: 'seed_saw_bass', drums: false, knobs: { cutoff: 0.4 } });
    expect(piece.text).toMatch(new RegExp(`^&${HANDS_VOICE} loop=C4 from seed_saw_bass\\(cutoff=0\\.4\\)$`, 'm'));
    const player = createPlayer({ sampleRate: 48000, compile: { resolve } });
    expect(player.load(piece.text).ok).toBe(true);
    expect(peak(player.render(4800).mix[0])).toBe(0);
    const press = handsPress(piece, 36, 100)[0]!;
    expect(press).toEqual({ voice: HANDS_VOICE, key: -24, velocity: 100 / 127 });
    expect(player.press(press.voice, press.key, press.velocity).ok).toBe(true);
    expect(peak(player.render(9600).mix[0])).toBeGreaterThan(0.005);
    expect(player.knobs).toContain(handsKnobCell('cutoff'));
    player.release(press.voice, press.key);
    player.render(48000 * 2);
    expect(peak(player.render(4800).mix[0])).toBeLessThan(1e-4);
  });

  it('strikes a kit’s members as pads by the General MIDI note each answers to, and nothing for a note none does', () => {
    const seed = handsPiece({ instrument: 'seed_kit', drums: true, members: membersOf(kit.text, { resolve }) });
    expect(seed.pads?.get(36)).toBe('bd');
    expect(seed.pads?.get(38)).toBe('sd');
    expect(handsPress(seed, 38, 127)).toEqual([{ voice: 'sd', velocity: 1 }]);
    expect(handsPress(seed, 100)).toEqual([]);
    // (cells' own kit heard: the seed's recordings aren't in this test)
    const piece = handsPiece({ instrument: 'gm_kit', drums: true, members: ['bd', 'sd'] });
    const player = createPlayer({ sampleRate: 48000, compile: { resolve } });
    expect(player.load(piece.text).ok).toBe(true);
    expect(player.press('sd', undefined, 1).ok).toBe(true);
    expect(peak(player.render(9600).mix[0])).toBeGreaterThan(0.01);
  });

  it('goes through cells’ arpeggiator over the keys held: a C major triad held a bar is 16 sixteenths, then silence (#158)', () => {
    const piece = handsPiece({ instrument: 'seed_fm_piano', drums: false, through: HELD_ARP });
    expect(piece.held).toBe(true);
    const notes = (keys: number[]) => {
      const r = compileSource(heldPiece(piece, keys), undefined, { resolve });
      expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
      return pieceMidi(r, codeShifts(r), r.off, 'x', { seconds: 2 }).smf.tracks.flatMap((t) => t.notes);
    };
    const held = notes([60, 64, 67]);
    expect(held).toHaveLength(16);
    expect(held.slice(0, 4).map((n) => n.key)).toEqual([60, 64, 67, 60]);
    expect(notes([])).toHaveLength(0);
    const player = createPlayer({ sampleRate: 48000, compile: { resolve } });
    expect(player.load(piece.text).ok).toBe(true);
    expect(peak(player.render(24000).mix[0])).toBe(0);
    expect(player.load(heldPiece(piece, [60, 64, 67])).ok).toBe(true);
    const loud = peak(player.render(48000).mix[0]);
    expect(loud).toBeGreaterThan(0.01);
    // (struck softly, it plays softer: the loudest velocity held is its `&heldLevel`, cells#1116)
    const soft = createPlayer({ sampleRate: 48000, compile: { resolve } });
    expect(soft.load(heldPiece(piece, [60, 64, 67], [40, 30, 20])).ok).toBe(true);
    expect(peak(soft.render(48000).mix[0])).toBeLessThan(loud * 0.5);
  });

  it('goes through a processor’s own piece (#272): the seed’s, over a score or the keys, each its keys held, on the instrument chosen', () => {
    const played: Record<string, number[]> = {};
    // (the Transpose and the Scale lock play over a score's notes: the keys through it are moved here, decision 188)
    for (const p of SEED_CELLS_PROCESSORS.filter((x) => x.slug !== 'transpose' && x.slug !== 'scale-lock')) {
      const piece = handsPiece({ instrument: 'seed_fm_piano', drums: false, piece: p.text });
      expect(piece.held).toBe(true);
      expect(piece.text).toMatch(new RegExp(`^&${HANDS_VOICE} loop=C4 from seed_fm_piano$`, 'm'));
      expect(piece.text).not.toMatch(/&in\b|&inLevel\b| s=saw /);
      const r = compileSource(heldPiece(piece, [57, 60, 64]), undefined, { resolve });
      expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
      played[p.slug] = pieceMidi(r, codeShifts(r), r.off, 'x', { seconds: 2 })
        .smf.tracks.flatMap((t) => t.notes)
        .slice(0, 4)
        .map((n) => n.key);
      const none = compileSource(heldPiece(piece, []), undefined, { resolve });
      expect(pieceMidi(none, codeShifts(none), none.off, 'x', { seconds: 2 }).smf.tracks.flatMap((t) => t.notes)).toHaveLength(0);
    }
    // (A minor held: up two octaves, nothing on the sequencer's steps, the key's seventh on A: cells#1234)
    expect(played).toEqual({
      arpeggiator: [57, 60, 64, 69],
      sequencer: [],
      euclid: [57, 57, 57, 57],
      chords: [57, 60, 64, 67],
    });
  });
});
