import { describe, expect, it } from 'vitest';
import type { DeviceParameter, ParameterState } from '../devices/state';
import type { LibraryPage } from '../format/library';
import { outside, outsideWords, rangesOf, rangeWords } from './ranges';

const param = (id: string, name: string): DeviceParameter =>
  ({ id, name, aspect: 'sound', domain: { kind: 'range', lo: 0, hi: 127 }, address: { kind: 'cc', part: 'a', number: 74 }, seen: 'test' }) as DeviceParameter;
const params = [param('cutoff', 'Cutoff'), param('resonance', 'Resonance'), param('aux1', 'AUX 1')];
const preset = (name: string, title: string, parameters: Record<string, number>): LibraryPage =>
  ({ kind: 'prose', name, title, tags: [], meta: { parameters }, body: '' }) as unknown as LibraryPage;
const pages = new Map([
  ['p/calm', preset('p/calm', 'Calm', { cutoff: 40, resonance: 90 })],
  ['p/loud', preset('p/loud', 'Loud', { cutoff: 100, resonance: 20 })],
]);
const state = (values: Record<string, number>): ParameterState =>
  ({ values: Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { value: v, how: 'heard', at: '' }])) }) as ParameterState;

describe("a setup's ranges (decision 168, #234)", () => {
  const ranges = rangesOf(
    [
      { device: 'd/ct', between: ['p/calm', 'p/loud'], act: 'warn' },
      { device: 'd/ct', parameter: 'resonance', max: 64, act: 'warn' },
      { device: 'd/l6', parameter: 'aux1', max: 0, act: 'limit' },
      { device: 'd/l6', parameter: 'nothing', max: 0, act: 'warn' },
    ],
    (n) => pages.get(n),
    () => params,
  );

  it('resolves two presets into each parameter both set, a range of its own taking its place', () => {
    expect(ranges.map((r) => [r.device, r.parameter.id, r.min, r.max, r.between?.join('/')])).toEqual([
      ['d/ct', 'cutoff', 40, 100, 'Calm/Loud'],
      ['d/ct', 'resonance', undefined, 64, undefined],
      ['d/l6', 'aux1', undefined, 0, undefined],
    ]);
    expect(ranges.map(rangeWords)).toEqual(['40 to 100', 'at most 64', 'at most 0']);
  });

  it('finds the values outside, each once, and says it with where the range comes from', () => {
    const states: Record<string, ParameterState> = { 'd/ct': state({ cutoff: 120, resonance: 50 }), 'd/l6': state({ aux1: 12 }) };
    const out = outside(ranges, (d) => states[d] ?? { values: {} });
    expect(out.map((o) => [o.range.parameter.id, o.value, o.edge])).toEqual([
      ['cutoff', 120, 100],
      ['aux1', 12, 0],
    ]);
    expect(outsideWords(out[0]!, 'Circuit Tracks')).toBe('Circuit Tracks’s Cutoff is 120, outside 40 to 100, between Calm and Loud.');
  });
});
