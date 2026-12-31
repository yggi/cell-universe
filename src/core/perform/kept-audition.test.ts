import { describe, expect, it } from 'vitest';
import { auditionPlay, keysPart, withLivePart, WITH_SETUP_TAG } from './kept-audition';
import { performanceFrontmatter, performanceOf } from './performance';
import { accompanied } from './accompany';
import type { MidiFile } from '../midi/smf';

const lead = [{ part: '0:0', to: 'instruments/seed/saw-bass', knobs: { cutoff: 0.3 } }];
const now = {
  lead,
  keys: { part: '', to: 'instruments/seed/saw-bass', knobs: { cutoff: 0.3 } },
  backing: { score: 'scores/seed/drums-breakbeat', parts: ['0:9'], to: 'instruments/seed/kit' },
  transpose: 2,
  loop: true,
  setup: 'setups/studio',
};

describe('an audition kept (decision 184, #350 step 8)', () => {
  it('is a play: the lead on the instrument, the accompaniment’s parts with their score, the keys a live part', () => {
    const p = auditionPlay(now);
    const page = performanceFrontmatter('Saw bass, auditioned', '2026-12-19T00:00:00Z', 'scores/seed/bassline-root-fifth', p);
    expect(page.kind).toBe('layer');
    expect(page.setup).toBe('[[setups/studio]]');
    const back = performanceOf(page);
    expect(back.voicings).toEqual(lead);
    expect(back.transpose).toBe(2);
    expect(back.others?.map((x) => [x.part ?? x.from, x.score, x.name, x.chain?.instrument?.to])).toEqual([
      ['0:9', 'scores/seed/drums-breakbeat', undefined, 'instruments/seed/kit'],
      ['computer', undefined, 'Keys', 'instruments/seed/saw-bass'],
    ]);
    expect(back.others?.[1]?.chain?.instrument?.knobs).toEqual({ cutoff: 0.3 });
  });

  it('plays its accompaniment beside its lead', () => {
    const f = (ch: number): MidiFile => ({
      format: 1,
      ppq: 96,
      tracks: [{ notes: 0 }],
      notes: [{ track: 0, channel: ch, key: 40, velocity: 100, tick: 0, ticks: 10 }],
      tempos: [{ tick: 0, micros: 500000 }],
      meters: [],
      end: 384,
    });
    const a = accompanied(f(0), auditionPlay(now), () => f(9));
    expect(a.performance.voicings.map((v) => `${v.part} ${v.to}`)).toEqual(['0:0 instruments/seed/saw-bass', '1:9 instruments/seed/kit']);
  });

  it('is tagged to start with its setup where it is kept in one', () => {
    const page = performanceFrontmatter('t', '2026-12-19T00:00:00Z', 'scores/x', auditionPlay(now), [WITH_SETUP_TAG]);
    expect(page.tags).toEqual(['performance', WITH_SETUP_TAG]);
    expect(performanceFrontmatter('t', '', 'scores/x', auditionPlay(now)).tags).toEqual(['performance']);
  });

  it('leaves the lead to a hand where it is played along', () => {
    expect(auditionPlay({ ...now, lead: [] }).voicings).toEqual([]);
  });

  it('puts a device voice’s keys on its channel, and replaces a setup’s part into the same voice', () => {
    const k = keysPart({ keys: { part: '', to: 'devices/ct#synth1', chosen: { synth1_patch: 6 } }, channel: 1 });
    expect(k.chain?.instrument).toEqual({ to: 'devices/ct', voice: 'synth1', channel: 1, chosen: { synth1_patch: 6 } });
    const other = { from: 'devices/keystep', chain: { events: [], instrument: { to: 'devices/ct', channel: 2 }, audio: [] } };
    const old = keysPart({ keys: { part: '', to: 'devices/ct#synth1' }, channel: 1 });
    expect(withLivePart([other, old], k)).toEqual([other, k]);
    expect(withLivePart([other], k)).toEqual([other, k]);
  });
});
