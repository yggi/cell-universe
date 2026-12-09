import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_SOUND_PARAMETERS } from '../devices/circuit-tracks/sound';
import { NTS_1_PARAMETERS } from '../devices/nts-1/parameters';
import { choiceValue, deviceKnobs, knobKey, knobMessages, learnedKnobs, restingChoice, sixteenthMs, valueOf, waitFor } from './device-knobs';
import { learnedControls } from '../midi/controls';

describe("a device's voice with knobs of its own (decision 117)", () => {
  it('offers its part’s sound parameters over a range or a choice, its patch first, keyed by a word', () => {
    const synth2 = deviceKnobs(CIRCUIT_TRACKS_SOUND_PARAMETERS, 'synth2', 'Synth 2');
    expect(synth2.length).toBeGreaterThan(10);
    for (const k of synth2) {
      expect(k.name).toMatch(/^[A-Za-z]\w*$/);
      expect(k.parameter.address).toMatchObject({ part: 'synth2' });
      expect(k.label.startsWith('Synth 2')).toBe(false);
      expect(k.parameter.domain.kind === 'choice').toBe(!!k.choices);
    }
    expect(new Set(synth2.map((k) => k.name)).size).toBe(synth2.length);
    // (decision 119) its patch, which a program change recalls, first, picked among 64
    expect(synth2[0]).toMatchObject({ name: 'synth2_patch', label: 'patch', value: 0 });
    expect(synth2[0]!.choices).toHaveLength(64);
    expect(synth2.filter((k) => k.parameter.recalls)).toHaveLength(1);
    expect(deviceKnobs(CIRCUIT_TRACKS_SOUND_PARAMETERS, 'midi1')).toEqual([]);
    // the NTS-1's knobs and its types, a choice by CC
    const nts = deviceKnobs(NTS_1_PARAMETERS, 'nts-1');
    expect(nts.find((k) => k.parameter.id === 'filter.cutoff')?.name).toBe('filter_cutoff');
    expect(nts.filter((k) => k.choices).every((k) => k.parameter.address.kind === 'cc')).toBe(true);
    expect(knobKey('drums.drum-1.pitch')).toBe('drums_drum_1_pitch');
  });

  it('keeps a choice as the device labels it, and recalls a patch before the knobs it would reset (decision 119)', () => {
    const synth2 = deviceKnobs(CIRCUIT_TRACKS_SOUND_PARAMETERS, 'synth2', 'Synth 2');
    const patch = synth2[0]!;
    expect(restingChoice(patch)).toBe(1);
    for (let n = 1; n <= 64; n++) expect(choiceValue(patch, n)).toBe(n - 1);
    expect(choiceValue(patch, 65)).toBeUndefined();
    expect(choiceValue(patch, 'six')).toBeUndefined();
    const cutoff = synth2.find((k) => k.parameter.address.kind === 'cc' && !k.choices)!;
    // the patch first, whatever order the voicing keeps them in
    const sent = knobMessages([...synth2].reverse(), { [cutoff.name]: 1 }, 2, { synth2_patch: 6 });
    expect(sent[0]).toEqual([0xc1, 5]);
    expect(sent[1]![0]).toBe(0xb1);
    // a choice not among the device's sends nothing
    expect(knobMessages(synth2, {}, 2, { synth2_patch: 99 })).toEqual([]);
  });

  it('offers the controls the person learned on its page, on its channel, where no driver documents them (decision 119)', () => {
    const controls = learnedControls({
      controls: [
        { name: 'Wobble', channel: 1, cc: 21, impact: 'transient' },
        { name: 'Space', channel: 1, nrpn: '3:7' },
        { name: 'Elsewhere', channel: 2, cc: 22 },
        { name: 'Patch', channel: 1, program: true },
      ],
    });
    const knobs = learnedKnobs(controls, 'midi', 1);
    expect(knobs.map((k) => [k.name, k.label, k.learned])).toEqual([
      ['learned_1_cc_21', 'Wobble', true],
      ['learned_1_nrpn_391', 'Space', true],
    ]);
    expect(knobMessages(knobs, { learned_1_cc_21: 1, learned_1_nrpn_391: 0.5 }, 1)).toEqual([
      [0xb0, 21, 127],
      [0xb0, 99, 3],
      [0xb0, 98, 7],
      [0xb0, 6, 64],
    ]);
    // a driver's own parameter at the same address keeps its place
    const nts = deviceKnobs(NTS_1_PARAMETERS, 'nts-1');
    const cc = (nts.find((k) => k.name === 'filter_cutoff')!.parameter.address as { number: number }).number;
    expect(learnedKnobs(learnedControls({ controls: [{ name: 'Mine', channel: 1, cc }] }), 'nts-1', 1, nts)).toEqual([]);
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
