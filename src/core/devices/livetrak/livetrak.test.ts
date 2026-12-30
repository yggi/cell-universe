import { describe, expect, it } from 'vitest';
import { devicePage, discover, discoverAudio, DRIVERS } from '../index';
import { anchorsOf, passes } from '../jacks';
import { LIVETRAK_L6_DRIVER as L6, LIVETRAK_L6MAX_DRIVER as L6MAX } from './driver';
import { L6MAX_CONTROLS, UNHEARD, effectOf, followMixer, mixerControls, overwrites, presetFrontmatter, presetOf, presetValues, recallMessage, sent, setMessages } from './mixer';
import { readEntry, type ItemPage } from '../../format/library';
import { writePage } from '../../format/page';
import { givenBy } from '../../format/layer';

describe('the Zoom LiveTrak L6 and L6max (decision 054)', () => {
  it('is found by its Mixer Control Port on each system, never by its jacks’ port or ZOOM L6 Editor’s', () => {
    const mac = discover({
      inputs: [
        { id: 'i1', name: 'L6max MIDI I/O Port' },
        { id: 'i2', name: 'L6max Mixer Control Port' },
        { id: 'i3', name: 'for L6 Editor Port' },
      ],
      outputs: [
        { id: 'o1', name: 'L6max MIDI I/O Port' },
        { id: 'o2', name: 'L6max Mixer Control Port' },
        { id: 'o3', name: 'for L6 Editor Port' },
      ],
    });
    expect(mac.map((f) => [f.driver.id, f.name, f.input?.id, f.output?.id])).toEqual([['zoom-livetrak-l6max', 'L6max Mixer Control Port', 'i2', 'o2']]);
    const windows = discover({
      inputs: [
        { id: 'i1', name: 'ZOOM L6' },
        { id: 'i2', name: 'MIDIIN2 (ZOOM L6)' },
        { id: 'i3', name: 'MIDIIN3 (ZOOM L6)' },
      ],
      outputs: [
        { id: 'o1', name: 'ZOOM L6' },
        { id: 'o2', name: 'MIDIOUT2 (ZOOM L6)' },
        { id: 'o3', name: 'MIDIOUT3 (ZOOM L6)' },
      ],
    });
    expect(windows.map((f) => [f.driver.id, f.name, f.input?.id, f.output?.id])).toEqual([['zoom-livetrak-l6', 'ZOOM L6 (2)', 'i2', 'o2']]);
    // Android names every port by the product (seen on the owner's tablet, cell-universe#60): the second of each is the control port's
    const android = discover({
      inputs: [
        { id: 'i1', name: 'L6max' },
        { id: 'n', name: 'NTS-1 digital kit mkII' },
        { id: 'i2', name: 'L6max' },
        { id: 'i3', name: 'L6max' },
      ],
      outputs: [
        { id: 'o1', name: 'L6max' },
        { id: 'o2', name: 'L6max' },
        { id: 'o3', name: 'L6max' },
      ],
    });
    expect(android.map((f) => [f.driver.id, f.name, f.input?.id, f.output?.id])).toEqual([
      ['zoom-livetrak-l6max', 'L6max', 'i2', 'o2'],
      ['nts-1-mk2', 'NTS-1 digital kit mkII', 'n', undefined],
    ]);
    // its other two its own, so none is offered as a device: the jacks' first, the editor's third (decision 081)
    expect(android[0]!.others?.map((o) => [o.role, o.input?.id, o.output?.id])).toEqual([
      ['jacks', 'i1', 'o1'],
      ['editor', 'i3', 'o3'],
    ]);
    expect(android[0]!.by?.system).toBe('android');
    // or one port alone, that one
    const lone = discover({ inputs: [{ id: 'i1', name: 'L6max' }], outputs: [{ id: 'o1', name: 'L6max' }] });
    expect(lone.map((f) => [f.driver.id, f.input?.id, f.output?.id])).toEqual([['zoom-livetrak-l6max', 'i1', 'o1']]);
    // two alike fit neither: which would be a guess
    expect(
      discover({
        inputs: [],
        outputs: [
          { id: 'o1', name: 'L6max' },
          { id: 'o2', name: 'L6max' },
        ],
      }),
    ).toEqual([]);
    // its page named for the mixer, not its port, the port kept to find it again
    const file = devicePage({ midi: mac[0]! }, '2026-12-06T00:00:00Z');
    expect(file.path).toBe('devices/livetrak-l6max.md');
    expect(String(file.data)).toContain('title: LiveTrak L6max');
    expect(String(file.data)).toContain('port: L6max Mixer Control Port');
  });

  it('claims its USB audio by the name Zoom gives it, each model its own, before the soundcard', () => {
    const found = discoverAudio(
      [
        { id: 'a', label: 'ZOOM L6max', kind: 'input' },
        { id: 'b', label: 'ZOOM L6max', kind: 'output' },
        { id: 'c', label: 'ZOOM L6', kind: 'input' },
        { id: 'd', label: 'Built-in Microphone', kind: 'input' },
      ],
      DRIVERS,
    );
    expect(found.map((f) => [f.driver.id, f.name, f.input?.id, f.output?.id])).toEqual([
      ['zoom-livetrak-l6max', 'ZOOM L6max', 'a', 'b'],
      ['zoom-livetrak-l6', 'ZOOM L6', 'c', undefined],
      ['soundcard', 'Built-in Microphone', 'd', undefined],
    ]);
  });

  it('declares its jacks: six channels or eight, the L6max’s SUB OUT, a USB port that is an interface or a card reader', () => {
    const inputs = (d: typeof L6) => d.jacks!.filter((j) => j.id.startsWith('input-')).map((j) => j.label);
    expect(inputs(L6)).toEqual(['INPUT 1', 'INPUT 2', 'INPUT 3 (L/R)', 'INPUT 4 (L/R)', 'INPUT 5 (L/R)', 'INPUT 6 (L/R)']);
    expect(inputs(L6MAX)).toHaveLength(8);
    expect(L6.jacks!.some((j) => j.id === 'sub-out')).toBe(false);
    expect(L6MAX.jacks!.some((j) => j.id === 'sub-out')).toBe(true);
    const usb = (d: typeof L6, modes = {}) => anchorsOf(d.jacks!, modes).filter((a) => a.jack.usb);
    expect(usb(L6).find((a) => a.key === 'usb.audio.out')?.stream.channels).toBe(12);
    expect(usb(L6MAX).find((a) => a.key === 'usb.audio.out')?.stream.channels).toBe(14);
    expect(usb(L6MAX, { usb: 'stereo-mix' }).find((a) => a.key === 'usb.audio.out')?.stream.channels).toBe(2);
    expect(usb(L6, { usb: 'files' }).map((a) => a.key)).toEqual(['usb.storage.in', 'usb.storage.out']);
    // its two USB MIDI ports each way, each its own anchor: the jacks' port and the mixer's control
    expect(
      usb(L6)
        .filter((a) => a.key.startsWith('usb.midi.in'))
        .map((a) => [a.key, a.label]),
    ).toEqual([
      ['usb.midi.in', 'L6 MIDI I/O Port'],
      ['usb.midi.in.control', 'L6 Mixer Control Port'],
    ]);
  });

  it('passes its channels to its buses and the computer, and its MIDI IN to its MIDI OUT only in Thru', () => {
    const p = (d: typeof L6, from: string, to: string, modes = {}) => passes(d.through, d.jacks!, modes, from, to);
    expect(p(L6, 'input-3.audio.in', 'master.audio.out')).toBe(true);
    expect(p(L6, 'input-3.audio.in', 'usb.audio.out')).toBe(true);
    expect(p(L6MAX, 'input-8.audio.in', 'sub-out.audio.out')).toBe(true);
    // the computer's audio reaches the buses only while USB 1/2 or 3/4 takes a channel's place: a mode of that channel's jack
    expect(p(L6, 'usb.audio.in', 'monitor.audio.out')).toBe(false);
    expect(p(L6, 'usb.audio.in', 'monitor.audio.out', { 'input-5': 'usb-1-2' })).toBe(true);
    expect(p(L6MAX, 'usb.audio.in', 'master.audio.out', { 'input-8': 'usb-3-4' })).toBe(true);
    expect(anchorsOf(L6MAX.jacks!, { 'input-7': 'usb-1-2' }).some((a) => a.jack.id === 'input-7')).toBe(false);
    expect(p(L6, 'master.audio.out', 'input-1.audio.in')).toBe(false);
    expect(p(L6, 'midi-in.midi.in', 'midi-out.midi.out')).toBe(false);
    expect(p(L6, 'midi-in.midi.in', 'midi-out.midi.out', { 'midi-out': 'thru' })).toBe(true);
    expect(p(L6, 'usb.midi.in', 'midi-out.midi.out')).toBe(true);
  });

  it('asks it nothing: no read, no probe, no note; the L6 sent nothing, the L6max only what Zoom documents (decision 056)', () => {
    for (const d of [L6, L6MAX]) expect([d.read, d.probe, d.trigger, d.remoteControl]).toEqual([undefined, undefined, undefined, undefined]);
    expect(L6.capabilities.filter((c) => c.tier !== 'read').every((c) => c.standing === 'blocked')).toBe(true);
    expect(L6MAX.capabilities.filter((c) => c.tier !== 'read').every((c) => c.tier === 'spec')).toBe(true);
  });

  it('names the L6max’s 94 controls by its default CC map, one control to a number, on the channel set in L6 Editor (decision 055)', () => {
    expect(L6MAX_CONTROLS).toHaveLength(94);
    expect(new Set(L6MAX_CONTROLS.map((c) => c.cc)).size).toBe(94);
    // every number is one Zoom's MIDI chart says the mixer takes and sends: 1–31, 33–95, 102–119
    expect(L6MAX_CONTROLS.every((c) => (c.cc >= 1 && c.cc <= 31) || (c.cc >= 33 && c.cc <= 95) || (c.cc >= 102 && c.cc <= 119))).toBe(true);
    expect(L6MAX_CONTROLS.find((c) => c.id === 'level-1')!.cc).toBe(81);
    expect(L6MAX_CONTROLS.find((c) => c.id === 'mute-4')!.cc).toBe(102);
    expect(L6MAX.controls!({ mixer: 3 }).find((c) => c.number === 81)).toEqual({ name: 'LEVEL CH 1', part: 'CH 1', channel: 3, kind: 'cc', number: 81, source: 'driver' });
    expect(mixerControls(1)).toHaveLength(95);
    expect(mixerControls(1).at(-1)).toMatchObject({ name: 'SCENE', kind: 'program', values: ['A', 'B', 'C', 'D'] });
    expect(L6.controls).toBeUndefined();
    expect([effectOf(0), effectOf(42), effectOf(43), effectOf(127)]).toEqual(['AI Noise Reduction', 'Hall', 'Room', 'Echo']);
  });

  it('follows the mixer as it sends: a control known once heard, a scene switched forgetting them all, another channel ignored', () => {
    let s = followMixer(UNHEARD, [0xb0, 81, 100], 1);
    expect(s.values).toEqual({ 'level-1': 100 });
    s = followMixer(s, [0xb0, 102, 127], 1);
    expect(s.values).toEqual({ 'level-1': 100, 'mute-4': 127 });
    expect(followMixer(s, [0xb1, 81, 0], 1)).toBe(s);
    expect(followMixer(s, [0xb0, 120, 0], 1)).toBe(s);
    expect(followMixer(s, [0x90, 60, 100], 1)).toBe(s);
    expect(followMixer(s, [0xc0, 2], 1)).toEqual({ values: {}, scene: 2 });
    expect(followMixer(UNHEARD, [0xb3, 81, 5], 4).values).toEqual({ 'level-1': 5 });
  });

  it('sends a value as its control change, and says what it overwrites: the heard with their way back, the unheard with none (decision 056)', () => {
    const heard = followMixer(UNHEARD, [0xb0, 81, 100], 1);
    expect(setMessages({ 'mute-4': 127, 'level-1': 90, nothing: 3 }, 2)).toEqual([
      [0xb1, 81, 90],
      [0xb1, 102, 127],
    ]);
    expect(overwrites(heard, { 'level-1': 90, 'mute-4': 127 })).toEqual({ back: { 'level-1': 100 }, unheard: ['mute-4'] });
    expect(sent(heard, { 'mute-4': 127 }).values).toEqual({ 'level-1': 100, 'mute-4': 127 });
    expect(recallMessage(2, 1)).toEqual([0xc0, 2]);
  });

  it('keeps a full or a partial preset as a processor page, its heard values by control id, read back as they were', () => {
    let s = followMixer(UNHEARD, [0xb0, 81, 100], 1);
    s = followMixer(s, [0xb0, 82, 64], 1);
    s = followMixer(s, [0xb0, 117, 30], 1);
    expect(presetOf(s, ['ch-1'])).toEqual({ 'level-1': 100 });
    expect(presetOf(s, ['ch-1', 'ch-2', 'mixer'])).toEqual({ 'level-1': 100, 'level-2': 64, 'efx-type': 30 });
    const text = writePage({ frontmatter: presetFrontmatter('Podcast', '2026-12-06T12:00:00Z', presetOf(s, ['ch-1', 'mixer']), 'devices/livetrak-l6max'), body: '' });
    const page = (readEntry('processors/podcast', text) as { page: ItemPage }).page;
    expect([page.kind, page.engine, page.stream, page.source]).toEqual(['processor', 'livetrak-l6max', 'audio', { page: 'devices/livetrak-l6max' }]);
    expect(presetValues(givenBy(page.meta))).toEqual({ 'level-1': 100, 'efx-type': 30 });
    expect(presetValues({ 'level-1': 300, 'pan-1': 2.5, odd: 1, 'pan-2': 70 })).toEqual({ 'pan-2': 70 });
  });
});

describe("its USB audio's tracks (decision 088)", () => {
  it('each mono input, each stereo input a pair, the master a pair, as the manual lists them', () => {
    const t = L6MAX.recordTracks!(14)!;
    expect(t.map((x) => `${x.name}:${x.channels.join('+')}`)).toEqual([
      'Input 1:0',
      'Input 2:1',
      'Input 3:2',
      'Input 4:3',
      'Input 5:4+5',
      'Input 6:6+7',
      'Input 7:8+9',
      'Input 8:10+11',
      'Master:12+13',
    ]);
    // each input's track names its jack, so a soundcheck hears a route on the channel it enters (decision 097)
    expect(t.map((x) => x.jack)).toEqual(['input-1', 'input-2', 'input-3', 'input-4', 'input-5', 'input-6', 'input-7', 'input-8', undefined]);
    expect(L6.recordTracks!(12)!.map((x) => x.channels.length)).toEqual([1, 1, 2, 2, 2, 2, 2]);
    expect(L6MAX.recordTracks!(2)).toBeUndefined();
  });
});
