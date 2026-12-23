import { describe, expect, it } from 'vitest';
import { steady } from './steady';

describe('steady', () => {
  it('gives the object it gave while what is made says the same', () => {
    const keep = steady<{ n: number } | undefined>();
    const first = keep({ n: 1 });
    expect(keep({ n: 1 })).toBe(first);
    expect(keep({ n: 2 })).not.toBe(first);
    expect(keep(undefined)).toBeUndefined();
  });
});
