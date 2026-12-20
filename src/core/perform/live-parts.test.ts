import { describe, expect, it } from 'vitest';
import { isLivePart, liveTargetOf, livePartName, livePartOf, livePartsOf, withLiveEvents, withLiveParts, withLiveTarget } from './live-parts';
import { plainPerformance } from './performance';

describe('a play’s live parts (decisions 184, 185 step 8)', () => {
  it('adds one from a source into an instrument, kept beside its other parts', () => {
    const audio = { name: 'Audio 1', audio: { input: [1] }, chain: { events: [], audio: [] } };
    const p = { ...plainPerformance([]), others: [audio] };
    const keys = livePartOf('computer', 'instruments/seed/saw-bass', livePartName(livePartsOf(p)));
    const q = withLiveParts(p, [keys]);
    expect(q.others).toEqual([audio, keys]);
    expect(livePartsOf(q).map((x) => x.name)).toEqual(['Live 1']);
    expect(liveTargetOf(keys)).toBe('instruments/seed/saw-bass');
    expect(isLivePart(audio)).toBe(false);
    expect(withLiveParts(q, []).others).toEqual([audio]);
  });

  it('moves onto another instrument, its processors kept', () => {
    const keys = withLiveEvents(livePartOf('computer', 'browser', 'Keys'), ['processors/seed/arpeggiator']);
    const moved = withLiveTarget(keys, 'devices/ct#synth1');
    expect(moved.chain?.events).toEqual(['processors/seed/arpeggiator']);
    expect(liveTargetOf(moved)).toBe('devices/ct#synth1');
  });
});
