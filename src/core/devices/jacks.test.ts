import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_JACKS, CIRCUIT_TRACKS_THROUGH, EP_133_JACKS, SOUNDCARD_DRIVER } from './index';
import { anchorFor, anchorsOf, inp, jack, modeOf, outp, passes, streamKey, type Jack, type Through } from './jacks';

describe("a device's jacks (decision 053)", () => {
  it('anchors each stream: a jack carrying one thing by its name, a bundle by its name and signal', () => {
    const ct = anchorsOf(CIRCUIT_TRACKS_JACKS);
    expect(ct.filter((a) => a.stream.direction === 'in').map((a) => a.label)).toEqual(['USB · MIDI', 'MIDI In', 'Inputs 1 and 2', 'microSD']);
    expect(ct.filter((a) => a.stream.direction === 'out').map((a) => a.label)).toEqual([
      'USB · MIDI',
      'MIDI Out',
      'MIDI Thru',
      'Outputs L/Mono and R',
      'Headphones',
      'Sync',
      'microSD',
    ]);
    const ep = anchorsOf(EP_133_JACKS);
    expect(ep.filter((a) => a.jack.usb).map((a) => a.key)).toEqual(['usb.midi.in', 'usb.midi.out', 'usb.audio.in', 'usb.audio.out']);
    // every jack says where it was seen
    expect([...CIRCUIT_TRACKS_JACKS, ...EP_133_JACKS].every((j) => j.seen.length > 10)).toBe(true);
  });

  it("anchors a route's end by the jack its words name, else the first not over USB", () => {
    const ct = anchorsOf(CIRCUIT_TRACKS_JACKS);
    expect(anchorFor(ct, 'audio', 'out', 'headphones')?.key).toBe('headphones.audio.out');
    expect(anchorFor(ct, 'audio', 'out', 'Outputs L/Mono and R')?.key).toBe('outputs.audio.out');
    expect(anchorFor(ct, 'audio', 'out', 'the main ones')?.key).toBe('outputs.audio.out');
    expect(anchorFor(ct, 'midi', 'in')?.key).toBe('midi-in.midi.in');
    // nothing carries audio into the Circuit Tracks over USB, or MIDI into the soundcard
    expect(
      anchorFor(
        ct.filter((a) => a.jack.usb),
        'audio',
        'in',
      ),
    ).toBeUndefined();
    expect(anchorFor(anchorsOf(SOUNDCARD_DRIVER.jacks!), 'midi', 'in')).toBeUndefined();
  });

  it('passes a signal through a device as it declares, its jacks in their modes', () => {
    const at = (from: string, to: string, modes = {}) => passes(CIRCUIT_TRACKS_THROUGH, CIRCUIT_TRACKS_JACKS, modes, from, to);
    expect(at('inputs.audio.in', 'outputs.audio.out')).toBe(true);
    expect(at('inputs.audio.in', 'headphones.audio.out')).toBe(true);
    expect(at('inputs.audio.in', 'sync.clock.out')).toBe(false);
    // its MIDI Thru passes MIDI In by default, and nothing when it duplicates the Out (p. 107)
    expect(at('midi-in.midi.in', 'midi-thru.midi.out')).toBe(true);
    expect(at('midi-in.midi.in', 'midi-thru.midi.out', { 'midi-thru': 'duplicate' })).toBe(false);
    expect(
      modeOf(
        CIRCUIT_TRACKS_JACKS.find((j) => j.id === 'midi-thru')!,
        'duplicate',
      ).label,
    ).toBe('Duplicate');
    // a device that declares nothing passes the same signal, as before its jacks were known
    expect(passes(undefined, EP_133_JACKS, {}, 'input.audio.in', 'output.audio.out')).toBe(true);
    expect(passes(undefined, EP_133_JACKS, {}, 'input.audio.in', 'midi-out.midi.out')).toBe(false);
  });
});
