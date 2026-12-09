import { describe, expect, it } from 'vitest';
import { codeShifts, compileSource, pieceMidi, writeMidi } from '@yggi/cells';
import { readMidi } from '../midi/smf';
import { scorePartsOf } from '../midi/parts';
import { changesPatch, partControls } from './score-controls';

const ccs = (track: number, channel: number, list: [number, number, number][]) => list.map(([tick, cc, v]) => ({ track, channel, tick, data: [0xb0 | channel, cc, v] }));

describe('a score’s controllers and programs on a device’s voice (decision 132)', () => {
  it('reads them from cells’ own MIDI: the example midi-knobs’ program, bank and cc74 moving, cc71 once', () => {
    const text = [
      '&bar meter("4/4") step=110bpm',
      '&tune over=scale(minor, A) step=8n 0 2 4 7 4 2 0 ~',
      '&open ramp loop=&bar*2 .2 .9 .2',
      '&lead s=saw loop=A2 program=12 bank=1 cc74=&open cc71=.4',
      '&synth map=midi [&tune * &lead]',
    ].join('\n');
    const r = compileSource(text);
    expect(r.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
    const file = readMidi(writeMidi(pieceMidi(r, codeShifts(r), r.off, 'x', { seconds: 4 }).smf));
    if ('problem' in file) throw new Error(file.problem);
    const kinds = (file.controls ?? []).map((c) => ((c.data[0]! & 0xf0) === 0xc0 ? 'program' : `cc${c.data[1]}`));
    expect(kinds).toContain('program');
    expect(kinds).toContain('cc71');
    expect(kinds.filter((k) => k === 'cc74').length).toBeGreaterThan(4);
    const part = scorePartsOf(file).find((p) => p.notes > 0)!;
    const sent = partControls(file.controls, part, 2, file.ppq);
    expect(sent.every((c) => (c.data[0]! & 0x0f) === 1)).toBe(true);
    expect(changesPatch(sent)).toBe(true);
  });

  it('thins a moving controller to its last in each sixteenth, and leaves what the performer sets to the performer', () => {
    const controls = [
      ...ccs(0, 0, [
        [0, 74, 10],
        [10, 74, 20],
        [23, 74, 30],
        [24, 74, 40],
        [0, 71, 50],
        [0, 0, 1],
      ]),
      { track: 0, channel: 0, tick: 0, data: [0xc0, 12] },
      ...ccs(1, 0, [[0, 74, 99]]),
    ];
    const all = partControls(controls, { track: 0, channel: 0 }, 1, 96);
    expect(all.filter((c) => c.data[1] === 74 && c.data[0] === 0xb0)).toEqual([
      { tick: 0, data: [0xb0, 74, 30] },
      { tick: 24, data: [0xb0, 74, 40] },
    ]);
    expect(all).toContainEqual({ tick: 0, data: [0xc0, 12] });
    // (a knob of its own on controller 71, and a patch picked: the score's 71, program and bank left out)
    const mine = partControls(controls, { track: 0, channel: 0 }, 1, 96, [
      [0xb0, 71, 64],
      [0xc0, 5],
    ]);
    expect(mine.some((c) => c.data[1] === 71 && c.data[0] === 0xb0)).toBe(false);
    expect(changesPatch(mine)).toBe(false);
    expect(mine.some((c) => c.data[0] === 0xb0 && c.data[1] === 0)).toBe(false);
    expect(mine.some((c) => c.data[1] === 74)).toBe(true);
  });
});
