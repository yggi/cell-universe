import { describe, expect, it } from 'vitest';
import { PATCH_AT, initialPatch } from './fields';
import { sketchOf, waveShape } from './sketch';

describe("a Circuit patch's sketch (decision 165)", () => {
  it('reads the initial patch', () => {
    const s = sketchOf(initialPatch());
    expect(s.category).toBe('None');
    expect(s.filter.kind).toBe('low');
    expect(s.waves.length).toBeGreaterThan(0);
    for (const v of [s.amp.attack, s.amp.decay, s.amp.sustain, s.amp.release, s.filter.frequency]) expect(v).toBeGreaterThanOrEqual(0);
  });

  it('draws what its bytes say', () => {
    const body = initialPatch();
    body[16] = 2; // Bass
    body[PATCH_AT.osc1!.Wave!] = 13;
    body[PATCH_AT.mixer!['Osc 1']!] = 127;
    body[PATCH_AT.mixer!['Osc 2']!] = 0;
    body[PATCH_AT.filter!.Type!] = 5;
    body[PATCH_AT.env1!.Attack!] = 127;
    const s = sketchOf(body);
    expect(s.category).toBe('Bass');
    expect(s.waves).toEqual([{ shape: 'square', level: 1 }]);
    expect(s.filter.kind).toBe('high');
    expect(s.amp.attack).toBe(1);
  });

  it('names every wave a shape', () => {
    expect([0, 1, 2, 7, 12, 13, 17, 20].map(waveShape)).toEqual(['sine', 'triangle', 'saw', 'saw', 'pulse', 'square', 'triangle', 'digital']);
  });
});
