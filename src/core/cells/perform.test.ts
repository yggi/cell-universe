import { codeShifts, compileSource, createPlayer, pieceAudio, pieceMidi, writeMidi, writePiece } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { describe, expect, it } from 'vitest';
import { readMidi } from '../midi/smf';
import { SEED_DEFAULTS, SEED_KIT_MEMBERS, SEED_PITCHED, SEED_STRUCK, seedKit } from '../seed/instruments';
import { SEED_PPQ, SEED_SCORES } from '../seed/scores';
import { layerOf } from './cells';
import { knobsOf } from '@yggi/cells/edit';
import { knobAddress, knobCellOf, membersOf, panelOf, performancePiece, rangeOf, type CellsVoice } from './perform';
import { instrumentOf } from './through';

const kit = seedKit(
  (r) =>
    `sha256:${r
      .padEnd(64, '0')
      .replace(/[^0-9a-f]/g, '0')
      .slice(0, 64)}`,
);
const all = [...SEED_PITCHED, kit, ...SEED_DEFAULTS, ...SEED_STRUCK];
const pageOf = (i: (typeof all)[number]) => writePiece({ frontmatter: { id: i.id, kind: 'instrument', engine: 'cells' }, text: i.text, prose: i.about });
const filed = layerOf(all.map((i) => ({ name: `instruments/seed/${i.slug}`, text: pageOf(i) })));
const resolve = resolverOf(filed.layer);
const score = (slug: string) => SEED_SCORES.find((s) => s.slug === slug)!;
const voiceOf = (slug: string, instrument: string, knobs?: Record<string, number>): CellsVoice => {
  const s = score(slug);
  const drums = s.tags.includes('drums');
  return { notes: s.notes.map((n) => ({ ...n, track: 0 })), instrument, drums, ...(knobs ? { knobs } : {}), ...(drums ? { members: membersOf(kit.text) } : {}) };
};
const piece = (voices: CellsVoice[]) => {
  const r = performancePiece({ ppq: SEED_PPQ, micros: 500000, end: Math.max(...voices.map((v) => Math.max(...v.notes.map((n) => n.tick + n.ticks)))), title: 'Test', voices });
  if ('problem' in r) throw new Error(r.problem);
  return r.text;
};
const compiled = (text: string) => {
  const r = compileSource(text, undefined, { resolve });
  const errors = r.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message);
  if (errors.length) throw new Error(`${errors.join('; ')}\n${text}`);
  return r;
};
const keysOf = (text: string, seconds: number) => {
  const r = compiled(text);
  const f = readMidi(writeMidi(pieceMidi(r, codeShifts(r), r.off, 'x', { seconds }).smf));
  if ('problem' in f) throw new Error(f.problem);
  return [...new Set(f.notes.map((n) => n.key))].sort((a, b) => a - b);
};
const keysIn = (slug: string) => [...new Set(score(slug).notes.map((n) => n.key))].sort((a, b) => a - b);
/** How bright a render is: the mean step between samples over the mean level. */
const brightness = (text: string) => {
  const r = compiled(text);
  const x = pieceAudio(r, codeShifts(r), { seconds: 2 }).mix[0];
  let d = 0;
  let l = 0;
  for (let i = 1; i < x.length; i++) ((d += Math.abs(x[i]! - x[i - 1]!)), (l += Math.abs(x[i]!)));
  return d / l;
};

describe('the seed’s instruments of cells (decision 105)', () => {
  it('are fragments cells files, each the instrument its page is', () => {
    expect(filed.left).toEqual([]);
    for (const i of all) expect(instrumentOf(pageOf(i))).toBe(i.id);
  });
  it('each pitched one has a panel of knobs, shares from 0 to 1; the kit none', () => {
    for (const i of SEED_PITCHED) {
      const knobs = panelOf(i.text, { resolve });
      expect(knobs.length, i.slug).toBeGreaterThanOrEqual(2);
      for (const k of knobs) (expect(k.value).toBeGreaterThanOrEqual(0), expect(k.value).toBeLessThanOrEqual(1));
    }
    expect(panelOf(kit.text, { resolve })).toEqual([]);
    expect(membersOf(kit.text)).toEqual(SEED_KIT_MEMBERS.map((m) => m.name));
  });
  it('turns most knobs live, each instrument at least one, and says where each sounds good (cells’ decision 123)', () => {
    const live = Object.fromEntries(SEED_PITCHED.map((i) => [i.slug, panelOf(i.text, { resolve }).map((k) => `${k.name}${k.live ? '' : ' (a load)'}`)]));
    expect(live).toEqual({
      'saw-bass': ['cutoff', 'res'],
      'square-lead': ['cutoff', 'echo'],
      'soft-pad': ['cutoff', 'attack (a load)'],
      'fm-piano': ['tone', 'decay (a load)'],
    });
    for (const i of SEED_PITCHED) expect(rangeOf(i.text, { resolve }), i.slug).not.toBeNull();
    expect(rangeOf(kit.text)).toBeNull();
  });
});

