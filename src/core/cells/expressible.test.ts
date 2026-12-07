// What cells (at the pinned tag) can express of the seed's processors and instruments, and what it can't: each claim of
// docs/cells-processors.md run, so a new tag of cells that closes a gap fails here and says so.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cellsFromMidi, codeShifts, compileSource, pieceMidi, readMidi as readCellsMidi, writeMidi } from '@yggi/cells';
import { resolverOf } from '@yggi/cells/library';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { readMidi, writeMidi as writeSmf } from '../midi/smf';
import { seedFiles } from '../seed';

const resolve = resolverOf(EMPTY_LAYER);
const sha256 = async (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** A text's errors, or the keys of its first notes as MIDI out sends them. */
function play(text: string, count = 8): number[] | string {
  const r = compileSource(text, undefined, { resolve });
  const errors = r.diagnostics.filter((d) => d.severity === 'error');
  if (errors.length) return errors.map((d) => d.message).join('; ');
  const f = readMidi(writeMidi(pieceMidi(r, codeShifts(r), r.off, 'x', { seconds: 4 }).smf));
  if ('problem' in f) return f.problem;
  return f.notes.slice(0, count).map((n) => n.key);
}

const HOST = `&bar from bar &tempo
&tempo step=120bpm
&key from diatonic(mode=aeolian) A
&harm over=&key step=1m [0,2,4] [-2,0,2] [2,4,6] [-1,1,3]
`;
const out = (line: string, voice = '&lead s=saw loop=C4') => `${voice}\n&out loop=SAMPLE_RATE map=sample [${line}]\n`;

describe('cells expresses, over a harmony written in cells', () => {
  it('an arpeggiator: the chord in force, up over two octaves, in sixteenths', () => {
    expect(play(HOST + '&arp over=&harm step=16n 0 1 2 3 4 5\n' + out('&arp * &lead'), 6)).toEqual([69, 72, 76, 81, 84, 88]);
  });

  it('up and down, written as the steps', () => {
    expect(play(HOST + '&arp over=&harm step=8n 0 1 2 3 2 1\n' + out('&arp * &lead'), 6)).toEqual([69, 72, 76, 81, 76, 72]);
  });

  it('a transposing step sequencer: semitones over the root, read at the harmony’s rate', () => {
    const seq = '&root over=&harm step=&harm 0\n&steps step=16n 0 0 12 0 3 ~ 7 0\n' + out('(&root + &steps) * &bass', '&bass s=saw loop=C2');
    expect(play(HOST + seq, 6)).toEqual([45, 45, 57, 45, 48, 52]);
  });
});

describe('cells expresses, over an outside score', () => {
  it('an arpeggiator over the seed’s chords, held through their bars: imported as a harmony, read in force', async () => {
    const files = await seedFiles(sha256);
    const chords = files.find((f) => f.path === 'scores/seed/chords-am-f-c-g.mid')!.data as Uint8Array;
    const imported = cellsFromMidi(readCellsMidi(chords) as never, 'Chords') as { source: string };
    const line = /^&chords .*$/m.exec(imported.source)![0];
    expect(line).toBe('&chords step=4n [-3,0,4]@4 [-7,-3,0]@4 [-5,0,4]@4 [-5,-1,2]@4');
    const text = `&bar meter("4/4") step=free(120bpm, 72..180) laps=4\n${line}\n&arp over=&chords step=16n 0 1 2 3 4 5\n` + out('&arp * &lead');
    expect(play(text, 8)).toEqual([57, 60, 64, 69, 72, 76, 57, 60]);
  });
  it('an arpeggiator over chords held short of their bar: the chord struck before a rest stays in force (yggi/cells#1052, v0.35.0)', () => {
    // the seed's chords, each a sixteenth short of its bar, as stabs or a staccato part are
    const CH = [
      [57, 60, 64],
      [53, 57, 60],
      [55, 60, 64],
      [55, 59, 62],
    ];
    const notes = CH.flatMap((c, b) => c.map((key) => ({ channel: 0, key, velocity: 88, tick: b * 384, ticks: 384 - 24 })));
    const imported = cellsFromMidi(readCellsMidi(writeSmf({ ppq: 96, name: 'Chords', meter: { numerator: 4, denominator: 4 }, notes, end: 4 * 384 })) as never, 'Chords') as {
      source: string;
    };
    const line = /^&chords .*$/m.exec(imported.source)![0];
    expect(line).toBe('&chords step=16n [-3,0,4]@15 ~ [-7,-3,0]@15 ~ [-5,0,4]@15 ~ [-5,-1,2]@15 ~');
    const text = `&bar meter("4/4") step=free(120bpm, 72..180) laps=4\n${line}\n&arp over=&chords step=16n 0 1 2 3\n` + out('&arp * &lead');
    expect(play(text, 4)).toEqual([57, 60, 64, 69]);
  });
});

describe('cells expresses, of audio', () => {
  it('a compressor on a voice, a threshold and a ratio (yggi/cells#1055, v0.35.0)', () => {
    expect(play(out('&v', '&v s=saw loop=C3 compressor=-30:4'), 1)).toEqual([48]);
  });
});

/** A text's first notes as MIDI out sends them: key, tick (480 a quarter), length and velocity. */
function notesOf(text: string, from = 0, count = 6): number[][] | string {
  const r = compileSource(text, undefined, { resolve });
  const errors = r.diagnostics.filter((d) => d.severity === 'error');
  if (errors.length) return errors.map((d) => d.message).join('; ');
  const f = readMidi(writeMidi(pieceMidi(r, codeShifts(r), r.off, 'x', { seconds: 4 }).smf));
  if ('problem' in f) return f.problem;
  return f.notes.slice(from, from + count).map((n) => [n.key, n.tick, n.ticks, n.velocity]);
}

// what the built-in engines did, as cells writes it (decisions 059 and 066)
const OVER = '&bar meter("4/4") step=120bpm laps=2\n&in step=1m [0,4,7] [5,9,12]\n&v s=saw loop=C4\n';
describe('cells expresses, of the built-in engines (decision 059)', () => {
  it('a rate in triplets, a gate, a seeded random order', () => {
    expect(notesOf(OVER + '&a over=&in step=8t 0 1 2\n&out map=sample [&a * &v]', 0, 2)).toEqual([
      [60, 0, 160, 127],
      [64, 160, 160, 127],
    ]);
    expect(notesOf(OVER + '&a over=&in step=16n legato=.5 0 1\n&out map=sample [&a * &v]', 0, 1)).toEqual([[60, 0, 60, 127]]);
    const random = '&a over=&in step=16n seed=7 [0|1|2]\n&out map=sample [&a * &v]';
    expect(notesOf(OVER + random)).toEqual(notesOf(OVER + random));
  });

  it('a fixed velocity and accents: a gain, a map=amp line', () => {
    const v = notesOf(OVER + '&a over=&in step=16n 0 1 2 3\n&acc map=amp step=16n 1 .5\n&out map=sample [&a * &acc * &v]', 0, 2);
    expect(Array.isArray(v) && v.map((n) => n[3])).toEqual([127, 90]);
  });
});

describe('cells expresses since v0.35.1, so the engines retire (decision 066)', () => {
  // a chord changing on the bar’s third beat: the engine started its order again there, F's root
  const MID = '&bar meter("4/4") step=120bpm laps=2\n&in step=4n [0,4,7]@2 [5,9,12]@6\n&v s=saw loop=C4\n';
  const keys = (n: number[][] | string) => (Array.isArray(n) ? n.map((x) => x[0]) : n);
  it('starts an order again on a new chord: a figure, or a written order that comes round where the chord strikes (yggi/cells#1069, #1070)', () => {
    expect(keys(notesOf(MID + '&a over=&in step=16n up(2)\n&out map=sample [&a * &v]', 8, 1))).toEqual([65]);
    expect(keys(notesOf(MID + '&a over=&in step=16n%&in 0 1 2 3 4 5\n&out map=sample [&a * &v]', 8, 1))).toEqual([65]);
  });

  it('keeps the velocity of what is held: the import writes each stack’s loudest, &heldLevel (yggi/cells#1067)', () => {
    const notes = [57, 60, 64].map((key, i) => ({ channel: 0, key, velocity: 40 + i * 30, tick: 0, ticks: 384 }));
    const imported = cellsFromMidi(readCellsMidi(writeSmf({ ppq: 96, name: 'Soft', meter: { numerator: 4, denominator: 4 }, notes, end: 384 })) as never, 'Soft', {
      harmony: true,
      levels: true,
    }) as { source: string };
    expect(imported.source).toMatch(/^&heldLevel map=amp step=\S+ 0\.62/m); // 100 of 127, squared
  });

  it('is silent where nothing is held, with gaps (yggi/cells#1069)', () => {
    const gap = '&bar meter("4/4") step=120bpm laps=1\n&in step=2n [0,4,7] ~\n&v s=saw loop=C4\n&a over=&in gaps step=4n 0 1 2 3\n&out map=sample [&a * &v]';
    expect(notesOf(gap, 0, 8)).toHaveLength(2);
  });

  it('has figures by the chord’s size: two octaves up is six notes over three, eight over four (yggi/cells#1069)', () => {
    const up = (chord: string) =>
      keys(notesOf(`&bar meter("4/4") step=120bpm laps=1\n&in step=1m ${chord}\n&v s=saw loop=C4\n&a over=&in step=16n up(2)\n&out map=sample [&a * &v]`, 0, 9));
    expect(up('[0,4,7]')).toEqual([60, 64, 67, 72, 76, 79, 60, 64, 67]);
    expect(up('[0,4,7,11]')).toEqual([60, 64, 67, 71, 72, 76, 79, 83, 60]);
  });

  it('imports a harmony of what is held across lines, in the order struck (yggi/cells#1067)', () => {
    const held = (notes: { key: number; tick: number; ticks: number }[]) =>
      (
        cellsFromMidi(
          readCellsMidi(
            writeSmf({ ppq: 96, name: 'X', meter: { numerator: 4, denominator: 4 }, notes: notes.map((n) => ({ channel: 0, velocity: 90, ...n })), end: 768 }),
          ) as never,
          'X',
          { harmony: true },
        ) as { source: string }
      ).source
        .split('\n')
        .find((l) => l.startsWith('&held '));
    // C E G struck a 32nd triplet apart: one stack growing; a held C3 under two chords: in each
    expect(held([0, 4, 7].map((k, i) => ({ key: 60 + k, tick: i * 8, ticks: 384 - i * 8 })))).toMatch(/\[0,4\] \[0,4,7\]/);
    expect(
      held([{ key: 48, tick: 0, ticks: 768 }, ...[0, 4, 7].map((k) => ({ key: 60 + k, tick: 0, ticks: 192 })), ...[0, 4, 7].map((k) => ({ key: 65 + k, tick: 384, ticks: 192 }))]),
    ).toMatch(/\[-12,0,4,7\].*\[-12,5,9,12\]/);
  });

  it('names a recording as a voice’s source, s=sound(…), the bytes the host’s (yggi/cells#1064); a bare file name is still no sound', () => {
    const named = play(out('&v', `&v s=sound(sha256:${'a'.repeat(64)}) loop=C3`));
    expect(typeof named === 'string' ? named : '').not.toMatch(/Unknown sound/);
    expect(play(out('&v', '&v s=kick.wav loop=C3'))).toMatch(/Unknown sound 'kick.wav'/);
  });
});

describe('cells’ seed instruments play a score of the library', () => {
  it('a bassline through cells’ bass, two octaves down from the import’s C4', () => {
    const text = `&bar meter("4/4") step=free(120bpm, 72..180) laps=4\n&line step=8n -27 -27 -15 -27\n&bassV from bass\n&out map=sample [(&line + 24) * &bassV * .5]\n`;
    expect(play(text, 4)).toEqual([33, 33, 45, 33]);
  });

  it('drums through cells’ gm_kit, General MIDI’s notes on channel 10', () => {
    const text = `&bar meter("4/4") step=free(120bpm, 72..180) laps=1\n&bd, &cp, &hh from gm_kit\n&drums step=8n &bd &hh [&bd,&cp] &hh\n&out map=sample [&drums * .6]\n`;
    expect(play(text, 4)).toEqual([36, 42, 36, 39]);
  });
});
