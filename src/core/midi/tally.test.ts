import { describe, expect, it } from 'vitest';
import { mergeWays, WayTallier } from './tally';

describe("a port's traffic tallied (decision 094)", () => {
  it('counts what passes, active sensing left out', () => {
    const t = new WayTallier();
    t.take([0xfe], 1);
    expect(t.state(1)).toMatchObject({ count: 0 });
    t.take([0x90, 60, 100], 5);
    expect(t.state(5)).toMatchObject({ count: 1, at: 5 });
  });

  it('holds notes until they are let go, a note-on at velocity 0 letting go', () => {
    const t = new WayTallier();
    t.take([0x90, 60, 100], 1);
    t.take([0x91, 64, 90], 2);
    expect(t.state(2)).toMatchObject({ held: 2, note: { number: 64, velocity: 90, channel: 2, at: 2 } });
    t.take([0x90, 60, 0], 3);
    t.take([0x81, 64, 0], 4);
    expect(t.state(4).held).toBe(0);
    expect(t.state(4).note?.number).toBe(64);
  });

  it('lets go of a channel’s notes on All Notes Off, and of all on Stop', () => {
    const t = new WayTallier();
    t.take([0x90, 60, 100], 1);
    t.take([0x91, 62, 100], 1);
    t.take([0xb0, 123, 0], 2);
    expect(t.state(2)).toMatchObject({ held: 1, cc: { number: 123, value: 0, channel: 1 } });
    t.take([0xfc], 3);
    expect(t.state(3)).toMatchObject({ held: 0, transport: { what: 'stop', at: 3 } });
  });

  it('says when each channel was last heard on', () => {
    const t = new WayTallier();
    t.take([0xb9, 7, 100], 10);
    const s = t.state(10);
    expect(s.channels[9]).toBe(10);
    expect(s.channels.filter((x) => x !== undefined)).toHaveLength(1);
  });

  it('follows a clock and its transport', () => {
    const t = new WayTallier();
    t.take([0xfa], 0);
    for (let i = 0; i < 48; i++) t.take([0xf8], i * (60_000 / (24 * 120)));
    const s = t.state(1000);
    expect(s.transport?.what).toBe('start');
    expect(s.clock).toMatchObject({ running: true, bpm: 120 });
    expect(s.clockAt).toBeGreaterThan(900);
  });

  it('merges a device’s ports, each thing the latest said', () => {
    const a = new WayTallier();
    const b = new WayTallier();
    a.take([0x90, 60, 100], 1);
    b.take([0x90, 67, 100], 2);
    b.take([0x80, 67, 0], 3);
    a.take([0xb0, 1, 5], 4);
    const m = mergeWays(a.state(5), b.state(5));
    expect(m).toMatchObject({ count: 4, at: 4, held: 1, note: { number: 67 }, cc: { number: 1, value: 5 } });
    expect(m.channels[0]).toBe(4);
  });
});
