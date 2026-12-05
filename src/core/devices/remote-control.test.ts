// The remotes' bytes (decision 020), each written here by hand from the vendor's document, never from the code:
// Novation's Circuit Tracks Programmer's Reference Guide v3 and User Guide v3, and Teenage Engineering's EP-133 guide,
// section 14 (docs/devices.md has the pages). A status byte is the kind's high nibble and the channel less one.
import { PanelRuntime } from '@yggi/webmidi/panels';
import { describe, expect, it } from 'vitest';
import { channelsOf, CIRCUIT_TRACKS_CONTROL, DRIVERS, EP_133_CONTROL, isLive, type RemoteControl } from './index';

const hex = (s: string) => s.split(/\s+/).map((h) => parseInt(h, 16));
const play = (control: RemoteControl, channels: Record<string, number> = {}) => new PanelRuntime(control.panel(channels));

describe('the Circuit Tracks remote control', () => {
  it('turns a synth’s macro knobs with CC 80–87 on its channel (Programmer’s Reference Guide pp. 3, 5–8)', () => {
    const r = play(CIRCUIT_TRACKS_CONTROL);
    expect(r.move('tracks/synth1/macros/macro1', { x: 1 })).toEqual([hex('B0 50 7F')]);
    expect(r.move('tracks/synth1/macros/macro1', { x: 0 })).toEqual([hex('B0 50 00')]);
    expect(r.move('tracks/synth1/macros/macro4', { x: 0.5 })).toEqual([hex('B0 53 40')]);
    expect(r.move('tracks/synth2/macros/macro8', { x: 1 })).toEqual([hex('B1 57 7F')]);
    expect(r.move('tracks/synth2/macros/macro5', { x: 1 })).toEqual([hex('B1 54 7F')]);
  });

  it('plays a synth’s keys as notes on its channel (User Guide p. 38)', () => {
    const r = play(CIRCUIT_TRACKS_CONTROL);
    expect(r.strike('tracks/synth1/keys', 60, 100)).toEqual([hex('90 3C 64')]);
    expect(r.unstrike('tracks/synth1/keys', 60)).toEqual([hex('80 3C 00')]);
    expect(r.strike('tracks/synth2/keys', 48, 127)).toEqual([hex('91 30 7F')]);
    expect(r.strike('tracks/synth2/keys', 72, 1)).toEqual([hex('91 48 01')]);
  });

  it('strikes drums 1–4 as notes 60, 62, 64 and 65 on channel 10 (p. 11)', () => {
    const r = play(CIRCUIT_TRACKS_CONTROL);
    expect([60, 62, 64, 65].flatMap((n) => r.strike('tracks/drums/pads', n, 100))).toEqual([hex('99 3C 64'), hex('99 3E 64'), hex('99 40 64'), hex('99 41 64')]);
    expect(r.strike('tracks/drums/pads', 61, 100)).toEqual([]);
  });

  it('takes the channels set, 1–15, each part its default otherwise (User Guide p. 103)', () => {
    expect(channelsOf(CIRCUIT_TRACKS_CONTROL)).toEqual({ synth1: 1, synth2: 2, drums: 10 });
    expect(channelsOf(CIRCUIT_TRACKS_CONTROL, { synth1: 5, synth2: 16, drums: 0.5 })).toEqual({ synth1: 5, synth2: 2, drums: 10 });
    const r = play(CIRCUIT_TRACKS_CONTROL, { synth1: 5, drums: 11 });
    expect(r.move('tracks/synth1/macros/macro1', { x: 1 })).toEqual([hex('B4 50 7F')]);
    expect(r.strike('tracks/drums/pads', 60, 100)).toEqual([hex('9A 3C 64')]);
  });
});

