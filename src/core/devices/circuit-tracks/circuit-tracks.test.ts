// The Circuit Tracks' working memory and patch editor (decision 045), its bytes written here by hand from Novation's
// Programmer's Reference Guide v3 (pp. 13–15) and, for what the device says on its own, from NC Editor's TouchOSC script
// (read 2026-12-06); run against a fake device, not yet on hardware.
import { describe, expect, it } from 'vitest';
import * as circuitEngine from '../../engines/circuit';
import { patchSysex, readPatchSysex } from '../../engines/circuit';
import type { Link } from '../driver';
import {
  changedFields,
  fieldById,
  fieldValue,
  initialPatch,
  LIVE_ONLY,
  MOD_SLOTS,
  PATCH_EDITOR,
  PATCH_FIELDS,
  patchFollower,
  patchPageFiles,
  renamedPatch,
  shownValue,
  withField,
} from './editor';
import { currentPatch, currentPatches, loadCurrentPatch, readNotice } from './sysex';
import { CIRCUIT_TRACKS_DRIVER } from './driver';
import { modelLink, modelOf } from '../model';

const hex = (s: string) => s.split(/\s+/).map((h) => parseInt(h, 16));
const show = (b: ArrayLike<number>) => [...Array.from(b)].map((x) => x.toString(16).padStart(2, '0')).join(' ');

/**
 * The Circuit Tracks' model (decision 112) as a link, what was sent logged: a synth `held` has no patch for answers
 * nothing, and with `ignoreLoads` it takes no load, so what a driver says then is seen.
 */
function fakeCircuit(held: Uint8Array[], options: { ignoreLoads?: boolean } = {}) {
  const model = modelOf(CIRCUIT_TRACKS_DRIVER, { patches: held })!;
  const inner = modelLink(model);
  const log: string[] = [];
  const link: Link = {
    send(bytes) {
      log.push(`send ${bytes.length}`);
      if (!options.ignoreLoads) inner.send(bytes);
    },
    pause: async (ms) => void log.push(`pause ${ms}`),
    request: async (bytes, fits, ms) => {
      log.push(show(bytes));
      return held[bytes[7]!] ? inner.request(bytes, fits, ms) : null;
    },
  };
  return { link, log, model };
}

describe('the Circuit Tracks’ working memory (pp. 13–14)', () => {
  it('reads both synths by the dump request, 20 ms apart, and says which didn’t answer', async () => {
    const { link, log } = fakeCircuit([initialPatch('One')]);
    const got = await currentPatches(link);
    expect(log).toEqual(['f0 00 20 29 01 64 40 00 f7', 'pause 20', 'f0 00 20 29 01 64 40 01 f7']);
    expect(got.problems).toEqual(['synth 2: no patch came back within a second']);
    expect(readPatchSysex(got.replies[0]!)).toMatchObject({ name: 'One' });
  });

  it('loads a patch into a synth by Replace Current Patch, F0 00 20 29 01 64 00 <synth> 00 <340> F7, then reads it back', async () => {
    const { link, log, model } = fakeCircuit([initialPatch('One'), initialPatch('Two')]);
    const sent: number[][] = [];
    const watched = { ...link, send: (b: Uint8Array) => (sent.push([...b.slice(0, 9), b[349]!]), link.send(b)) };
    const patch = renamedPatch(initialPatch(), 'Bass');
    expect(await loadCurrentPatch(watched, 1, patch)).toEqual({ ok: true });
    expect(sent).toEqual([hex('F0 00 20 29 01 64 00 01 00 F7')]);
    expect(log).toEqual(['send 350', 'pause 20', 'f0 00 20 29 01 64 40 01 f7']);
    expect(readPatchSysex((await currentPatch(modelLink(model), 1))!)).toMatchObject({ name: 'Bass' });
  });

  it('says so when the synth holds something else after a load, or says nothing', async () => {
    const quiet = fakeCircuit([initialPatch('One')], { ignoreLoads: true });
    expect(await loadCurrentPatch(quiet.link, 0, renamedPatch(initialPatch(), 'Other'))).toEqual({ ok: false, problem: expect.stringContaining('byte 1 differs') });
    expect(await loadCurrentPatch(fakeCircuit([], { ignoreLoads: true }).link, 1, initialPatch())).toEqual({ ok: false, problem: expect.stringContaining('said nothing back') });
    expect(await loadCurrentPatch(fakeCircuit([]).link, 0, new Uint8Array(12))).toEqual({ ok: false, problem: 'a patch is 340 bytes, not 12' });
  });

  it('hears a track chosen on the device, 0–7 in its order, and its projects opened (NC Editor’s script, read)', () => {
    expect(readNotice(hex('F0 00 20 29 01 64 04 03 01 F7'))).toEqual({ kind: 'track', track: 'synth2' });
    expect(readNotice(hex('F0 00 20 29 01 64 04 03 02 F7'))).toEqual({ kind: 'track', track: 'midi1' });
    expect(readNotice(hex('F0 00 20 29 01 64 04 03 07 F7'))).toEqual({ kind: 'track', track: 'drum4' });
    expect(readNotice(hex('F0 00 20 29 01 64 04 11 F7'))).toEqual({ kind: 'projects' });
    expect(readNotice(hex('F0 00 20 29 01 64 04 03 08 F7'))).toBeNull();
    expect(readNotice(hex('F0 00 20 29 01 60 04 03 00 F7'))).toBeNull();
    expect(readNotice(hex('B0 03 00'))).toBeNull();
  });
});

