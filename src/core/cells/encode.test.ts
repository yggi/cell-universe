import { describe, expect, it } from 'vitest';
import { resolverOf, SEED_FILES } from '@yggi/cells/library';
import { EMPTY_LAYER } from '@yggi/cells/repository';
import { pieceText } from '../seed/pieces';
import { encodeInstrument } from './encode';
import { sectionsIn } from './sections';

const acid = Object.values(SEED_FILES).find((t) => /^id: acidbass$/m.test(t))!;
const code = (page: string, knobs?: Record<string, number>) => {
  const r = encodeInstrument(page, 'x', undefined, knobs);
  if ('problem' in r) throw new Error(r.problem);
  return [...r.code];
};

describe('an instrument written for a device with its knobs at rest where they are set (decision 222)', () => {
  it('is the instrument whose text says so', () => {
    expect(code(acid, { cutoff: 0.4, res: 0.2 })).toEqual(code(acid.replace('&cutoff 1', '&cutoff .4').replace('&res .65', '&res .2')));
    expect(code(acid, { cutoff: 1 })).toEqual(code(acid));
    // (four instruments compiled whole, half a second each, longer beside the other tests)
  }, 20_000);
  it('is refused where a knob is no cell of one number in it', () => {
    expect(encodeInstrument(acid, 'x', undefined, { wah: 0.5 })).toEqual({ problem: 'a knob of it can’t be set in its text' });
  });
});

describe('a score’s sections, by its text', () => {
  it('are its selector’s, each when it starts and by its name', () => {
    const said = sectionsIn(pieceText('pop'), { resolve: resolverOf(EMPTY_LAYER) });
    expect(said.map((x) => x.label)).toEqual(['intro', 'verse', 'verse', 'chorus', 'chorus', 'break', 'chorus', 'chorus', 'outro', 'end']);
    expect(said[1]!.at).toBeGreaterThan(0);
    expect(sectionsIn('&bar 4/4 bpm=120\n&a s=tri 0')).toEqual([]);
    expect(sectionsIn('&&&')).toEqual([]);
  });
});
