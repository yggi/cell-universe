import { describe, expect, it } from 'vitest';
import type { SetupChange } from '../format/library';
import type { Performance } from './performance';
import { mixPlace, overMix, overPlay, playPath, playPlace } from './play-place';

const play: Performance = {
  voicings: [
    { part: '0:1', to: 'instruments/pad' },
    { part: '1:2', to: 'instruments/bass', knobs: { cutoff: 0.6 } },
    { part: '1:2', to: 'instruments/sub' },
    { part: '2:9', to: 'instruments/kit' },
  ],
  names: { '1:2': 'bass', '2:9': 'v1.2' },
  transpose: 0,
  tempo: 1,
  swing: 0.5,
  loop: true,
};

describe('a value’s place in a play (decision 210)', () => {
  it('says a voice by its part’s name, its second by its number, a part with no plain name by its id, and reads each back', () => {
    const said: Record<string, string> = {
      'voicings.0.transpose': 'parts.0:1.transpose',
      'voicings.1.knobs.cutoff': 'parts.bass.knobs.cutoff',
      'voicings.2.transpose': 'parts.bass/2.transpose',
      'voicings.3.knobs.tone': 'parts.2:9.knobs.tone',
      'mix.strips.0.level': 'mix.strips.0.level',
      tempo: 'tempo',
      voicings: 'voicings',
    };
    for (const [path, place] of Object.entries(said)) {
      expect(playPlace(play, path)).toBe(place);
      expect(playPath(play, place)?.join('.')).toBe(path);
    }
    // two parts of one name go by their ids
    expect(playPlace({ ...play, names: { '0:1': 'bass', '1:2': 'bass' } }, 'voicings.1.transpose')).toBe('parts.1:2.transpose');
    expect([playPath(play, 'parts.lead.transpose'), playPath(play, 'parts.bass/3.transpose')]).toEqual([undefined, undefined]);
  });

  it('lays values over a play by part or by place in the list, and finds a voice that was moved', () => {
    const changes: SetupChange[] = [
      { page: 'live', path: 'parts.bass.knobs.cutoff', value: 0.4 },
      { page: 'live', path: 'voicings.0.transpose', value: 12 },
      { page: 'live', path: 'parts.lead.transpose', value: 1 },
      { page: 'other', path: 'tempo', value: 2 },
    ];
    const over = overPlay(play, changes, 'live');
    expect([over.voicings[1]!.knobs, over.voicings[0]!.transpose, over.tempo]).toEqual([{ cutoff: 0.4 }, 12, 1]);
    const moved = { ...play, voicings: [play.voicings[1]!, play.voicings[0]!] };
    expect(overPlay(moved, changes.slice(0, 1), 'live').voicings[0]!.knobs).toEqual({ cutoff: 0.4 });
    expect(overPlay(play, [], 'live')).toBe(play);
  });

  it('lays values over a bundle’s mix, which stands under `mix` in its page', () => {
    const mix = { gain: 0, tracks: [{ gain: -3 }] } as unknown as Parameters<typeof overMix>[0];
    expect(mixPlace('tracks.0.gain')).toBe('mix.tracks.0.gain');
    expect(
      overMix(
        mix,
        [
          { page: 'set', path: 'mix.tracks.0.gain', value: -6 },
          { page: 'set', path: 'tempo', value: 2 },
        ],
        'set',
      ),
    ).toEqual({ gain: 0, tracks: [{ gain: -6 }] });
  });
});
