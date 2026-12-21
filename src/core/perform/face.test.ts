import { describe, expect, it } from 'vitest';
import { eventEngineOf, parametersOf } from '../events/processors';
import { accentsWith, eventFace, freeFace, freeValue, knobFace, readoutOf, shareOf, stepsWith, valueAt, type FaceParam } from './face';

const range = (lo: number, hi: number, extra: Partial<Extract<FaceParam['domain'], { kind: 'range' }>> = {}): FaceParam => ({
  name: 'x',
  label: 'x',
  domain: { kind: 'range', lo, hi, ...extra },
  value: lo,
});

describe('a stage’s face', () => {
  it('reads an event processor’s parameters as ranges, choices and flags, its steps as a widget', () => {
    const arp = eventEngineOf('arpeggiator')!;
    const f = eventFace(arp, parametersOf(arp, { parameters: { mode: 'down', octaves: 3 } }));
    const by = Object.fromEntries(f.params.map((p) => [p.name, p]));
    expect(by.mode!.domain).toEqual({ kind: 'choice', choices: ['up', 'down', 'updown', 'played', 'random'] });
    expect(by.mode!.value).toBe('down');
    expect(by.octaves!.domain).toEqual({ kind: 'range', lo: 1, hi: 4, step: 1 });
    expect(by.octaves!.value).toBe(3);
    expect(by.gate!.domain).toEqual({ kind: 'range', lo: 0.05, hi: 1 });
    expect(f.widget).toBeUndefined();
    const seq = eventEngineOf('step-sequencer')!;
    const s = eventFace(seq, parametersOf(seq, { parameters: { steps: [0, null, 7], accents: [1] } }));
    expect(s.widget).toEqual({ kind: 'steps', steps: [0, null, 7], accents: [1] });
    expect(s.params.find((p) => p.name === 'latch')!.domain).toEqual({ kind: 'flag' });
    expect(s.params.some((p) => p.name === 'steps' || p.name === 'accents')).toBe(false);
  });

  it('turns a share into a value on its step, by ratio where it is logarithmic, and back', () => {
    expect(valueAt(range(1, 4, { step: 1 }), 0.5)).toBe(3);
    expect(valueAt(range(0, 1), 0.373)).toBe(0.37);
    expect(valueAt(range(20, 20000, { log: true, step: 1 }), 0.5)).toBe(632);
    expect(shareOf(range(20, 20000, { log: true }), 632.46)).toBeCloseTo(0.5, 3);
    expect(shareOf({ ...range(0, 1), domain: { kind: 'choice', choices: ['a', 'b', 'c'] } }, 'c')).toBe(1);
    expect(readoutOf(range(40, 600, { step: 1, unit: 'bpm' }), 120)).toBe('120 bpm');
    expect(readoutOf(range(0.05, 1), 0.5)).toBe('0.50');
    expect(readoutOf({ ...range(0, 1), domain: { kind: 'flag' } }, true)).toBe('on');
  });

  it('reads an instrument’s knobs and a processor of audio’s controls, a keypad as a choice', () => {
    expect(
      freeFace([
        { index: 0, cell: 'tape', key: 'erase', label: '', lo: 0, hi: 1, step: 0, value: 0 },
        { index: 1, cell: 'tape', key: 'tone', label: '', lo: 0, hi: 1, step: 0, value: 0 },
      ]).map((p) => p.label),
    ).toEqual(['erase', 'tone']);
    // (what it sets alone, but where two cells set the same: the filter's two cuts kept apart by their cells)
    expect(
      freeFace([
        { index: 0, cell: 'low', key: 'lpf', label: '', lo: 20, hi: 2000, step: 1, value: 20 },
        { index: 1, cell: 'low', key: 'lpq', label: '', lo: 0, hi: 1, step: 0, value: 0 },
        { index: 2, cell: 'high', key: 'lpf', label: '', lo: 20, hi: 2000, step: 1, value: 20 },
        { index: 3, cell: 'high', key: 'hpq', label: '', lo: 0, hi: 1, step: 0, value: 0 },
        { index: 4, cell: 'out', label: '', lo: 0, hi: 2, step: 0, value: 1 },
      ]).map((p) => p.label),
    ).toEqual(['low lpf', 'lpq', 'high lpf', 'hpq', 'out']);
    expect(knobFace([{ name: 'cutoff', value: 0.4, live: true }], () => 0.8)[0]).toMatchObject({ name: 'cutoff', value: 0.8, rest: 0.4 });
    expect(knobFace([{ name: 'size', value: 0.5, live: false, why: 'a load' }])[0]!.later).toBe('a load');
    const c = { index: 2, cell: 'tape', label: 'erase', lo: 0, hi: 2, step: 1, value: 1, choices: ['off', 'half', 'all'] };
    const [p] = freeFace([c]);
    expect(p).toMatchObject({ name: '2', label: 'tape', domain: { kind: 'choice' }, value: 'half' });
    expect(freeValue(c, 'all')).toBe(2);
    expect(freeFace([{ ...c, choices: undefined, unit: 'hz', scale: 'log', lo: 20, hi: 2000 }])[0]!.domain).toMatchObject({ unit: 'hz', log: true });
  });

  it('names a processor’s controls in a performer’s words: a keypad by its choices, a voicing’s counts by their order (cells#1282)', () => {
    const at = (index: number, cell: string, key: string, more: object = {}) => ({ index, cell, key, label: key, lo: 0, hi: 4, step: 1, value: 0, ...more });
    expect(
      freeFace([
        at(0, 'arp', 'choice', { choices: ['latch', 'gaps'] }),
        at(1, 'arp', 'by'),
        at(2, 'arp', 'choice', { choices: ['up', 'down', 'updown', 'played', 'pick'] }),
        at(3, 'arp', 'laps'),
        at(4, 'key', 'even', { choices: ['locrian', 'phrygian', 'aeolian', 'dorian', 'mixolydian', 'ionian', 'lydian'] }),
        at(5, 'chord', 'voicing'),
        at(6, 'chord', 'voicing'),
        at(7, 'chord', 'choice', { choices: ['one', 'two'] }),
      ]).map((p) => p.label),
    ).toEqual(['latch', 'rate', 'order', 'octaves', 'mode', 'inversion', 'spread', 'chord choice']);
  });

  it('changes a step sequencer’s steps and accents', () => {
    expect(stepsWith([0, 7], { at: 1, to: null })).toEqual([0, null]);
    expect(stepsWith([0, 7], 'add')).toEqual([0, 7, 7]);
    expect(stepsWith([0], 'drop')).toEqual([0]);
    expect(stepsWith([0], { at: 0, to: 99 })).toEqual([48]);
    expect(accentsWith([3], 1)).toEqual([1, 3]);
    expect(accentsWith([1, 3], 3)).toEqual([1]);
  });
});
