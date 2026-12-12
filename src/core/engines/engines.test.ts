import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER, DRIVERS, engineHold, implementsEngine, LOCAL_DRIVER, NTS_1_MK2_DRIVER } from '../devices';
import { CIRCUIT_ENGINE, CIRCUIT_ENGINE_PACKAGE, CELLS_ENGINE, engineOf, ENGINES } from './index';

describe('engines as packages (decision 155)', () => {
  it('knows every engine a driver names, each id once', () => {
    for (const d of DRIVERS) for (const e of d.engines) expect(engineOf(e), `${d.id} names ${e}`).toBeDefined();
    expect(new Set(ENGINES.map((e) => e.id)).size).toBe(ENGINES.length);
  });

  it('has a device hold its engines as a capability, and this computer hold its as an implementation', () => {
    expect(engineHold(CIRCUIT_TRACKS_DRIVER, CIRCUIT_ENGINE)).toBe('capability');
    expect(engineHold(NTS_1_MK2_DRIVER, 'logue')).toBe('capability');
    expect(engineHold(LOCAL_DRIVER, 'cells')).toBe('implementation');
    expect(engineHold(LOCAL_DRIVER, CIRCUIT_ENGINE)).toBeUndefined();
    expect(engineHold(CIRCUIT_TRACKS_DRIVER, 'cells')).toBeUndefined();
  });

  it('lists on this computer only engines it can render, and refuses one with no implementation', () => {
    for (const e of LOCAL_DRIVER.engines) expect(engineOf(e)?.implementation, e).toBeDefined();
    expect(implementsEngine(CELLS_ENGINE).gives.engines).toEqual(['cells']);
    expect(() => implementsEngine(CIRCUIT_ENGINE_PACKAGE)).toThrow(/no implementation/);
  });

  it('takes a Circuit patch page as a voice of the circuit engine', () => {
    expect(CIRCUIT_ENGINE_PACKAGE.voice?.({ kind: 'instrument', tags: [], engine: 'circuit' } as never)).toBe('pitched');
    expect(CIRCUIT_ENGINE_PACKAGE.voice?.({ kind: 'instrument', tags: [], engine: 'cells' } as never)).toBeUndefined();
  });
});
