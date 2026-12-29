import { describe, expect, it } from 'vitest';
import type { ScorePart } from '../midi/parts';
import type { Performance } from './performance';
import { eventsOfPart } from './rig';
import { audioPartsOf } from './audio-parts';
import { livePartOf, livePartsOf, withLiveParts } from './live-parts';
import { addInSlot, putInSlot, slotsFor } from './use-in-play';

const part = (id: string, label: string, drums = false): ScorePart => ({ id, label, notes: 4, range: [40, 60], drums }) as unknown as ScorePart;
const parts = [part('0:0', 'Lead'), part('1:9', 'Drums', true), part('2:1', 'Silent')];
const play: Performance = {
  voicings: [
    { part: '0:0', to: 'square', knobs: { cutoff: 0.2 }, audio: ['echo'] },
    { part: '0:0', to: 'pad' },
    { part: '1:9', to: 'kit' },
  ],
  loop: true,
  transpose: 0,
  tempo: 1,
  swing: 0.5,
} as unknown as Performance;

describe('an instrument or a processor used in a play (decision 190 step 5)', () => {
  it('offers an instrument each voiced part, and takes the part over with its knobs, its chain kept', () => {
    const s = { kind: 'instrument', to: 'saw', knobs: { res: 0.4 } } as const;
    expect(slotsFor(s, play, parts).map((x) => x.id)).toEqual(['voice:0:0', 'voice:1:9']);
    const next = putInSlot(play, 'voice:0:0', s);
    expect(next.voicings.filter((v) => v.part === '0:0')).toEqual([{ part: '0:0', to: 'saw', knobs: { res: 0.4 }, audio: ['echo'] }]);
    expect(next.voicings.map((v) => v.part)).toEqual(['0:0', '1:9']);
  });
  it('offers a processor of events every part and each part but drums, and puts it last', () => {
    const s = { kind: 'events', name: 'processors/arp' } as const;
    expect(slotsFor(s, play, parts).map((x) => x.id)).toEqual(['events:every', 'events:0:0']);
    expect(putInSlot(play, 'events:every', s).events).toEqual(['processors/arp']);
    expect(eventsOfPart(putInSlot(play, 'events:0:0', s), '0:0')).toEqual(['processors/arp']);
  });
  it('offers a processor of audio each part not through it already and the master', () => {
    const s = { kind: 'audio', name: 'echo' } as const;
    expect(slotsFor(s, play, parts).map((x) => x.id)).toEqual(['audio:1:9', 'effect', 'audio:main']);
    expect(putInSlot(play, 'audio:main', s).mix?.main).toEqual(['echo']);
    expect(putInSlot(play, 'audio:1:9', s).voicings.find((v) => v.part === '1:9')?.audio).toEqual(['echo']);
  });
});

describe('the play’s "+" adding to a place (decision 191)', () => {
  it('adds a voice as a layer with its part’s processors, a processor last on its chain, an audio part, an output', () => {
    const withArp = putInSlot(play, 'events:0:0', { kind: 'events', name: 'processors/arp' });
    const layered = addInSlot(withArp, 'voice:0:0', 'saw');
    expect(layered.voicings.filter((v) => v.part === '0:0').map((v) => v.to)).toEqual(['square', 'pad', 'saw']);
    expect(eventsOfPart(layered, '0:0')).toEqual(['processors/arp']);
    expect(addInSlot(layered, 'voice:0:0', 'saw')).toBe(layered);
    expect(addInSlot(play, 'audio:main', 'echo').mix?.main).toEqual(['echo']);
    const audio = addInSlot(play, 'audio-part', 'recordings/take');
    expect(audioPartsOf(audio).map((a) => [a.name, a.audio])).toEqual([['Audio 1', { recording: 'recordings/take' }]]);
    expect(audioPartsOf(addInSlot(audio, 'audio-of:Audio 1', 'echo'))[0]!.features).toEqual(['echo']);
    expect(addInSlot(play, 'output', 'devices/interface').outputs).toEqual(['devices/interface']);
    const live = withLiveParts(play, [livePartOf('computer', 'square', 'Keys')]);
    expect(livePartsOf(addInSlot(live, 'events-of:Keys', 'processors/arp'))[0]!.chain?.events).toEqual(['processors/arp']);
    expect(addInSlot(play, 'nowhere', 'x')).toBe(play);
  });
  it('puts a processor of audio in with what it is set to, on every chain of sound', () => {
    const values = { by: 'sides' };
    expect(addInSlot(play, 'audio:main', 'x', values).mix).toMatchObject({ main: ['x'], mainValues: [values] });
    expect(addInSlot(play, 'audio:0:0', 'x', values).voicings[0]).toMatchObject({ audio: ['echo', 'x'], audioValues: [undefined, values] });
    const grouped = { ...play, mix: { strips: [], main: [], groups: [{ name: 'Bus', parts: ['a', 'b'], audio: ['echo'] }] } };
    expect(addInSlot(grouped, 'audio:group:Bus', 'x', values).mix?.groups?.[0]).toMatchObject({ audio: ['echo', 'x'], audioValues: [undefined, values] });
    const withPart = addInSlot(play, 'audio-part', 'recordings/a');
    const { name } = audioPartsOf(withPart)[0]!;
    expect(audioPartsOf(addInSlot(withPart, `audio-of:${name}`, 'x', values))[0]).toMatchObject({ features: ['x'], values: [values] });
  });
});
