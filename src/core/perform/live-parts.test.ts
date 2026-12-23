import { describe, expect, it } from 'vitest';
import {
  isLivePart,
  liveEntriesOf,
  liveInputsOf,
  partInputsOf,
  scoreRemovable,
  withLiveInputs,
  withPartInputs,
  withScoreInput,
  withoutScoreInput,
  liveTargetOf,
  livePartName,
  livePartOf,
  livePartsOf,
  withLiveEvents,
  withLiveParts,
  withLiveTarget,
} from './live-parts';
import { crossingsOf } from '../format/play';
import { performanceFrontmatter, performanceOf, performanceParameters, plainPerformance } from './performance';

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

describe('what plays a part (decision 202)', () => {
  const kept = (p: Parameters<typeof performanceFrontmatter>[3]) => performanceOf(performanceFrontmatter('A play', '', 'scores/a', p));
  const live = withLiveParts(plainPerformance([]), [livePartOf('computer', 'instruments/bass', 'Live 1')]);

  it('keeps the controllers played into a part of the score, on the play’s page and in this browser', () => {
    const p = withPartInputs(plainPerformance([{ part: '0:0', to: 'instruments/bass' }]), '0:0', [{ from: 'devices/protocell' }, { from: 'devices/keystep', channel: 2 }]);
    expect(partInputsOf(p, '0:0')).toEqual([{ from: 'devices/protocell' }, { from: 'devices/keystep', channel: 2 }]);
    expect(kept(p).others).toEqual(p.others);
    expect(performanceOf({ parameters: performanceParameters(p) }).others).toEqual(p.others);
    expect(livePartsOf(p)).toEqual([]);
    expect(withPartInputs(p, '0:0', []).others).toBeUndefined();
  });

  it('reads one written on the part’s own entry (decision 186), its voices kept', () => {
    const p = performanceOf({ kind: 'play', parts: [{ part: '0:0', from: '[[devices/protocell]]', chain: { instrument: { to: '[[instruments/bass]]' } } }] });
    expect(p.voicings).toEqual([{ part: '0:0', to: 'instruments/bass' }]);
    expect(partInputsOf(p, '0:0')).toEqual([{ from: 'devices/protocell' }]);
  });

  it('gives a live part further inputs, each a live part of its chain, moved with it', () => {
    const p = withLiveInputs(live, 'Live 1', [{ from: 'computer' }, { from: 'devices/protocell' }]);
    expect(p.others!.map((x) => [x.from, x.name])).toEqual([
      ['computer', 'Live 1'],
      ['devices/protocell', 'Live 1 + 2'],
    ]);
    expect(livePartsOf(p).map((x) => x.name)).toEqual(['Live 1']);
    expect(crossingsOf(p.others!)).toEqual([
      { from: 'computer', to: 'instruments/bass', channel: 0 },
      { from: 'devices/protocell', to: 'instruments/bass', channel: 0 },
    ]);
    const moved = withLiveParts(kept(p), [withLiveTarget(livePartsOf(p)[0]!, 'instruments/lead')]);
    expect(liveEntriesOf(moved).map(liveTargetOf)).toEqual(['instruments/lead', 'instruments/lead']);
    expect(liveInputsOf(moved, 'Live 1')).toEqual([{ from: 'computer' }, { from: 'devices/protocell' }]);
    // (its first taken off: the next is its own)
    expect(withLiveInputs(moved, 'Live 1', [{ from: 'devices/protocell' }]).others!.map((x) => [x.from, x.name])).toEqual([['devices/protocell', 'Live 1']]);
    expect(withLiveParts(moved, []).others).toBeUndefined();
  });

  it('takes two live parts of one chain for two parts, unless one is named after the other', () => {
    const two = withLiveParts(live, [...livePartsOf(live), livePartOf('devices/protocell', 'instruments/bass', 'Live 2')]);
    expect(livePartsOf(two).map((x) => x.name)).toEqual(['Live 1', 'Live 2']);
    const apart = withLiveParts(live, [...livePartsOf(live), livePartOf('devices/protocell', 'instruments/lead', 'Live 1 + 2')]);
    expect(livePartsOf(apart).map((x) => x.name)).toEqual(['Live 1', 'Live 1 + 2']);
  });

  it('puts a part of the score on a live part’s instrument, its controller kept, and takes it off again', () => {
    const p = withScoreInput(
      {
        ...live,
        voicings: [
          { part: '0:0', to: 'instruments/old' },
          { part: '0:1', to: 'instruments/pad' },
        ],
      },
      'Live 1',
      '0:0',
    );
    expect(p.voicings).toEqual([
      { part: '0:0', to: 'instruments/bass' },
      { part: '0:1', to: 'instruments/pad' },
    ]);
    expect(livePartsOf(p)).toEqual([]);
    expect(partInputsOf(p, '0:0')).toEqual([{ from: 'computer' }]);
    expect(scoreRemovable(p, '0:1')).toBe(false);
    const back = withoutScoreInput(p, '0:0');
    expect(back.voicings).toEqual([{ part: '0:1', to: 'instruments/pad' }]);
    expect(back.others).toEqual(live.others);
  });
});
