import { describe, expect, it } from 'vitest';
import { FIX_SETUP, setupReadiness } from './readiness';
import { FIX_ALLOW, FIX_CONNECT, FIX_READ, fixLoad, isReady, loadOf, loadableReadiness, type LoadableState } from './readiness';

const synths = (holds: number | null, known = true) =>
  [0, 1].map((i) => ({ label: `Synth ${i + 1}`, channel: i + 1, known, holds: i === holds, ...(known ? { playing: i ? 'Pad' : 'Bass' } : {}) }));
const at = (s: Partial<LoadableState>): LoadableState => ({ kind: 'Circuit Tracks', midi: true, device: 'Circuit Tracks', parts: synths(null), notes: 'do', ...s });
const fixes = (s: LoadableState) => loadableReadiness(s).lines.flatMap((l) => (l.fixes ?? []).map((f) => f.id));

describe('a page loaded into a device’s part, as lines (decision 123)', () => {
  it('asks for MIDI first, then the device, each a warning', () => {
    const none = loadableReadiness(at({ midi: false }));
    expect(none.lines.map((l) => l.verdict)).toEqual(['warn']);
    expect(fixes(at({ midi: false }))).toEqual([FIX_CONNECT]);
    const off = loadableReadiness(at({ device: undefined }));
    expect(off.lines[0]!.says).toMatch(/^Connect the Circuit Tracks/);
    expect(isReady(off.lines)).toBe(false);
  });

  it('offers to load it into each part while none holds it, and to read them where what they play isn’t known', () => {
    const r = loadableReadiness(at({}));
    expect(r.part).toBeUndefined();
    expect(r.lines[0]).toMatchObject({ verdict: 'look', says: 'Not loaded on Circuit Tracks: Synth 1 plays “Bass”, Synth 2 plays “Pad”.' });
    expect(fixes(at({}))).toEqual([fixLoad(0), fixLoad(1)]);
    expect(fixes(at({ parts: synths(null, false) }))).toEqual([fixLoad(0), fixLoad(1), FIX_READ]);
    expect(loadOf(fixLoad(1))).toBe(1);
    expect(loadOf(FIX_READ)).toBeUndefined();
  });

  it('plays on the part that holds it once every line is clear', () => {
    const r = loadableReadiness(at({ parts: synths(1) }));
    expect(r.part).toBe(1);
    expect(r.lines).toEqual([{ verdict: 'clear', says: 'In Synth 2 of Circuit Tracks, on channel 2.' }]);
    expect(isReady(r.lines)).toBe(true);
  });

  it('holds it back where the allowance asks first or refuses notes', () => {
    expect(isReady(loadableReadiness(at({ parts: synths(0), notes: 'ask' })).lines)).toBe(false);
    expect(fixes(at({ parts: synths(0), notes: 'ask' }))).toEqual([FIX_ALLOW]);
    expect(isReady(loadableReadiness(at({ parts: synths(0), notes: 'ask', asked: true })).lines)).toBe(true);
    expect(loadableReadiness(at({ parts: synths(0), notes: 'never' })).lines[1]!.verdict).toBe('warn');
  });
});

describe('a performance’s setup, as a line (decision 129)', () => {
  const studio = { name: 'setups/studio', title: 'Studio' };
  it('says nothing where it names none, clear where the app runs on it, and the app run on it as the fix where not', () => {
    expect(setupReadiness(undefined, 'setups/live')).toBeNull();
    expect(setupReadiness(studio, 'setups/studio')?.verdict).toBe('clear');
    const away = setupReadiness(studio, 'setups/live');
    expect(away?.verdict).toBe('look');
    expect(away?.fixes).toEqual([{ id: FIX_SETUP, label: 'Run the app on Studio' }]);
    expect(setupReadiness(studio, undefined)?.verdict).toBe('look');
  });
});
