import { describe, expect, it } from 'vitest';
import { drumMapOf, drumMapped, guessDrums, type PadHeld } from './drums';
import { forVoice } from './voices';

const pad = (key: number, name?: string): PadHeld => ({ key, label: String(key), ...(name ? { name } : {}) });

describe('where a drum score’s drums land', () => {
  const voice = { channel: 1, role: 'drums' as const, drum: (k: number) => 36 + ((((k - 36) % 12) + 12) % 12) };

  it('lays a map over where the driver places them: a drum named finds its pad, a null is not played, the rest as placed', () => {
    const v = drumMapped(voice, { '36': 41, '42': null });
    expect([36, 42, 38].map((k) => v.drum(k))).toEqual([41, undefined, 38]);
    const notes = forVoice(
      [36, 42, 38].map((key) => ({ key, channel: 9 })),
      v,
    );
    expect(notes).toEqual([
      { key: 41, channel: 0 },
      { key: 38, channel: 0 },
    ]);
    expect(drumMapped(voice, {})).toBe(voice);
  });

  it('keeps of a kept map only drums on the voice’s own pads, or not played', () => {
    expect(drumMapOf({ '36': 40, '38': 99, '42': null, x: 40, '46': 'a' }, [pad(40), pad(41)])).toEqual({ '36': 40, '42': null });
    expect(drumMapOf([1, 2], [pad(40)])).toEqual({});
  });

  it('guesses a map from the pads’ sounds, the particular before the general, an open hat never a closed one', () => {
    const pads = [
      pad(40, 'BD 909'),
      pad(41, 'Snare tight'),
      pad(42, 'Open HH'),
      pad(43, 'Hat closed'),
      pad(44, 'Hi Tom'),
      pad(45, 'Tom low'),
      pad(46, 'Clap'),
      pad(47),
      pad(48, 'vox'),
    ];
    const map = guessDrums(pads);
    expect(map).toMatchObject({ '36': 40, '38': 41, '39': 46, '42': 43, '46': 42, '48': 44, '41': 45 });
    expect(map['44']).toBe(43); // a pedal hat finds the closed hat's pad, no other saying it
    expect(map['35']).toBe(40);
    expect(Object.values(map)).not.toContain(48);
  });
});
