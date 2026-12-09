import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_SOUND_PARAMETERS } from '../devices/circuit-tracks/sound';
import { NTS_1_PARAMETERS } from '../devices/nts-1/parameters';
import { deviceKnobs, knobKey, knobMessages, sixteenthMs, valueOf, waitFor } from './device-knobs';

describe("a device's voice with knobs of its own (decision 117)", () => {
  it('offers its part’s sound parameters over a range, keyed by a word, and nothing that recalls or chooses', () => {
    const synth2 = deviceKnobs(CIRCUIT_TRACKS_SOUND_PARAMETERS, 'synth2', 'Synth 2');
    expect(synth2.length).toBeGreaterThan(10);
    for (const k of synth2) {
      expect(k.name).toMatch(/^[A-Za-z]\w*$/);
      expect(k.parameter.address).toMatchObject({ part: 'synth2' });
      expect(k.parameter.domain.kind).toBe('range');
      expect(k.label.startsWith('Synth 2')).toBe(false);
    }
    expect(synth2.some((k) => k.parameter.recalls)).toBe(false);
    expect(new Set(synth2.map((k) => k.name)).size).toBe(synth2.length);
    expect(deviceKnobs(CIRCUIT_TRACKS_SOUND_PARAMETERS, 'midi1')).toEqual([]);
    // the NTS-1's types (a choice) are left out, its knobs kept
    const nts = deviceKnobs(NTS_1_PARAMETERS, 'nts-1');
    expect(nts.find((k) => k.parameter.id === 'filter.cutoff')?.name).toBe('filter_cutoff');
    expect(nts.some((k) => /type/i.test(k.parameter.name))).toBe(false);
    expect(knobKey('drums.drum-1.pitch')).toBe('drums_drum_1_pitch');
  });

  it('sends a share as its driver documents it, on the voice’s channel', () => {
    const nts = deviceKnobs(NTS_1_PARAMETERS, 'nts-1');
    const cutoff = nts.find((k) => k.name === 'filter_cutoff')!;
    const cc = (cutoff.parameter.address as { number: number }).number;
    expect(valueOf(cutoff, 0)).toBe(0);
    expect(valueOf(cutoff, 1)).toBe(127);
    expect(knobMessages(nts, { filter_cutoff: 0.5, unknown: 1 }, 3)).toEqual([[0xb2, cc, 64]]);
    expect(knobMessages(nts, {}, 3)).toEqual([]);
    // an NRPN's three messages, where the guide gives one
    const synth1 = deviceKnobs(CIRCUIT_TRACKS_SOUND_PARAMETERS, 'synth1', 'Synth 1');
    const nrpn = synth1.find((k) => k.parameter.address.kind === 'nrpn');
    if (nrpn) expect(knobMessages(synth1, { [nrpn.name]: 1 }, 1).map((m) => m[1])).toEqual([99, 98, 6]);
  });

  it('paces a sweep at a sixteenth a message', () => {
    expect(sixteenthMs(120)).toBe(125);
    expect(waitFor(undefined, 1000, 125)).toBe(0);
    expect(waitFor(1000, 1050, 125)).toBe(75);
    expect(waitFor(1000, 1200, 125)).toBe(0);
  });
});
