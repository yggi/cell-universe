import { describe, expect, it } from 'vitest';
import { heardFrom, heardSays } from './heard';

describe('what a device was heard sending (decision 064)', () => {
  it('sums up notes, named controls, programs and a clock by channel', () => {
    const clock = Array.from({ length: 49 }, (_, i) => ({ data: [0xf8], at: i * (500 / 24) }));
    const h = heardFrom(
      [
        { data: [0xfa], at: 0 },
        { data: [0x92, 60, 90], at: 10 },
        { data: [0x82, 60, 0], at: 100 },
        { data: [0x92, 67, 0], at: 110 },
        { data: [0x92, 48, 70], at: 120 },
        { data: [0xb2, 74, 20], at: 130 },
        { data: [0xb2, 74, 30], at: 140 },
        { data: [0xc0, 5], at: 150 },
        { data: [0xf0, 0x7e, 0xf7], at: 160 },
        ...clock,
      ],
      [{ name: 'Filter', channel: 3, kind: 'cc', number: 74, source: 'learned' }],
    );
    expect(h.channels).toEqual([
      { channel: 1, notes: 0, controls: [], programs: [5], bends: 0, pressure: 0 },
      { channel: 3, notes: 2, range: [48, 60], controls: [{ number: 74, name: 'Filter', last: 30, count: 2 }], programs: [], bends: 0, pressure: 0 },
    ]);
    expect(h.clock).toEqual({ pulses: 49, bpm: 120, transport: ['start'] });
    expect(heardSays('Keys', h)).toBe('Keys sent 58 messages: channel 1: program 5; channel 3: 2 notes (C3–C4), controls Filter; a clock at 120 BPM, start; 1 system message.');
    expect(heardSays('Keys', heardFrom([]))).toBe('Nothing was heard from Keys.');
  });
});