describe('the EP-133 remote control', () => {
  it('lays each group’s pads as the device does, three to a row: 7 8 9 / 4 5 6 / 1 2 3 / . 0 ENTER, a group at a time', () => {
    const r = play(EP_133_CONTROL);
    const a = r.panel.controls.find((c) => c.key === 'pads/A/pads')!;
    expect([a.columns, a.labels]).toEqual([3, ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', 'ENTER']]);
    expect(a.notes).toEqual([45, 46, 47, 42, 43, 44, 39, 40, 41, 36, 37, 38]);
    expect(r.panel.children[0]).toMatchObject({ kind: 'group', tabs: true });
  });

  it('strikes a pad as its note on channel 1: groups from 36, 48, 60, 72, the pads . 0 ENTER 1 … 9 (14.1, 14.2)', () => {
    const r = play(EP_133_CONTROL);
    expect(r.strike('pads/A/pads', 36, 100)).toEqual([hex('90 24 64')]); // A .
    expect(r.strike('pads/A/pads', 38, 100)).toEqual([hex('90 26 64')]); // A ENTER
    expect(r.strike('pads/A/pads', 45, 100)).toEqual([hex('90 2D 64')]); // A 7
    expect(r.strike('pads/B/pads', 51, 100)).toEqual([hex('90 33 64')]); // B 1
    expect(r.strike('pads/C/pads', 68, 100)).toEqual([hex('90 44 64')]); // C 6
    expect(r.strike('pads/D/pads', 83, 100)).toEqual([hex('90 53 64')]); // D 9
    expect(r.unstrike('pads/D/pads', 83)).toEqual([hex('80 53 00')]);
  });

  it('sends vibrato on CC 1 and the sustain pedal on CC 64, 1–127 as the map writes them (14.5)', () => {
    const r = play(EP_133_CONTROL);
    expect(r.move('play/vibrato', { x: 1 })).toEqual([hex('B0 01 7F')]);
    expect(r.move('play/vibrato', { x: 0 })).toEqual([hex('B0 01 01')]);
    expect(r.move('play/sustain', { x: 1 })).toEqual([hex('B0 40 7F')]);
    expect(r.move('play/sustain', { x: 0 })).toEqual([hex('B0 40 01')]);
  });

  it('plays on the channel set, 1–16 (14.1)', () => {
    const r = play(EP_133_CONTROL, { ep133: 16 });
    expect(r.strike('pads/A/pads', 37, 100)).toEqual([hex('9F 25 64')]); // A 0
    expect(channelsOf(EP_133_CONTROL, { ep133: 17 })).toEqual({ ep133: 1 });
  });
});

describe('live control (decision 020)', () => {
  it('lets notes and control changes through, and nothing else', () => {
    expect(isLive(hex('90 3C 64'))).toBe(true);
    expect(isLive(hex('80 3C 00'))).toBe(true);
    expect(isLive(hex('BF 50 7F'))).toBe(true);
    expect(isLive(hex('C0 05'))).toBe(false); // a program change: a patch loaded (Programmer's Reference Guide p. 10)
    expect(isLive(hex('F0 00 20 29 01 64 40 00 F7'))).toBe(false);
    expect(isLive(hex('E0 00 40'))).toBe(false);
    expect(isLive(hex('90 80 64'))).toBe(false);
  });

  it('every control of every remote control resolves, and sends only live messages', () => {
    const controls = DRIVERS.flatMap((d) => (d.remoteControl ? [d.remoteControl] : []));
    expect(controls).toEqual([CIRCUIT_TRACKS_CONTROL, EP_133_CONTROL]);
    for (const control of controls) {
      const r = play(control);
      expect(r.panel.errors).toEqual([]);
      const sent = r.panel.controls.flatMap((c) => [
        ...r.move(c.key, { x: 1 }),
        ...r.move(c.key, { x: 0 }),
        ...c.notes.flatMap((n) => [...r.strike(c.key, n), ...r.unstrike(c.key, n)]),
      ]);
      expect(sent.length).toBeGreaterThan(0);
      expect(sent.filter((m) => !isLive(m))).toEqual([]);
    }
  });
});
