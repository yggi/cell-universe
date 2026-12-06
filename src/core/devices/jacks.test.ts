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

  // The model held against the next device, the Zoom LiveTrak L6 (cell-universe#7): no driver yet, its jacks as data to
  // see that they fit, read in docs [zoomcorp.com/manuals/l6-en, read 2026-12-06]; the USB counts from its specifications.
  it('holds a mixer: inputs mixed to its outputs, a USB port that is an interface or a card reader, MIDI ports with their own jobs', () => {
    const L6 = 'Zoom L6 operation manual';
    const l6: Jack[] = [
      jack('input-1', 'INPUT 1', 'XLR/TRS combo', [inp('audio', 1)], L6),
      jack('input-2', 'INPUT 2', 'XLR/TRS combo', [inp('audio', 1)], L6),
      ...[3, 4, 5, 6].map((n) => jack(`input-${n}`, `INPUT ${n} (L/R)`, '¼″ TS ×2', [inp('audio', 2)], L6)),
      jack('aux-1', 'AUX SEND 1', '¼″ TRS', [outp('audio', 1)], L6),
      jack('aux-2', 'AUX SEND 2', '¼″ TRS', [outp('audio', 1)], L6),
      jack('master', 'MASTER L/R', '¼″ TRS ×2', [outp('audio', 2)], L6),
      jack('monitor', 'MONITOR', 'headphones', [outp('audio', 2)], L6),
      jack('midi-in', 'MIDI IN', '3.5 mm TRS', [inp('midi')], L6),
      jack('midi-out', 'MIDI OUT', '3.5 mm TRS', [outp('midi')], L6),
      {
        id: 'usb',
        label: 'USB',
        connector: 'USB-C',
        usb: true,
        modes: [
          {
            id: 'interface',
            label: 'Audio interface',
            streams: [
              outp('audio', 12),
              inp('audio', 4),
              inp('midi', 1, 'L6 MIDI I/O Port'),
              outp('midi', 1, 'L6 MIDI I/O Port'),
              { ...inp('midi', 1, 'L6 Mixer Control Port'), id: 'control' },
            ],
          },
          { id: 'files', label: 'File transfer', streams: [inp('storage'), outp('storage')] },
        ],
        seen: `${L6}: "Using as an audio interface"; "This puts the L6 into file transfer mode"`,
      },
      jack('microsd', 'microSD', 'microSD card', [inp('storage'), outp('storage')], L6),
    ];
    const through: Through[] = [
      ...[1, 2, 3, 4, 5, 6].flatMap((n) => ['master', 'aux-1', 'aux-2', 'monitor'].map((to) => ({ from: `input-${n}.audio.in`, to: `${to}.audio.out`, seen: L6 }))),
      { from: 'usb.audio.in', to: 'master.audio.out', seen: `${L6}: USB 1/2 and 3/4 to channels 5 and 6` },
      ...[1, 2, 3, 4, 5, 6].map((n) => ({ from: `input-${n}.audio.in`, to: 'usb.audio.out', seen: `${L6}: its inputs recorded over USB` })),
      { from: 'usb.midi.in', to: 'midi-out.midi.out', seen: `${L6}: port 1 uses "the MIDI IN/OUT jacks as a USB MIDI interface"` },
    ];
    expect(
      anchorsOf(l6)
        .filter((a) => a.stream.direction === 'out')
        .map((a) => a.key),
    ).toContain('usb.audio.out');
    expect(
      anchorsOf(l6, { usb: 'files' })
        .filter((a) => a.jack.usb)
        .map((a) => a.key),
    ).toEqual(['usb.storage.in', 'usb.storage.out']);
    expect(passes(through, l6, {}, 'input-3.audio.in', 'master.audio.out')).toBe(true);
    expect(passes(through, l6, {}, 'input-3.audio.in', streamKey('usb', outp('audio')))).toBe(true);
    // its two USB MIDI ports into it, each its own anchor: the jacks' port and the mixer's control
    expect(
      anchorsOf(l6)
        .filter((a) => a.key.startsWith('usb.midi.in'))
        .map((a) => [a.key, a.label]),
    ).toEqual([
      ['usb.midi.in', 'L6 MIDI I/O Port'],
      ['usb.midi.in.control', 'L6 Mixer Control Port'],
    ]);
  });
});
