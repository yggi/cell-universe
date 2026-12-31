import { describe, expect, it } from 'vitest';
import { laidOn, setKeys } from '../format/layer';
import { heardOnce } from './heard';

const tempo = { page: 'plays/night', path: 'tempo', value: 2 };
const swing = { page: 'plays/night', path: 'swing', value: 0.6 };
const on = { layers: ['layers/low', 'layers/high', 'setups/live'], from: { changes: new Map([['plays/night#tempo', 'layers/high']]) } };

describe('what is heard once open changes are saved (decision 211)', () => {
  it('on their pages: all of it, but what a layer sets too', () => {
    expect(heardOnce([tempo, swing], undefined, undefined)).toEqual({ hidden: [], silent: false });
    expect(heardOnce([tempo, swing], undefined, on)).toEqual({ hidden: [{ change: tempo, by: 'layers/high' }], silent: false });
  });
  it('on a layer that is on: but what one above it sets; on one that isn’t: nothing', () => {
    expect(heardOnce([tempo, swing], 'layers/low', on)).toEqual({ hidden: [{ change: tempo, by: 'layers/high' }], silent: false });
    expect(heardOnce([tempo], 'layers/high', on)).toEqual({ hidden: [], silent: false });
    expect(heardOnce([tempo], 'setups/live', on)).toEqual({ hidden: [], silent: false });
    expect(heardOnce([tempo], 'layers/other', on)).toEqual({ hidden: [], silent: true });
    expect(heardOnce([tempo], 'layers/other', undefined)).toEqual({ hidden: [], silent: true });
  });
});

describe('values laid on a layer’s own (decision 211)', () => {
  const meta = { set: { '[[plays/night]].tempo': 1.5, '[[plays/day]].tempo': 2 }, was: { '[[plays/night]].tempo': 1 } };
  it('sets one again to the new, what it first was kept, and adds the rest', () => {
    expect(
      setKeys(meta, (there) =>
        laidOn(there, [
          { ...tempo, was: 1.5 },
          { ...swing, was: 0.5 },
        ]),
      ),
    ).toEqual({
      set: { '[[plays/night]].tempo': 2, '[[plays/day]].tempo': 2, '[[plays/night]].swing': 0.6 },
      was: { '[[plays/night]].tempo': 1, '[[plays/night]].swing': 0.5 },
    });
  });
  it('writes neither key where nothing is left', () => {
    expect(setKeys(meta, () => [])).toEqual({});
  });
});
