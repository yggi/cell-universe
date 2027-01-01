import { describe, expect, it } from 'vitest';
import { CIRCUIT_TRACKS_DRIVER, DRIVERS, engineHold, implementsEngine, LOCAL_DRIVER, NTS_1_MK2_DRIVER } from '../devices';
import { CIRCUIT_ENGINE, CIRCUIT_ENGINE_PACKAGE, CELLS_ENGINE, engineOf, ENGINES } from './index';
import { initialPatch, renamedPatch, sameSound, soundMatch, SOUND_MATCH_LIMIT } from './circuit';

describe('engines as packages (decision 155)', () => {
  it('knows every engine a driver names, each id once', () => {
    for (const d of DRIVERS) for (const e of d.engines) expect(engineOf(e), `${d.id} names ${e}`).toBeDefined();
    expect(new Set(ENGINES.map((e) => e.id)).size).toBe(ENGINES.length);
  });

  it('has a device hold its engines as a capability, and this computer hold its as an implementation', () => {
    expect(engineHold(CIRCUIT_TRACKS_DRIVER, CIRCUIT_ENGINE)).toBe('capability');
    expect(engineHold(NTS_1_MK2_DRIVER, 'logue')).toBe('capability');
    expect(engineHold(LOCAL_DRIVER, 'cells')).toBe('implementation');
    expect(engineHold(LOCAL_DRIVER, CIRCUIT_ENGINE)).toBe('implementation');
    expect(engineHold(LOCAL_DRIVER, 'logue')).toBeUndefined();
    expect(engineHold(CIRCUIT_TRACKS_DRIVER, 'cells')).toBeUndefined();
  });

  it('lists on this computer only engines it can render, and refuses one with no implementation', () => {
    for (const e of LOCAL_DRIVER.engines) expect(engineOf(e)?.implementation, e).toBeDefined();
    expect(implementsEngine(CELLS_ENGINE).gives.engines).toEqual(['cells']);
    expect(() => implementsEngine(engineOf('logue')!)).toThrow(/no implementation/);
  });

  it('takes a Circuit patch page as a voice of the circuit engine', () => {
    expect(CIRCUIT_ENGINE_PACKAGE.voice?.({ kind: 'instrument', tags: [], engine: 'circuit' } as never)).toBe('pitched');
    expect(CIRCUIT_ENGINE_PACKAGE.voice?.({ kind: 'instrument', tags: [], engine: 'cells' } as never)).toBeUndefined();
  });
});

describe('a Circuit patch matched by its sound (#220)', () => {
  const named = (name: string, tweak?: [number, number]) => {
    const b = renamedPatch(initialPatch(), name);
    if (tweak) b[tweak[0]] = tweak[1];
    return b;
  };

  it('takes two patches alike but for their names as one sound, and not a field apart or a category apart', () => {
    expect(sameSound(named('Wobble'), named('Other'))).toBe(true);
    expect(sameSound(named('Wobble'), named('Wobble', [64, 3]))).toBe(false);
    expect(sameSound(named('Wobble'), named('Wobble', [16, 2]))).toBe(false);
    expect(sameSound(named('Wobble'), new Uint8Array(10))).toBe(false);
  });

  it('finds the first page that sounds alike, and none past the limit, saying how many', () => {
    const pages = [
      { name: 'a', body: named('A', [64, 3]) },
      { name: 'b', body: named('B') },
      { name: 'c', body: named('C') },
    ];
    expect(soundMatch(named('Read'), pages).match?.name).toBe('b');
    expect(soundMatch(named('C'), pages).match?.name).toBe('c');
    expect(soundMatch(named('Read', [70, 9]), pages)).toEqual({});
    expect(soundMatch(named('Read'), pages, 2)).toEqual({ over: 3 });
    expect(SOUND_MATCH_LIMIT).toBe(200);
  });
});
