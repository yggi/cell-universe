import { describe, expect, it } from 'vitest';
import { recipeChanges, revertChange } from './recipe-changes';

describe("an edit's changes", () => {
  it('names each edit that differs, before and after, in words', () => {
    expect(recipeChanges({ gain: -2 }, { start: 480, gain: 3, normalise: true, effect: { lpf: 4000 } }, 48000, 48000)).toEqual([
      { key: 'start', label: 'Start', from: '0.0 ms', to: '10.0 ms' },
      { key: 'gain', label: 'Gain', from: '-2.0 dB', to: '+3.0 dB' },
      { key: 'normalise', label: 'Normalise', from: 'off', to: 'on' },
      { key: 'effect.lpf', label: 'Low-pass', from: 'off', to: '4.0 kHz' },
    ]);
    expect(recipeChanges({ end: 48000 }, {}, 48000, 48000)).toEqual([]);
    expect(
      recipeChanges(
        {},
        {
          fadeOut: 480,
          fadeOutCurve: 's',
          envelope: [
            { at: 0, db: 0 },
            { at: 10, db: -6 },
          ],
        },
        48000,
        48000,
      ).map((c) => [c.label, c.to]),
    ).toEqual([
      ['Fade out', '10.0 ms'],
      ['Fade out curve', 's'],
      ['Gain points', '2 points, -6.0 dB to 0.0 dB'],
    ]);
  });

  it('puts one back as the page keeps it', () => {
    expect(revertChange({ gain: 3, start: 10, effect: { lpf: 4000, room: 0.3 } }, { gain: -2 }, 'gain')).toEqual({ gain: -2, start: 10, effect: { lpf: 4000, room: 0.3 } });
    expect(revertChange({ start: 10, effect: { lpf: 4000 } }, {}, 'effect.lpf')).toEqual({ start: 10 });
    expect(revertChange({ start: 10 }, {}, 'start')).toEqual({});
  });
});
