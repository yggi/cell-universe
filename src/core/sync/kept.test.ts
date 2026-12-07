import { describe, expect, it } from 'vitest';
import { KEPT_BOUND, toLetGo } from './kept';

describe('what .remote/ keeps, bounded (cell-universe#104)', () => {
  const f = (path: string, mb: number, used: string) => ({ path, bytes: mb * 1024 * 1024, used });
  it('lets the least recently used go until the rest fit, never the one just kept', () => {
    const files = [f('a', 200, '2026-12-01'), f('b', 200, '2026-12-03'), f('c', 200, '2026-12-02'), f('new', 100, '2026-11-01')];
    expect(toLetGo(files, KEPT_BOUND, 'new')).toEqual(['a']);
    expect(toLetGo([...files, f('d', 1, '2026-12-04')], KEPT_BOUND, 'new')).toEqual(['a', 'c']);
    expect(toLetGo(files.slice(0, 2))).toEqual([]);
  });
  it('lets nothing go under the bound, and the rest go when one file alone is over it', () => {
    expect(toLetGo([f('a', 10, '1')], 5 * 1024 * 1024, 'a')).toEqual([]);
    expect(toLetGo([f('a', 10, '1'), f('b', 1, '2')], 5 * 1024 * 1024, 'a')).toEqual(['b']);
  });
});
