import { describe, expect, it } from 'vitest';
import { linkedPage } from '../format/library';
import { chainFeaturesOf, featuresYaml } from '../format/play';
import {
  MIXER_PICK,
  newMixer,
  soundGroupOfPage,
  soundGroupPage,
  soundGroupPicked,
  soundGroupTitle,
  CROSSOVER_FEATURE,
  EDGE_APART,
  axisAt,
  axisHertz,
  bandEdges,
  bandGains,
  bandWords,
  canSplitBy,
  hertz,
  isAudioFeature,
  newSoundGroup,
  pagesOfSound,
  sameSplit,
  soundGroupBy,
  soundGroupOf,
  soundGroupValues,
  withBand,
  withBandEdge,
  withBandFeatures,
  withBandStrip,
  withoutBand,
} from './crossover';

/** A chain's feature as a page writes a group of sound. */
const WRITTEN = {
  split: { engine: 'crossover', values: { by: 'frequency', at: [180, 3000] } },
  parts: [{ level: 0.8, mute: true }, {}, { pan: -0.5, audio: ['[[processors/filter]]', { page: '[[processors/compressor]]', values: { threshold: 0.4 } }] }],
  join: { engine: 'mixer' },
};

describe('Crossover (decision 193 step 6)', () => {
  it('is read from a page and written back as it was', () => {
    const read = chainFeaturesOf([WRITTEN], linkedPage);
    expect(read.features).toEqual([CROSSOVER_FEATURE]);
    const g = soundGroupOf(read.values?.[0]);
    expect(g.at).toEqual([180, 3000]);
    expect(g.parts[0]).toEqual({ features: [], level: 0.8, mute: true });
    expect(g.parts[2]!.values?.[1]).toEqual({ threshold: 0.4 });
    expect(pagesOfSound(g)).toEqual(['processors/filter', 'processors/compressor']);
    expect(featuresYaml([CROSSOVER_FEATURE], [soundGroupValues(g)])).toEqual([WRITTEN]);
  });
  it('holds a group in a part, and one whose split it does not know is passed by', () => {
    const inner = { ...WRITTEN, parts: [{}, { audio: [WRITTEN] }] };
    const g = soundGroupOf(chainFeaturesOf([inner], linkedPage).values?.[0]);
    expect(soundGroupOf(g.parts[1]!.values?.[0]).at).toEqual([180, 3000]);
    expect(chainFeaturesOf([{ ...WRITTEN, split: { engine: 'stems' } }], linkedPage).features).toEqual([]);
  });
  it('stands on a page of its own, a Mixer where its parts are copies', () => {
    const g = withBandStrip(withBandEdge(newSoundGroup(), 0, 900), 1, { level: 0.5 });
    const page = JSON.parse(JSON.stringify(soundGroupPage(g)));
    expect(page).toEqual({ engine: 'crossover', parameters: { by: 'frequency', at: [900] }, parts: [{}, { level: 0.5 }], join: { engine: 'mixer' } });
    expect(soundGroupOfPage(page.engine, page)).toEqual(g);
    const mix = withBandFeatures(newMixer(), 1, ['processors/compressor']);
    const own = JSON.parse(JSON.stringify(soundGroupPage(mix)));
    expect(own).toEqual({ engine: 'mixer', parts: [{}, { audio: ['[[processors/compressor]]'] }] });
    expect(soundGroupOfPage('mixer', own)).toEqual(mix);
    expect([newSoundGroup(), mix].map(soundGroupTitle)).toEqual(['Crossover', 'Mixer']);
  });
  it('is what is picked: a new Crossover or Mixer, or a page’s own; no other processor', () => {
    expect(soundGroupPicked(CROSSOVER_FEATURE)).toEqual(newSoundGroup());
    expect(soundGroupPicked(MIXER_PICK)?.by).toBe('copy');
    expect(soundGroupPicked('processors/x', { engine: 'mixer', meta: { parts: [{}, {}, { level: 0.2 }] } })?.parts).toHaveLength(3);
    expect(soundGroupPicked('processors/x', { engine: 'cells', meta: {} })).toBeUndefined();
  });
  it('is two bands at 200 Hz where nothing is said', () => {
    expect(newSoundGroup()).toEqual({ by: 'frequency', at: [200], parts: [{ features: [] }, { features: [] }] });
  });
  it('keeps its edges rising, a third of an octave apart', () => {
    expect(bandEdges([3000, 180, 190, 5], 3)).toEqual([180, 3000]);
    expect(bandEdges([], 4)).toEqual([200, 2500, 6325]);
    for (const given of [[16000], [40], [2500, 16000]]) {
      const e = bandEdges(given, 4);
      expect(e).toHaveLength(3);
      e.slice(1).forEach((x, i) => expect(x / e[i]!).toBeGreaterThan(EDGE_APART - 0.01));
    }
    const g = withBand(newSoundGroup());
    expect(withBandEdge(g, 0, 9000).at[0]).toBe(Math.round(2500 / EDGE_APART));
    expect(withBandEdge(g, 1, 90000).at[1]).toBe(16000);
  });
  it('takes a band more up to four, and gives one taken off to its neighbour', () => {
    const four = withBand(withBand(newSoundGroup()));
    expect(withBand(four)).toBe(four);
    expect(withoutBand(four, 0).at).toEqual([2500, 6325]);
    expect(withoutBand(four, 3).at).toEqual([200, 2500]);
    expect(withoutBand(newSoundGroup(), 0).parts).toHaveLength(2);
    expect(four.parts.map((_, i) => bandWords(four, i))).toEqual(['low', 'low mid', 'high mid', 'high']);
  });
  it('is split another way only where no part is lost', () => {
    const three = withBand(newSoundGroup());
    expect(canSplitBy(three, 'sides')).toBe(false);
    expect(soundGroupBy(three, 'sides')).toBe(three);
    expect(soundGroupBy(newSoundGroup(), 'channels').by).toBe('channels');
    expect(withBand(soundGroupBy(newSoundGroup(), 'sides')).parts).toHaveLength(2);
  });
  it('mixes its parts by their strips', () => {
    const g = withBandStrip(withBand(newSoundGroup()), 1, { level: 0.5 });
    expect(bandGains(g)).toEqual([1, 0.5, 1]);
    expect(bandGains(withBandStrip(g, 1, { solo: true }))).toEqual([0, 0.5, 0]);
    expect(withBandStrip(withBandStrip(g, 0, { mute: true }), 0, { mute: false }).parts[0]).toEqual({ features: [] });
  });
  it('is moved as it plays where its processors stay, played again where they do not', () => {
    const g = withBandFeatures(newSoundGroup(), 0, ['processors/filter'], [{ cutoff: 0.2 }]);
    expect(sameSplit(g, withBandEdge(withBandFeatures(g, 0, ['processors/filter'], [{ cutoff: 0.9 }]), 0, 400))).toBe(true);
    expect(sameSplit(g, withBandFeatures(g, 1, ['processors/filter']))).toBe(false);
    expect(sameSplit(g, withBand(g))).toBe(false);
  });
  it('plays pages and itself among features of audio, no other engine', () => {
    expect(['processors/filter', CROSSOVER_FEATURE, 'engine:arrange'].map(isAudioFeature)).toEqual([true, true, false]);
  });
  it('reads a frequency on its axis and in words', () => {
    expect(axisHertz(axisAt(440))).toBeCloseTo(440);
    expect([200, 2500, 12000, 999.7].map(hertz)).toEqual(['200 Hz', '2.5 kHz', '12 kHz', '1 kHz']);
  });
});