describe('the patch editor (decision 045)', () => {
  it('places every field on a byte of its own among the parameters, the mod matrix and the macros, 32–339', () => {
    const at = PATCH_FIELDS.map((f) => f.at);
    expect(new Set(at).size).toBe(at.length);
    expect(Math.min(...at)).toBe(32);
    expect(Math.max(...at)).toBe(339);
    // the parameters bar the LFOs' flags byte (91, 99) and the reserved FX bytes; 20 mod slots of 4; 8 macros of 17
    expect(PATCH_FIELDS.filter((f) => f.at >= 124 && f.at < 204)).toHaveLength(MOD_SLOTS * 4);
    expect(PATCH_FIELDS.filter((f) => f.at >= 204)).toHaveLength(8 * 17);
    expect(PATCH_EDITOR.map((p) => p.id)).toEqual(['basic', 'motion', 'matrix', 'macros', 'fx', 'voice']);
  });

  it('names every value of a choice, one for each value its range has', () => {
    for (const f of PATCH_FIELDS) if (f.values) expect([f.id, f.values.length]).toEqual([f.id, f.hi - f.lo + 1]);
  });

  it('reaches a playing synth live for each field but the mod matrix’s slots 13–20', () => {
    expect(PATCH_FIELDS.filter((f) => !f.live).map((f) => f.id.split('.')[0])).toEqual(
      [13, 14, 15, 16, 17, 18, 19, 20].flatMap((n) => [`mod${n}`, `mod${n}`, `mod${n}`, `mod${n}`]),
    );
    expect(LIVE_ONLY.map((g) => g.parameters.length)).toEqual([5, 5]);
  });

  it('sets a field within its range, says it as the device would, and finds what changed', () => {
    const p = initialPatch();
    const oct = fieldById('voice.Octave')!;
    const q = withField(p, oct, 200);
    expect(fieldValue(q, oct)).toBe(69);
    expect(shownValue(oct, 69)).toBe('+5');
    expect(shownValue(fieldById('osc1.Wave')!, 2)).toBe('sawtooth');
    expect(shownValue(fieldById('filter.Type')!, 1)).toBe('low pass 24 dB');
    expect(changedFields(p, q).map((f) => f.id)).toEqual(['voice.Octave']);
    expect(p[oct.at]).toBe(64);
  });

  it('starts a patch from the guide’s defaults, a patch the reader takes', () => {
    const p = readPatchSysex(patchSysex(initialPatch('Start')));
    expect(p).toMatchObject({ name: 'Start', category: 0 });
    if ('problem' in p) return;
    expect(fieldValue(p.body, fieldById('filter.Frequency')!)).toBe(127);
    expect(fieldValue(p.body, fieldById('mixer.Osc 1')!)).toBe(127);
    expect(fieldValue(p.body, fieldById('macro3.b.end')!)).toBe(127);
  });

  it('follows the knobs turned on the device: a CC by its number, an NRPN by 99, 98 and Data Entry', () => {
    const take = patchFollower();
    expect(take(hex('B0 4A 22'))).toMatchObject({ field: { id: 'filter.Frequency' }, value: 0x22 });
    expect(take(hex('B0 63 00'))).toBeNull();
    expect(take(hex('B0 62 01'))).toBeNull();
    expect(take(hex('B0 06 10'))).toMatchObject({ field: { id: 'env2.Attack' }, value: 0x10 });
    expect(take(hex('B0 52 40'))).toMatchObject({ field: { id: 'macro3.position' }, value: 0x40 });
    expect(take(hex('90 3C 64'))).toBeNull();
  });

  it('keeps a patch as an instrument page beside where it came from', async () => {
    const made = await patchPageFiles(renamedPatch(initialPatch(), 'Wobble'), {
      source: 'instruments/circuit-tracks/bass',
      taken: '2026-12-06T10:00:00Z',
      sha256: async () => 'ab'.repeat(32),
      says: 'Edited.',
    });
    expect(made.files.map((f) => f.path)).toEqual(['instruments/circuit-tracks/wobble-abababab.syx', 'instruments/circuit-tracks/wobble-abababab.md']);
    expect(made.files[1]!.data).toContain('source: "[[instruments/circuit-tracks/bass]]"');
    expect(made.files[1]!.data).toContain('engine: circuit');
    expect(made.files[1]!.data).toContain('category: 0\ngenre: 0\n');
    expect((made.files[0]!.data as Uint8Array).length).toBe(350);
  });
});

describe('the Circuit engine’s fields, bound to the Circuit Tracks’ MIDI (decision 155)', () => {
  it('binds the engine’s fields one for one, each CC or NRPN over the field’s own range and default', () => {
    expect(PATCH_FIELDS.map((f) => f.id)).toEqual(circuitEngine.PATCH_FIELDS.map((f) => f.id));
    for (const f of PATCH_FIELDS.filter((f) => f.live)) expect([f.live!.lo, f.live!.hi, f.live!.default], f.id).toEqual([f.lo, f.hi, f.default]);
    // the mod matrix's slots 13–20 and nothing else go only with the whole patch
    expect(PATCH_FIELDS.filter((f) => !f.live).map((f) => f.id.split('.')[0])).toEqual(Array.from({ length: 8 }, (_, i) => `mod${i + 13}`).flatMap((m) => [m, m, m, m]));
  });

  it('keeps the engine’s fields free of any device’s messages', () => {
    expect(circuitEngine.PATCH_FIELDS.some((f) => 'live' in f)).toBe(false);
  });
});
