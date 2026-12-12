import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER } from './driver';
import { CIRCUIT_TRACKS_SOUND_PARAMETERS, synthValues } from './sound';
import { PATCH_FIELDS } from './editor';
import { UNKNOWN_STATE, diff, follow, messagesFor, valueWords, type ParameterState } from '../state';
import { PATCH_BYTES } from '../../engines/circuit';

const channels = { synth1: 1, synth2: 2, drums: 10 };
const params = CIRCUIT_TRACKS_DRIVER.parameters!;
const take = (s: ParameterState, ...ms: number[][]) => ms.reduce((x, m) => follow(x, params, m, channels, 'heard', 't'), s);

describe('the Circuit Tracks’ sound as its state’s parameters (decision 074)', () => {
  it('declares each synth’s live fields, its patch select that recalls, and the drums’', () => {
    const live = PATCH_FIELDS.filter((f) => f.live && !f.live.toggle).length;
    // and the two LFOs' four flags and fade mode, each a band of a shared NRPN
    expect(CIRCUIT_TRACKS_SOUND_PARAMETERS.filter((p) => p.address.kind !== 'menu' && p.address.part === 'synth1')).toHaveLength(live + 1 + 10);
    expect(CIRCUIT_TRACKS_SOUND_PARAMETERS.filter((p) => p.recalls).map((p) => p.id)).toEqual(['synth1.patch', 'synth2.patch', 'project']);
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

  it('sets and hears each LFO flag by its band of the shared NRPN 0:122, the others left as known (decision 153)', () => {
    const oneShot = params.find((p) => p.id === 'synth1.lfo2.One shot')!;
    const keySync = params.find((p) => p.id === 'synth1.lfo2.Key sync')!;
    const fade = params.find((p) => p.id === 'synth1.lfo2.Fade mode')!;
    expect(oneShot.address).toMatchObject({ kind: 'nrpn', msb: 0, lsb: 122, band: [22, 23] });
    // heard: 0:122 = 23 is LFO 2's one shot on, then 25 its key sync on; 0:123 = 6 its fade mode's third
    const s = take(UNKNOWN_STATE, [0xb0, 99, 0], [0xb0, 98, 122], [0xb0, 6, 23], [0xb0, 6, 25], [0xb0, 98, 123], [0xb0, 6, 6]);
    expect(s.values[oneShot.id]?.value).toBe(1);
    expect(s.values[keySync.id]?.value).toBe(1);
    expect(s.values['synth1.lfo1.One shot']).toBeUndefined();
    expect(valueWords(fade, s.values[fade.id]!.value)).toBe('gate in');
    // sent: off is the band's first
    const d = diff(s, params, { [oneShot.id]: 0 });
    expect(messagesFor(d.changes, channels)).toEqual([
      [0xb0, 99, 0],
      [0xb0, 98, 122],
      [0xb0, 6, 22],
    ]);
  });

  it('declares the project’s parameters on channel 16, and its project select forgets the synths and drums too', () => {
    const reverb = params.find((p) => p.id === 'project.reverb.Type')!;
    const all = { ...channels, project: 16 };
    const s = [
      [0xbf, 99, 1],
      [0xbf, 98, 18],
      [0xbf, 6, 3],
      [0xb1, 74, 30],
      [0xb0, 74, 9],
    ].reduce((x, m) => follow(x, params, m, all, 'heard', 't'), UNKNOWN_STATE);
    expect(valueWords(reverb, s.values[reverb.id]!.value)).toBe('small hall');
    expect(s.values['project.master.Frequency']).toBeUndefined();
    const loaded = follow(s, params, [0xcf, 2], all, 'sent', 't');
    expect(loaded.values.project?.value).toBe(2);
    expect(Object.keys(loaded.values)).toEqual(['project']);
  });

  it('reads a patch’s bytes into its synth’s values, each within its field’s range', () => {
    const body = new Uint8Array(PATCH_BYTES).fill(200);
    const v = synthValues('synth2', body);
    const f = PATCH_FIELDS.find((x) => x.live?.cc === 74)!;
    expect(v[`synth2.${f.id}`]).toBe(f.hi);
    expect(Object.keys(v).every((id) => params.some((p) => p.id === id))).toBe(true);
  });
});
