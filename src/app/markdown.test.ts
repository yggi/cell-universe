import { describe, expect, it } from 'vitest';
import { blocksOf, runsOf } from './markdown';

describe('markdown', () => {
  it('reads inline runs', () => {
    expect(runsOf('a `x` **b** *c* [[p|q]] [l](https://e.org) [n](rel)')).toEqual([
      { t: 'text', v: 'a ' },
      { t: 'code', v: 'x' },
      { t: 'text', v: ' ' },
      { t: 'strong', runs: [{ t: 'text', v: 'b' }] },
      { t: 'text', v: ' ' },
      { t: 'em', runs: [{ t: 'text', v: 'c' }] },
      { t: 'text', v: ' ' },
      { t: 'wiki', page: 'p', label: 'q' },
      { t: 'text', v: ' ' },
      { t: 'link', href: 'https://e.org', runs: [{ t: 'text', v: 'l' }] },
      { t: 'text', v: ' ' },
      { t: 'text', v: '[n](rel)' },
    ]);
  });
  it('keeps snake_case words as text', () => {
    expect(runsOf('a_b_c')).toEqual([{ t: 'text', v: 'a_b_c' }]);
  });
  it('reads blocks', () => {
    const b = blocksOf('# Title\n\none\ntwo\n\n- a\n- b\n\n1. x\n\n> q\n\n---\n\n```cells\nC4 q\n```\n');
    expect(b.map((x) => x.t)).toEqual(['h', 'p', 'list', 'list', 'quote', 'rule', 'fence']);
    expect(b[1]).toEqual({ t: 'p', runs: [{ t: 'text', v: 'one two' }] });
    expect(b[6]).toEqual({ t: 'fence', lang: 'cells', text: 'C4 q' });
  });
});
