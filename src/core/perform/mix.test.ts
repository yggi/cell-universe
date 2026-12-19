import { describe, expect, it } from 'vitest';
import { mixed, stripOf, withStrip } from './mix';
import { performanceFrontmatter, performanceOf, performanceParameters, type Performance } from './performance';

const play: Performance = {
  voicings: [
    { part: '0:0', to: 'cells:bass' },
    { part: '1:9', to: 'cells:kit' },
    { part: '2:1', to: 'ct#synth1' },
  ],
  transpose: 0,
  tempo: 1,
  swing: 0.5,
  loop: true,
  names: { '0:0': 'Bass' },
};

describe('a play’s mix as it plays (decision 184, #350 step 6)', () => {
  it('plays as it is with no strip', () => {
    expect(mixed(play)).toBe(play);
  });

  it('finds a strip by its part’s name, else its track and channel', () => {
    const p = withStrip(withStrip(play, '0:0', { level: 0.5 }), '1:9', { pan: -0.5 });
    expect(p.mix?.strips).toEqual([
      { part: 'Bass', level: 0.5 },
      { part: '1:9', pan: -0.5 },
    ]);
    expect(stripOf(p, '0:0')?.level).toBe(0.5);
    expect(mixed(p).voicings.map((v) => [v.level, v.pan, v.muted])).toEqual([
      [0.5, undefined, undefined],
      [undefined, -0.5, undefined],
      [undefined, undefined, undefined],
    ]);
  });

  it('mutes a part, and every part but the soloed ones, keeping each voice in its place', () => {
    const muted = mixed(withStrip(play, '2:1', { mute: true }));
    expect(muted.voicings.map((v) => !!v.muted)).toEqual([false, false, true]);
    const solo = mixed(withStrip(play, '1:9', { solo: true }));
    expect(solo.voicings.map((v) => !!v.muted)).toEqual([true, false, true]);
    expect(solo.voicings.map((v) => v.to)).toEqual(play.voicings.map((v) => v.to));
  });

  it('takes a strip back to as played out of the mix, and the mix with its last strip', () => {
    const p = withStrip(play, '0:0', { level: 0.5, mute: true });
    expect(withStrip(withStrip(p, '0:0', { level: 1 }), '0:0', { mute: false }).mix).toBeUndefined();
    expect(withStrip(play, '0:0', { level: 2, pan: -3 }).mix?.strips).toEqual([{ part: 'Bass', pan: -1 }]);
  });

  it('is kept by a play’s page and by this browser’s last performance', () => {
    const p = withStrip(withStrip(play, '1:9', { mute: true }), '0:0', { pan: 0.25 });
    expect(performanceOf(performanceFrontmatter('t', '2026-12-19T00:00:00Z', 'scores/x', p)).mix).toEqual(p.mix);
    expect(performanceOf({ parameters: performanceParameters(p) }).mix).toEqual(p.mix);
  });
});
