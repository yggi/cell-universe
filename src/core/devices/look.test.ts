import { describe, expect, it } from 'vitest';
import { DRIVERS, GENERIC_LOOK, LIVETRAK_L6MAX_DRIVER, LOCAL_DRIVER, lookHeight, lookOf, SOUNDCARD_DRIVER } from './index';

describe('how a device looks (cell-universe#60)', () => {
  const all = [...DRIVERS, LOCAL_DRIVER, SOUNDCARD_DRIVER];

  it('keeps every part inside its box, and binds only parameters its driver declares', () => {
    for (const d of all) {
      const look = lookOf(d);
      const h = lookHeight(look);
      const ids = new Set((d.parameters ?? []).map((p) => p.id));
      for (const p of look.parts) {
        expect(p.x >= 0 && p.y >= 0 && p.x + p.w <= 100 && p.y + p.h <= h, `${d.id}: ${p.kind} at ${p.x},${p.y} inside 100×${h}`).toBe(true);
        for (const b of 'bind' in p ? (p.bind ?? []) : []) expect(ids.has(b), `${d.id}: ${b} a parameter of its driver`).toBe(true);
      }
    }
  });

  it('is the generic box where a driver declares none, and the L6max’s faders follow its levels', () => {
    expect(lookOf({})).toBe(GENERIC_LOOK);
    const faders = lookOf(LIVETRAK_L6MAX_DRIVER).parts.find((p) => p.kind === 'faders');
    expect(faders && 'bind' in faders ? faders.bind : []).toEqual(['level-1', 'level-2', 'level-3', 'level-4', 'level-5', 'level-6', 'level-7', 'level-8']);
  });
});