describe('the rest of the seed’s default instruments (#272)', () => {
  const pitched = SEED_DEFAULTS.filter((i) => !i.tags.includes('drums') && !i.tags.includes('fx'));
  it('each has a panel of knobs, shares from 0 to 1, and a range where it sounds good', () => {
    for (const i of SEED_DEFAULTS) {
      const knobs = panelOf(i.text, { resolve });
      expect(knobs.length, i.slug).toBeGreaterThanOrEqual(2);
      for (const k of knobs) (expect(k.value).toBeGreaterThanOrEqual(0), expect(k.value).toBeLessThanOrEqual(1));
    }
    for (const i of pitched) expect(rangeOf(i.text, { resolve }), i.slug).not.toBeNull();
  });
  it('plays every melodic seed score as written on each pitched one, and every drum score on the drum kit', () => {
    for (const i of pitched)
      for (const s of SEED_SCORES.filter((x) => !x.tags.includes('drums'))) expect(keysOf(piece([voiceOf(s.slug, i.id)]), 8), `${s.slug} on ${i.slug}`).toEqual(keysIn(s.slug));
    const drums = SEED_DEFAULTS.find((i) => i.slug === 'drum-kit')!;
    for (const s of SEED_SCORES.filter((x) => x.tags.includes('drums')))
      expect(keysOf(piece([{ ...voiceOf(s.slug, drums.id), members: membersOf(drums.text) }]), 4), s.slug).toEqual(keysIn(s.slug));
  });
});

/** A render's strongest partial from 50 Hz to 2 kHz, in Hz: 32768 frames from 50 ms in, by FFT, its peak placed between bins by a parabola. */
function pitchOf(x: Float32Array, rate: number): number {
  const n = 32768;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  re.set(x.subarray(Math.round(rate * 0.05), Math.round(rate * 0.05) + n));
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) (([re[i], re[j]] = [re[j]!, re[i]!]), ([im[i], im[j]] = [im[j]!, im[i]!]));
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len)
      for (let k = 0; k < len / 2; k++) {
        const [c, s] = [Math.cos(a * k), Math.sin(a * k)];
        const [p, q] = [i + k, i + k + len / 2];
        const [tr, ti] = [re[q]! * c - im[q]! * s, re[q]! * s + im[q]! * c];
        ((re[q] = re[p]! - tr), (im[q] = im[p]! - ti), (re[p] = re[p]! + tr), (im[p] = im[p]! + ti));
      }
  }
  const mag = (k: number) => Math.hypot(re[k]!, im[k]!);
  let best = 0;
  for (let k = Math.ceil((50 * n) / rate); k < (2000 * n) / rate; k++) if (mag(k) > mag(best)) best = k;
  const [l, m, r] = [mag(best - 1), mag(best), mag(best + 1)];
  return ((best + (0.5 * (l - r)) / (l - 2 * m + r)) * rate) / n;
}

describe('the seed’s struck instruments: resonators of cells', () => {
  it('have no knobs, and a range where each sounds', () => {
    for (const i of SEED_STRUCK) {
      expect(panelOf(i.text, { resolve }), i.slug).toEqual([]);
      expect(rangeOf(i.text, { resolve }), i.slug).not.toBeNull();
    }
  });
  // (one note at every fourth semitone of each range, 1 s each: seconds on a slow runner, so its own budget)
  it('sound every fourth key of their range in tune, their strongest partial within 10 cents of it', () => {
    for (const i of SEED_STRUCK) {
      const { lo, hi } = rangeOf(i.text, { resolve })!;
      for (let key = lo; key <= hi; key += 4) {
        const text = piece([{ notes: [{ key, tick: 0, ticks: SEED_PPQ, velocity: 100, channel: 0, track: 0 }] as never, instrument: i.id, drums: false }]);
        const r = compiled(text);
        const f = pitchOf(pieceAudio(r, codeShifts(r), { seconds: 1, sampleRate: 48000 }).mix[0], 48000);
        expect(Math.abs(1200 * Math.log2(f / (440 * 2 ** ((key - 69) / 12)))), `${i.slug} at ${key}`).toBeLessThan(10);
      }
    }
  }, 60_000);
});

