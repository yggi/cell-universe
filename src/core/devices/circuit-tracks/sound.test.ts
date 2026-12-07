import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER } from './driver';
import { CIRCUIT_TRACKS_SOUND_PARAMETERS, synthValues } from './sound';
import { PATCH_FIELDS } from './editor';
import { UNKNOWN_STATE, follow, type ParameterState } from '../state';
import { PATCH_BYTES } from '../../circuit/patch';

const channels = { synth1: 1, synth2: 2, drums: 10 };
const params = CIRCUIT_TRACKS_DRIVER.parameters!;
const take = (s: ParameterState, ...ms: number[][]) => ms.reduce((x, m) => follow(x, params, m, channels, 'heard', 't'), s);

describe('the Circuit Tracks’ sound as its state’s parameters (decision 074)', () => {
  it('declares each synth’s live fields, its patch select that recalls, and the drums’', () => {
    const live = PATCH_FIELDS.filter((f) => f.live && !f.live.toggle).length;
    expect(CIRCUIT_TRACKS_SOUND_PARAMETERS.filter((p) => p.address.kind !== 'menu' && p.address.part === 'synth1')).toHaveLength(live + 1);
    expect(CIRCUIT_TRACKS_SOUND_PARAMETERS.filter((p) => p.recalls).map((p) => p.id)).toEqual(['synth1.patch', 'synth2.patch']);
    expect(CIRCUIT_TRACKS_SOUND_PARAMETERS.filter((p) => p.id.startsWith('drums.'))).toHaveLength(28);
  });

  it('follows a knob by its CC and by its NRPN on the synth’s channel, and forgets one synth when its patch is chosen', () => {
    const cutoff = CIRCUIT_TRACKS_SOUND_PARAMETERS.find((p) => p.address.kind === 'cc' && p.address.number === 74 && p.address.part === 'synth2')!;
    const nrpn = CIRCUIT_TRACKS_SOUND_PARAMETERS.find((p) => p.address.kind === 'nrpn' && p.address.part === 'synth1')!;
    const a = nrpn.address as { msb: number; lsb: number };
    const s = take(UNKNOWN_STATE, [0xb1, 74, 30], [0xb0, 99, a.msb], [0xb0, 98, a.lsb], [0xb0, 6, 1]);
    expect(s.values[cutoff.id]?.value).toBe(30);
    expect(s.values[nrpn.id]).toBeDefined();
    const chosen = take(s, [0xc0, 4]);
    expect(chosen.values[cutoff.id]?.value).toBe(30);
    expect(chosen.values[nrpn.id]).toBeUndefined();
    expect(chosen.values['synth1.patch']?.value).toBe(4);
  });

  it('reads a patch’s bytes into its synth’s values, each within its field’s range', () => {
    const body = new Uint8Array(PATCH_BYTES).fill(200);
    const v = synthValues('synth2', body);
    const f = PATCH_FIELDS.find((x) => x.live?.cc === 74)!;
    expect(v[`synth2.${f.id}`]).toBe(f.hi);
    expect(Object.keys(v).every((id) => params.some((p) => p.id === id))).toBe(true);
  });
});