describe('a performance’s cells voices as one piece (decision 105)', () => {
  it('plays every melodic seed score on every pitched instrument as written, absolute', () => {
    for (const i of SEED_PITCHED)
      for (const s of SEED_SCORES.filter((x) => !x.tags.includes('drums'))) expect(keysOf(piece([voiceOf(s.slug, i.id)]), 8), `${s.slug} on ${i.slug}`).toEqual(keysIn(s.slug));
  });
  it('plays every drum score on the kit, a drum it lacks taken from cells’ kit', () => {
    for (const s of SEED_SCORES.filter((x) => x.tags.includes('drums'))) expect(keysOf(piece([voiceOf(s.slug, kit.id)]), 4), s.slug).toEqual(keysIn(s.slug));
  });
  it('plays several voices together, each on its own instrument', () => {
    const text = piece([voiceOf('bassline-root-fifth', 'seed_saw_bass'), voiceOf('chords-am-f-c-g', 'seed_soft_pad'), voiceOf('drums-breakbeat', kit.id)]);
    expect(text).toMatch(/&v1Voice loop=C4 from seed_saw_bass/);
    expect(text).toMatch(/&v2Voice loop=C4 from seed_soft_pad/);
    expect(text).toMatch(/from seed_kit/);
    expect(keysOf(text, 8)).toEqual([...new Set([...keysIn('bassline-root-fifth'), ...keysIn('chords-am-f-c-g'), ...keysIn('drums-breakbeat')])].sort((a, b) => a - b));
  });
  it('writes a voice’s knobs as its from line’s arguments, each turned by its address, and a knob’s two ends sound apart', () => {
    const dark = piece([voiceOf('bassline-root-fifth', 'seed_saw_bass', { cutoff: 0 })]);
    const bright = piece([voiceOf('bassline-root-fifth', 'seed_saw_bass', { cutoff: 1 })]);
    expect(dark).toContain('from seed_saw_bass(cutoff=0)');
    expect(dark).not.toMatch(/&v1\w+ free\(/);
    const knobs = knobsOf(compiled(dark));
    expect(knobs.map((k) => k.cell)).toEqual([knobCellOf('v1', 'cutoff'), knobCellOf('v1', 'res')]);
    expect(knobs.map((k) => [k.address, k.value, k.live])).toEqual([
      [knobAddress('v1', 'cutoff'), 0, true],
      [knobAddress('v1', 'res'), 0.3, true],
    ]);
    expect(brightness(bright)).toBeGreaterThan(brightness(dark) * 1.2);
  });
  // it renders every knob of four instruments at both ends, 2 s each: seconds on a slow runner, so its own budget
  it('sounds each pitched instrument’s knobs apart at their two ends', () => {
    const plays: Record<string, string> = {
      seed_saw_bass: 'bassline-root-fifth',
      seed_square_lead: 'melody-a-minor',
      seed_soft_pad: 'chords-am-f-c-g',
      seed_fm_piano: 'arpeggio-broken-chords',
    };
    for (const i of SEED_PITCHED)
      for (const k of panelOf(i.text, { resolve })) {
        const at = (v: number) => {
          const r = compiled(piece([voiceOf(plays[i.id]!, i.id, { [k.name]: v })]));
          return pieceAudio(r, codeShifts(r), { seconds: 2 }).mix[0];
        };
        const [a, b] = [at(0), at(1)];
        let diff = 0;
        for (let j = 0; j < a.length; j++) diff += Math.abs(a[j]! - (b[j] ?? 0));
        expect(diff / a.length, `${i.id}.${k.name}`).toBeGreaterThan(1e-3);
      }
  }, 30_000);
  it('says its lap, its bars at its tempo, and goes round with no end when asked, for a live player to loop (#156)', () => {
    const s = score('bassline-root-fifth');
    const p = { ppq: SEED_PPQ, micros: 400000, end: s.end, title: 'x', voices: [voiceOf(s.slug, 'seed_saw_bass')] };
    const once = performancePiece(p);
    const round = performancePiece({ ...p, endless: true });
    if ('problem' in once || 'problem' in round) throw new Error('no piece');
    // (four bars of 4/4 at 150 BPM)
    expect(once.lap).toBeCloseTo(6.4, 6);
    expect(round.lap).toBe(once.lap);
    expect(once.text).toMatch(/ laps=4\b/);
    expect(round.text).not.toMatch(/ laps=\d/);
    const notesIn = (text: string, seconds: number) => {
      const r = compiled(text);
      return pieceMidi(r, codeShifts(r), r.off, 'x', { seconds }).smf.tracks.flatMap((t) => t.notes).length;
    };
    expect(notesIn(round.text, 12.8)).toBe(2 * notesIn(once.text, 12.8));
  });
  it('turns a voice’s knob on cells’ live player by the cell it names, with nothing compiled again (#156)', () => {
    const s = score('bassline-root-fifth');
    const r = performancePiece({ ppq: SEED_PPQ, micros: 500000, end: s.end, title: 'x', voices: [voiceOf(s.slug, 'seed_saw_bass', { cutoff: 0.1 })], endless: true });
    if ('problem' in r) throw new Error(r.problem);
    const level = (x: Float32Array) => {
      let d = 0;
      let l = 0;
      for (let i = 1; i < x.length; i++) ((d += Math.abs(x[i]! - x[i - 1]!)), (l += Math.abs(x[i]!)));
      return d / l;
    };
    const player = createPlayer({ sampleRate: 48000, compile: { resolve } });
    expect(player.load(r.text).ok).toBe(true);
    // (a load compiles its text, and twice more for its tempo's free(), which a set moves: cells' decision 127)
    const loaded = player.stats().compiles;
    const dark = level(player.render(48000).mix[0]);
    expect(player.knobs).toContain(knobCellOf('v1', 'cutoff'));
    expect(player.knob(knobCellOf('v1', 'cutoff'), 1)).toBe(true);
    player.render(4800);
    const bright = level(player.render(48000).mix[0]);
    expect(bright).toBeGreaterThan(dark * 1.2);
    expect(player.stats()).toMatchObject({ compiles: loaded, builtWhilePlaying: 0 });
  });
  it('says why when no voice is of cells', () => {
    expect(performancePiece({ ppq: 96, micros: 500000, end: 0, title: 'x', voices: [] })).toHaveProperty('problem');
  });
});

describe('a voice’s strip in the piece (decision 184, #350 step 6)', () => {
  const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
  const heard = (text: string) => {
    const r = compiled(text);
    return pieceAudio(r, codeShifts(r), { seconds: 2 }).mix;
  };
  const bass = voiceOf('bassline-root-fifth', 'seed_saw_bass');
  const beat = voiceOf('drums-breakbeat', kit.id);

  it('leaves a piece as it was where every strip is as played', () => {
    expect(piece([{ ...bass, level: 1, pan: 0 }, beat])).toBe(piece([bass, beat]));
  });

  it('scales a voice’s lines in the mix by its level, the others kept', () => {
    const full = piece([bass, beat]);
    const half = piece([{ ...bass, level: 0.5 }, beat]);
    const mixOf = (t: string) => t.split('\n').find((l) => l.startsWith('&out '))!;
    expect(mixOf(full)).toMatch(/&v1Voice \* \.25/);
    expect(mixOf(half)).toMatch(/&v1Voice \* 0\.125/);
    expect(mixOf(half).replace(/&v1Voice \* [\d.]+/, '')).toBe(mixOf(full).replace(/&v1Voice \* [\d.]+/, ''));
    const a = rms(heard(piece([bass]))[0]!);
    const b = rms(heard(piece([{ ...bass, level: 0.5 }]))[0]!);
    expect(b / a).toBeCloseTo(0.5, 1);
    expect(rms(heard(piece([{ ...bass, level: 0 }]))[0]!)).toBe(0);
  });

  it('pans a voice’s lines, a drum voice’s too', () => {
    const left = heard(piece([{ ...bass, pan: -1 }]));
    expect(rms(left[1]!)).toBeLessThan(rms(left[0]!) * 0.05);
    const text = piece([bass, { ...beat, pan: 1 }]);
    expect(text).toMatch(/^&v2 pan=1 step=/m);
    expect(text).not.toMatch(/^&v1 pan=/m);
  });
});
